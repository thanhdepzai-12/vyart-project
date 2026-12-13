import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import useApiResource from '../src/hooks/useApiResource';
import {
  apiRequest,
  clearPublicResources,
  readPublicResource,
  requestPublicResource,
} from '../src/services/apiClient';

const catalog = '/products?type=products&page=1';

beforeEach(() => {
  clearPublicResources();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ data: [{ id: 1 }] })),
  );
});

afterEach(() => {
  document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/';
  vi.unstubAllGlobals();
});

it('shares a pending catalog request with the first mount and reuses the result on return', async () => {
  const prefetched = requestPublicResource(catalog);
  expect(requestPublicResource(catalog)).toBe(prefetched);
  const response = await prefetched;
  expect(readPublicResource(catalog)).toBe(response);
  expect(await requestPublicResource(catalog)).toBe(response);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('invalidates public reads on changes and never caches protected routes', async () => {
  await requestPublicResource(catalog);
  document.cookie = 'XSRF-TOKEN=test; path=/';
  await apiRequest('/admin/products/1', { method: 'PATCH', body: { name: 'Changed' } });
  expect(readPublicResource(catalog)).toBeNull();
  await requestPublicResource(catalog);
  await requestPublicResource('/profile/photos');
  await requestPublicResource('/profile/photos');
  expect(readPublicResource('/profile/photos')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(5);
});

it('stops refreshing after a public request fails while a cached response is available', async () => {
  const path = '/photobooth/frames';
  const cached = await requestPublicResource(path);
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 16_000);
  fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));

  const { result, rerender, unmount } = renderHook((resourcePath) => useApiResource(resourcePath), {
    initialProps: null,
  });
  try {
    rerender(path);
    expect(result.current.refreshing).toBe(true);
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.response).toBe(cached);
    expect(result.current.error).toBeNull();
  } finally {
    unmount();
    now.mockRestore();
  }
});
