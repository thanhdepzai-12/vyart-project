import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  apiRequest,
  clearPublicResources,
  isPublicResource,
  readPublicResource,
  requestPublicResource,
} from '../services/apiClient';
import { isCatalogResource } from '../services/catalogCache';
import { registerCatalogView } from '../services/catalogFreshness';

export default function useApiResource(
  path,
  { watchCatalog = false, keepPreviousData = false, revalidateOnMount = false } = {},
) {
  const viewId = useId();
  const [result, setResult] = useState(() => {
    if (!path || !isPublicResource(path)) return null;
    const cached = readPublicResource(path);
    return cached ? { path, revision: 0, response: cached, fromCache: true } : null;
  });
  const [revision, setRevision] = useState(0);
  const requestSeqRef = useRef(0);
  const displayedRef = useRef(null);

  const reload = useCallback(() => {
    if (path) clearPublicResources(path);
    setRevision((value) => value + 1);
  }, [path]);

  useEffect(() => {
    if (!path) {
      setResult((prev) => (prev === null ? prev : null));
      return;
    }
    const isPublic = isPublicResource(path);
    const isCatalog = isCatalogResource(path);
    const cached = isPublic ? readPublicResource(path) : null;

    // For catalog resources that already have valid cached data, render immediately
    // and let catalogFreshness check versions in the background without silently mutating UI.
    if (isCatalog && cached && revision === 0 && !revalidateOnMount) {
      setResult((prev) =>
        prev?.path === path && prev?.revision === revision && prev?.response === cached
          ? prev
          : { path, revision, response: cached, fromCache: true },
      );
      return;
    }

    let active = true;
    const seq = ++requestSeqRef.current;
    const controller = isPublic ? null : new AbortController();
    const request = controller
      ? apiRequest(path, { signal: controller.signal })
      : requestPublicResource(path, { force: revision > 0 || revalidateOnMount });

    request
      .then((response) => {
        if (!active || seq !== requestSeqRef.current) return;
        setResult({ path, revision, response, fromCache: false });
      })
      .catch((error) => {
        if (!active || seq !== requestSeqRef.current) return;
        if (error?.name === 'AbortError') return;
        const fallback = error?.status === 404 ? null : readPublicResource(path);
        setResult(
          fallback
            ? { path, revision, response: fallback, fromCache: true }
            : { path, revision, error, fromCache: false },
        );
      });

    return () => {
      active = false;
      controller?.abort();
    };
  }, [path, revision, revalidateOnMount]);

  const current = result?.path === path && result?.revision === revision ? result : null;
  const publicCached = path ? readPublicResource(path) : null;
  const exactResponse = !path
    ? null
    : current?.error
      ? null
      : (current?.response ?? publicCached ?? null);
  const previousResponse =
    path && !current && !exactResponse && !result?.error && result?.response
      ? result.path === path || keepPreviousData
        ? result.response
        : null
      : null;
  const response = exactResponse ?? previousResponse;
  displayedRef.current = exactResponse;

  const shouldWatch = Boolean(watchCatalog && path && isCatalogResource(path));
  const renderedFromCache = Boolean(current?.fromCache || (!current && exactResponse));
  const loading = Boolean(path && !current && !response);
  const refreshing = Boolean(path && !current && response);

  useEffect(() => {
    if (!shouldWatch) return undefined;
    return registerCatalogView(viewId, {
      path,
      fromCache: renderedFromCache,
      getDisplayedResponse: () => displayedRef.current,
      applyResponse: (freshResponse) => {
        requestSeqRef.current += 1;
        setResult({ path, revision, response: freshResponse, fromCache: false });
      },
      applyError: (freshError) => {
        requestSeqRef.current += 1;
        setResult({ path, revision, error: freshError, fromCache: false });
      },
      syncVersion: (nextVersion) => {
        if (!displayedRef.current || !nextVersion) return;
        const patched = { ...displayedRef.current, catalog_version: nextVersion };
        displayedRef.current = patched;
        setResult((prev) =>
          prev?.path === path && prev?.response
            ? { ...prev, response: patched }
            : prev,
        );
      },
    });
  }, [shouldWatch, viewId, path, revision, renderedFromCache]);

  return {
    data: response?.data ?? null,
    meta: response?.meta ?? null,
    response,
    loading,
    refreshing,
    error: current?.error || null,
    reload,
  };
}
