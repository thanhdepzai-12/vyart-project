import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CatalogUpdateToast from '../src/components/storefront/CatalogUpdateToast';
import useApiResource from '../src/hooks/useApiResource';
import {
  clearPublicResources,
  readPublicResource,
  writePublicResource,
} from '../src/services/apiClient';
import {
  applyCatalogRefresh,
  checkCatalogVersion,
  dismissCatalogUpdate,
  resetCatalogFreshnessForTests,
} from '../src/services/catalogFreshness';

const LIST_PATH = '/products?type=products&sort=latest&page=1&per_page=16';

function ProductListHarness({ path = LIST_PATH }) {
  const { data, meta, loading, error } = useApiResource(path, { watchCatalog: true });
  return (
    <div>
      {loading && <div data-testid="loading">loading</div>}
      {error && <div data-testid="error">{error.message}</div>}
      {Array.isArray(data) && (
        <ul>
          {data.map((item) => (
            <li key={item.id} data-testid={`product-${item.id}`}>
              {item.title} — {item.currentPrice}
            </li>
          ))}
        </ul>
      )}
      {meta && <span data-testid="meta-total">{meta.total}</span>}
      <CatalogUpdateToast />
    </div>
  );
}

function makeListPayload(version, items, total = items.length) {
  return {
    success: true,
    message: 'Success',
    catalog_version: version,
    data: items,
    meta: { current_page: 1, last_page: 1, per_page: 16, total },
  };
}

describe('Catalog persistent cache, version polling, and update toast', () => {
  beforeEach(() => {
    resetCatalogFreshnessForTests();
    clearPublicResources();
    window.localStorage.clear();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    resetCatalogFreshnessForTests();
    clearPublicResources();
    window.localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('hydrates immediately from persistent localStorage cache without showing loader or false toast', async () => {
    const cached = makeListPayload('cat-v1', [
      { id: '1', title: 'Canon EOS R8', currentPrice: 28000000, isOutOfStock: false },
    ]);
    writePublicResource(LIST_PATH, cached);

    // Simulate reload: wipe in-memory map while keeping localStorage intact
    const rawBackup = window.localStorage.getItem('myfcam:catalog-cache:v1');
    clearPublicResources();
    window.localStorage.setItem('myfcam:catalog-cache:v1', rawBackup);

    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/products/version')) {
        return Response.json({ success: true, data: { version: 'cat-v1' } });
      }
      return Response.json(cached);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ProductListHarness />
      </MemoryRouter>,
    );

    // Synchronous paint from persistent cache — no loader!
    expect(screen.queryByTestId('loading')).toBeNull();
    expect(screen.getByTestId('product-1').textContent).toContain('Canon EOS R8');

    await act(async () => {
      await checkCatalogVersion();
    });

    // Version unchanged -> toast MUST NOT appear and list MUST NOT be refetched
    expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/products/version');
  });

  it('does not show update toast on initial cold load or when unrelated server version changes without data diff', async () => {
    let serverVersion = 'cat-v1';
    const items = [{ id: '2', title: 'Sony A7 IV', currentPrice: 49000000, isOutOfStock: false }];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/products/version')) {
          return Response.json({ success: true, data: { version: serverVersion } });
        }
        return Response.json(makeListPayload(serverVersion, items));
      }),
    );

    render(
      <MemoryRouter>
        <ProductListHarness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('product-2').textContent).toContain('Sony A7 IV');
    });
    expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();

    // Server version changes due to an edit in another category, but current list items are identical
    serverVersion = 'cat-v2';
    await act(async () => {
      await checkCatalogVersion();
    });
    expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();
  });

  it('keeps displayed data frozen on real change, coalesces updates, supports dismiss, and refreshes in place', async () => {
    let serverVersion = 'cat-v1';
    let serverItems = [
      { id: '3', title: 'Fujifilm X100VI', currentPrice: 52000000, isOutOfStock: false },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/products/version')) {
          return Response.json({ success: true, data: { version: serverVersion } });
        }
        return Response.json(makeListPayload(serverVersion, serverItems));
      }),
    );

    const scrollSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <ProductListHarness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('product-3').textContent).toContain('52000000');
    });

    // Update #1: price drops to 48M
    serverVersion = 'cat-v2';
    serverItems = [
      { id: '3', title: 'Fujifilm X100VI', currentPrice: 48000000, isOutOfStock: false },
    ];
    await act(async () => {
      await checkCatalogVersion();
    });

    // Toast visible, displayed list STILL frozen at old price!
    expect(screen.getByText('Có dữ liệu sản phẩm mới')).toBeTruthy();
    expect(screen.getByTestId('product-3').textContent).toContain('52000000');

    // Update #2 before user clicks refresh -> coalesced into ONE single toast
    serverVersion = 'cat-v3';
    serverItems = [
      { id: '3', title: 'Fujifilm X100VI', currentPrice: 46500000, isOutOfStock: false },
    ];
    await act(async () => {
      await checkCatalogVersion();
    });
    expect(screen.getAllByText('Có dữ liệu sản phẩm mới')).toHaveLength(1);

    // Dismissing hides toast and does not re-show for same version v3
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();
    await act(async () => {
      await checkCatalogVersion();
    });
    expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();

    // Update #3 (v4) re-shows toast
    serverVersion = 'cat-v4';
    serverItems = [
      { id: '3', title: 'Fujifilm X100VI Special', currentPrice: 45000000, isOutOfStock: false },
    ];
    await act(async () => {
      await checkCatalogVersion();
    });
    expect(screen.getByText('Có dữ liệu sản phẩm mới')).toBeTruthy();

    // Click "Làm mới" -> updates in-place, updates cache, closes toast
    const refreshBtn = screen.getByRole('button', { name: /Làm mới/i });
    expect(refreshBtn.querySelector('i.fa-solid.fa-arrows-rotate')).toBeTruthy();
    await act(async () => {
      fireEvent.click(refreshBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('product-3').textContent).toContain('Fujifilm X100VI Special');
      expect(screen.getByTestId('product-3').textContent).toContain('45000000');
      expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();
    });

    // Browser cache updated to v4 and scroll position restored
    expect(readPublicResource(LIST_PATH)?.catalog_version).toBe('cat-v4');
    await waitFor(() => {
      expect(scrollSpy).toHaveBeenCalled();
    });
  });

  it('preserves displayed data and allows retry when refresh fails offline', async () => {
    let serverVersion = 'cat-v1';
    let failRefresh = false;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/products/version')) {
          return Response.json({ success: true, data: { version: serverVersion } });
        }
        if (failRefresh) {
          throw new TypeError('Failed to fetch');
        }
        return Response.json(
          makeListPayload(serverVersion, [
            {
              id: '4',
              title: serverVersion === 'cat-v1' ? 'Nikon Zf' : 'Nikon Zf II',
              currentPrice: 42000000,
              isOutOfStock: false,
            },
          ]),
        );
      }),
    );

    render(
      <MemoryRouter>
        <ProductListHarness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('product-4').textContent).toContain('Nikon Zf');
    });

    serverVersion = 'cat-v2';
    await act(async () => {
      await checkCatalogVersion();
    });
    expect(screen.getByText('Có dữ liệu sản phẩm mới')).toBeTruthy();

    // Simulate network failure on refresh click
    failRefresh = true;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Làm mới/i }));
    });

    // Displayed product preserved + retry enabled + error shown
    expect(screen.getByTestId('product-4').textContent).toContain('Nikon Zf');
    expect(screen.getByRole('alert').textContent).toContain('Vui lòng thử lại');
    expect(screen.getByRole('button', { name: /Làm mới/i }).disabled).toBe(false);

    // Network recovers -> retry succeeds
    failRefresh = false;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Làm mới/i }));
    });

    await waitFor(() => {
      expect(screen.getByTestId('product-4').textContent).toContain('Nikon Zf II');
      expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();
    });
  });

  it('prevents out-of-order late background check from overwriting newer manual refresh', async () => {
    let resolveSlowCheck;
    let phase = 'init';

    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (String(url).includes('/products/version')) {
          if (phase === 'slow-check') {
            return new Promise((resolve) => {
              resolveSlowCheck = () =>
                resolve(Response.json({ success: true, data: { version: 'cat-v2-stale' } }));
            });
          }
          return Promise.resolve(Response.json({ success: true, data: { version: 'cat-v3-latest' } }));
        }
        if (phase === 'init') {
          return Promise.resolve(
            Response.json(
              makeListPayload('cat-v1', [
                { id: '5', title: 'Leica Q3 v1', currentPrice: 150000000, isOutOfStock: false },
              ]),
            ),
          );
        }
        return Promise.resolve(
          Response.json(
            makeListPayload('cat-v3-latest', [
              { id: '5', title: 'Leica Q3 v3', currentPrice: 145000000, isOutOfStock: false },
            ]),
          ),
        );
      }),
    );

    render(
      <MemoryRouter>
        <ProductListHarness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('product-5').textContent).toContain('Leica Q3 v1');
    });

    // Start slow background check for stale v2
    phase = 'slow-check';
    const slowCheckPromise = checkCatalogVersion();

    // Meanwhile trigger immediate refresh that returns v3-latest
    phase = 'refresh';
    await act(async () => {
      await applyCatalogRefresh();
    });

    await waitFor(() => {
      expect(screen.getByTestId('product-5').textContent).toContain('Leica Q3 v3');
    });

    // Now the stale slow check finally resolves -> MUST be ignored!
    await act(async () => {
      resolveSlowCheck?.();
      await slowCheckPromise;
    });

    expect(screen.getByTestId('product-5').textContent).toContain('Leica Q3 v3');
    expect(screen.queryByText('Có dữ liệu sản phẩm mới')).toBeNull();
    dismissCatalogUpdate();
  });
});
