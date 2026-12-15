import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from '../src/App';
import { AuthProvider } from '../src/state/AuthContext';
import { ShopProvider } from '../src/state/ShopContext';
import { sendContact } from '../src/services/integrations';
import { downloadAdminReport } from '../src/services/adminReports';
import { clearPublicResources } from '../src/services/apiClient';
import { preloadRoute } from '../src/routes/routeModules';
import { R2_PUBLIC_BASE } from '../src/utils/assets';

const customer = { id: 1, name: 'Test Buyer', email: 'member@example.test', role: 'customer' };
const photoBooth = {
  id: 1,
  name: 'Photo Booth Desktop',
  plans: [{ id: 4, name: 'Dùng thử 7 ngày', kind: 'trial', price: 0, duration_days: 7 }],
  releases: [{ id: 7, version: '1.0.0', platform: 'windows', is_public_free: false }],
};
const api = { user: null };
const ok = (data, meta) => Response.json({ data, meta });
const failure = (message, status) => Response.json({ message }, { status });

vi.mock('../src/services/integrations', () => ({ sendContact: vi.fn(async () => {}) }));
vi.mock('../src/services/adminReports', () => ({ downloadAdminReport: vi.fn(async () => {}) }));
vi.mock('aos', () => ({ default: { init: vi.fn(), refreshHard: vi.fn() } }));

async function handleRequest(url, options) {
  const { pathname, searchParams } = new URL(url);
  const path = pathname.replace(/^\/api\/v1/, '');
  const { method = 'GET' } = options;
  const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
  if (path === '/sanctum/csrf-cookie') return new Response(null, { status: 204 });
  if (path === '/profile') return api.user ? ok(api.user) : failure('Unauthenticated.', 401);
  if (path === '/auth/logout' && method === 'POST') {
    api.user = null;
    return new Response(null, { status: 204 });
  }
  if (path === '/brands' || path === '/admin/catalog/brands') return ok([]);
  if (path === '/admin/catalog/categories') {
    return ok([{ id: 1, name: 'Máy ảnh', collection_type: 'products' }]);
  }
  if (path === '/admin/dashboard/overview') return ok({});
  if (path === '/admin/users') return ok([customer]);
  if (path === '/payments/options') return ok(api.paymentOptions);
  if (path === '/profile/addresses' && method === 'POST') {
    const { full_name, phone, detail, street, ward, province } = body;
    const address = { id: 24, full_name, phone, address: [detail, street, ward, province].filter(Boolean).join(', '), is_default: true };
    api.addresses.push(address);
    return ok(address);
  }
  if (path === '/profile/addresses') return ok(api.addresses);
  if (path === '/checkout/discount') return ok({ code: body.discount_code, amount: body.subtotal / 10, total: body.subtotal * 0.9 });
  if (path === '/orders/10/payment' && api.payment) return ok(api.payment);
  if (path === '/software' && api.software) return ok([api.software]);
  if (path === '/software/purchases' && method === 'POST' && api.software) return ok({ id: '11', status: 'unpaid' });
  if (path === '/software/purchases/11/payment' && api.payment) return ok(api.payment);
  if (path === '/software/purchases/11/desktop-credentials' && method === 'POST') {
    return ok({ license_id: 9, key: 'MFC-paid-software-token', pin: null });
  }
  if (path === '/cart/merge') return ok({ items: body.items });
  if (path === '/cart') return ok({ items: body.items });
  if (path === '/orders' && method === 'POST') {
    const [line] = body.items;
    const [product] = api.products;
    if (product.isOutOfStock) return failure('Canon Test Camera không còn hàng.', 409);
    if (line.expected_price !== product.currentPrice) {
      return failure('Giá của Canon Test Camera đã thay đổi.', 409);
    }
    return ok(api.orders[0]);
  }
  if (path === '/orders')
    return ok(api.orders.filter((order) => order.userId === String(api.user.id)));
  if (path === '/software' || path === '/software/purchases' || path === '/licenses') return ok([]);
  if (path === '/admin/orders' && method === 'POST') return ok(api.orders[0]);
  if (path === '/admin/orders') return ok(api.orders);
  if (path === '/admin/orders/10/status' || path === '/admin/orders/10/delivery') {
    return ok(api.orders[0]);
  }
  if (path === '/products' || path === '/admin/products') {
    const type = searchParams.get('type');
    const matching = [...api.products, ...api.accessories].filter(
      (item) =>
        (!type || item.collectionType === type) &&
        item.title.toLowerCase().includes((searchParams.get('q') || '').toLowerCase()),
    );
    const sorted =
      searchParams.get('sort') === 'price-asc'
        ? matching.toSorted((a, b) => a.currentPrice - b.currentPrice)
        : matching;
    const page = Number(searchParams.get('page') || 1);
    const pageSize = path.startsWith('/admin') ? 20 : 100;
    return ok(sorted.slice((page - 1) * pageSize, page * pageSize), {
      current_page: page,
      last_page: Math.ceil(sorted.length / pageSize),
    });
  }
  if (/^\/products\/[^/]+\/reviews$/.test(path)) {
    return ok([], { summary: { count: 0 }, my_review: null });
  }
  if (/^\/(?:admin\/)?products\/[^/]+$/.test(path)) {
    const id = path.split('/').at(-1);
    const product = [...api.products, ...api.accessories].find((item) => item.id === id);
    if (!product) return failure('Sản phẩm không tồn tại.', 404);
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return ok(product);
  }
  throw new Error('Unexpected request ' + method + ' ' + path);
}

function mount(path = '/') {
  window.history.replaceState({}, '', path);
  return render(
    <BrowserRouter>
      <AuthProvider>
        <ShopProvider>
          <App />
        </ShopProvider>
      </AuthProvider>
    </BrowserRouter>,
  );
}
function member(role = 'customer') {
  api.user = { ...customer, role };
}
function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
function expectWrite(path, method, body, headers = {}) {
  const request = fetch.mock.calls.find(
    ([url, options]) => new URL(url).pathname === '/api/v1' + path && options.method === method,
  );
  expect(request).toBeTruthy();
  expect(request[1].headers).toMatchObject(headers);
  if (body) expect(JSON.parse(request[1].body)).toMatchObject(body);
}

beforeEach(() => {
  clearPublicResources();
  api.user = null;
  api.addresses = [{ id: 23, full_name: 'Test Buyer', phone: '0900000000', address: 'Test Address', is_default: true }];
  api.paymentOptions = {};
  api.payment = null;
  api.software = null;
  api.products = [
    {
      id: '11',
      title: 'Canon Test Camera',
      sku: 'CANON-TEST',
      slug: 'canon-test-camera',
      category_id: 1,
      collectionType: 'products',
      description: '',
      currentPrice: 1200000,
      purchases: 3,
      isBestSeller: true,
      img: '/Images/MainCamera.png',
    },
    { id: '12', title: 'Budget Camera', collectionType: 'products', currentPrice: 500000 },
  ];
  api.accessories = [
    {
      id: '13',
      title: 'Test Lens',
      collectionType: 'accessories',
      currentPrice: 300000,
      isBestSeller: true,
    },
  ];
  api.orders = [
    {
      id: '10',
      code: 'ORDER-TEST',
      userId: '1',
      customerInfo: { fullName: 'Test Buyer', phone: '0900000000', address: 'Test Address' },
      totalAmount: 1200000,
      status: 'pending',
      payment: { method: 'cod', status: 'unpaid', amount: 1200000, proofs: [] },
      items: [{ ...api.products[0], qty: 1 }],
    },
  ];
  localStorage.clear();
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(handleRequest));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  URL.createObjectURL = vi.fn(() => 'blob:product-preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SPA navigation and shopping', () => {
  it.each([
    [26, '25+'],
    [24, '20+'],
    [25, '25+'],
    [10, '10+'],
    [4, '4'],
    [0, '0'],
  ])('shows the camera catalog total %i as %s on the home page', async (total, label) => {
    fetch.mockImplementation(async (url, options) => {
      const { pathname, searchParams } = new URL(url);
      if (pathname === '/api/v1/products' && searchParams.get('mode') === 'all') {
        expect(searchParams.get('type')).toBe('products');
        expect(searchParams.get('per_page')).toBe('1');
        return ok(api.products.slice(0, 1), { total });
      }
      return handleRequest(url, options);
    });

    mount('/');
    const highlights = await screen.findByRole('region', { name: 'Điểm nổi bật của VYART' }, { timeout: 3000 });
    expect(await within(highlights).findByText(label, { exact: true })).toBeTruthy();
    expect(within(highlights).getByText('100%', { exact: true })).toBeTruthy();
  });

  it('shows the stored description and lets a signed-in reader leave or edit a star review', async () => {
    member();
    const item = api.products[0];
    item.description = 'Thân máy nhỏ gọn cho chuyến đi cuối tuần.';
    let review = null;
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname !== `/api/v1/products/${item.id}/reviews`) {
        return handleRequest(url, options);
      }
      if (options.method === 'PUT') {
        review = { id: 11, author: customer.name, ...JSON.parse(options.body) };
        return ok(review);
      }
      return ok(review ? [review] : [], {
        my_review: review,
        summary: review
          ? { count: 1, average: review.rating, distribution: { [review.rating]: 1 } }
          : { count: 0 },
      });
    });

    const detail = `/product-detail?id=${item.id}`;
    await preloadRoute(new URL(detail, window.location.origin));
    mount(detail);
    await screen.findByText(item.description);
    const write = await screen.findByRole('button', { name: 'Viết đánh giá' });
    await waitFor(() => expect(write.disabled).toBe(false));
    fireEvent.click(write);
    expect(screen.getByRole('button', { name: 'Lưu đánh giá' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: '4 sao' }));
    fill('Nhận xét (không bắt buộc)', 'Ảnh đẹp và máy dễ dùng.');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }));
    const stars = await screen.findByRole('img', { name: '4 trên 5 sao' });
    expect(within(stars.closest('article')).getByText('Ảnh đẹp và máy dễ dùng.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa đánh giá' }));
    expect(screen.getByRole('radio', { name: '4 sao' }).checked).toBe(true);
    expect(screen.getByLabelText('Nhận xét (không bắt buộc)').value).toBe(review.comment);
  });

  it('redirects old rental links to products and omits the rental booking action', async () => {
    api.products[0].rental_price = 100000;
    mount('/rentals?product=1');
    await screen.findByRole('heading', { name: 'Máy ảnh' });
    expect(window.location.pathname).toBe('/products');
    expect(window.location.search).toBe('');
    expect(screen.queryByRole('link', { name: 'Thuê máy ảnh' })).toBeNull();
    fireEvent.click(await screen.findByRole('link', { name: /Canon Test Camera/ }));
    await screen.findByRole('heading', { name: 'Canon Test Camera' });
    expect(screen.queryByRole('link', { name: /Thuê từ/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mua ngay' })).toBeTruthy();
  });

  it.each(['/download', '/dowload'])('hides installer links and redirects mobile visitors from %s', async (path) => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname === '/api/v1/software') return ok([photoBooth]);
      return handleRequest(url, options);
    });

    mount(path);
    await screen.findByText('Ứng dụng Photo Booth chạy trên máy tính.', { exact: false });
    expect(window.location.pathname).toBe('/software');
    expect(screen.queryByRole('link', { name: 'Tải bộ cài' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mở điều hướng' }));
    const menu = screen.getByRole('dialog', { name: 'Điều hướng' });
    expect(within(menu).queryByRole('link', { name: 'Tải phần mềm' })).toBeNull();
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname === '/api/v1/downloads/software')).toBe(false);
  });

  it('returns a new account to the download page and prompts for a license', async () => {
    fetch.mockImplementation(async (url, options) => {
      const path = new URL(url).pathname;
      if (path === '/api/v1/software') return ok([photoBooth]);
      if (path === '/api/v1/downloads/software') return ok([]);
      if (path === '/api/v1/auth/register') {
        member();
        return ok(api.user);
      }
      return handleRequest(url, options);
    });

    mount('/software');
    const desktopDownload = await screen.findByRole('link', { name: 'Tải phần mềm' });
    expect(desktopDownload.getAttribute('href')).toBe('/download');
    const navigationLabels = ['Trang chủ', 'Sản phẩm', 'Buồng chụp ảnh', 'Phần mềm', 'Tải phần mềm', 'Giới thiệu', 'Liên hệ'];
    expect(within(document.querySelector('#desktop-nav')).getAllByRole('link').map((link) => link.textContent.trim()))
      .toEqual(navigationLabels);
    fireEvent.click(screen.getByRole('button', { name: 'Mở điều hướng' }));
    const menu = screen.getByRole('dialog', { name: 'Điều hướng' });
    expect(within(menu).getAllByRole('link').slice(0, navigationLabels.length).map((link) => link.textContent.trim()))
      .toEqual(navigationLabels);
    fireEvent.click(within(menu).getByRole('link', { name: 'Tải phần mềm' }));
    const authNav = await screen.findByRole('navigation', { name: 'Tài khoản' });
    expect(screen.queryByRole('dialog', { name: 'Điều hướng' })).toBeNull();
    fireEvent.click(within(authNav).getByRole('link', { name: 'Đăng ký' }));
    await screen.findByLabelText('Họ và tên');
    fill('Họ và tên', customer.name);
    fill('Email', customer.email);
    fill('Mật khẩu', 'password123');
    fill('Nhập lại mật khẩu', 'password123');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký', exact: true }));

    await screen.findByRole('link', { name: 'Xem các gói phần mềm' });
    expect(screen.queryByRole('button', { name: 'Tải ứng dụng' })).toBeNull();
    expect(window.location.pathname).toBe('/download');
  });

  it('issues an activation code and links a trial customer to the installer page', async () => {
    member();
    fetch.mockImplementation(async (url, options) => {
      const path = new URL(url).pathname;
      if (path === '/api/v1/software') return ok([photoBooth]);
      if (path === '/api/v1/software/purchases' && options.method === 'POST') {
        return ok({ id: 10, status: 'paid' });
      }
      if (path === '/api/v1/licenses') {
        return ok([{ id: 9, product: photoBooth.name, plan: 'Dùng thử 7 ngày', active: true }]);
      }
      if (path === '/api/v1/licenses/9/key') return ok({ key: 'MFC-activation-test' });
      if (path === '/api/v1/downloads/software') {
        return ok([{ ...photoBooth.releases[0], product: photoBooth.name }]);
      }
      return handleRequest(url, options);
    });

    mount('/software');
    fireEvent.click(await screen.findByRole('button', { name: 'Nhận mã miễn phí' }));
    await screen.findByRole('heading', { name: 'Phần mềm của tôi' });
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo mã kích hoạt' }));
    await screen.findByText('MFC-activation-test');
    fireEvent.click(await screen.findByRole('link', { name: 'Tải ứng dụng' }));
    await screen.findByRole('button', { name: 'Tải ứng dụng' });
    expect(window.location.pathname).toBe('/download');
  });

  it('renders all active software plans with custom benefits and reveals the desktop access key on request', async () => {
    member();
    const key = 'MFC-desktop-test';
    fetch.mockImplementation(async (url, options) => {
      const { pathname, searchParams } = new URL(url);
      if (
        pathname === '/api/v1/software' &&
        searchParams.get('slug') === 'myfcam-photobooth-desktop'
      ) {
        return ok([
          {
            ...photoBooth,
            plans: [
              {
                id: 5,
                kind: 'free',
                name: 'Miễn phí',
                price: 0,
                device_limit: 1,
                description: 'Dùng thử miễn phí',
                features: ['Access Token tức thì', '1 thiết bị Windows'],
              },
              {
                id: 6,
                kind: 'monthly',
                name: 'Photobooth Pro',
                price: 200000,
                duration_days: 30,
                device_limit: 3,
                description: 'Dành cho studio sự kiện',
                features: ['3 máy chạy đồng thời', 'Hỗ trợ kỹ thuật ưu tiên'],
              },
              {
                id: 7,
                kind: 'lifetime',
                name: 'Trọn đời Studio',
                price: 4990000,
                device_limit: 5,
                features: ['Thanh toán một lần', 'Tặng kho khung sự kiện'],
              },
            ],
          },
        ]);
      }
      if (pathname === '/api/v1/licenses') {
        return ok([{ id: 9, plan: 'Miễn phí', desktop: true, active: true }]);
      }
      if (pathname === '/api/v1/licenses/9/desktop-credentials') return ok({ key });
      if (pathname === '/api/v1/downloads/software') return ok(photoBooth.releases);
      return handleRequest(url, options);
    });

    mount('/software');
    await screen.findByRole('heading', { name: 'Miễn phí' });
    screen.getByRole('heading', { name: 'Photobooth Pro' });
    screen.getByRole('heading', { name: 'Trọn đời Studio' });
    expect(screen.getByText('3 máy chạy đồng thời')).toBeTruthy();
    expect(screen.getByText('Tặng kho khung sự kiện')).toBeTruthy();
    expect(screen.getByText('Mã kích hoạt tức thì')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Mua gói kích hoạt' })).toHaveLength(2);

    fireEvent.click(screen.getByRole('link', { name: 'Tải bộ cài' }));
    await screen.findByRole('button', { name: 'Tải ứng dụng' });
    expect(screen.queryByText(key)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Xem mã kích hoạt' }));
    const keyDialog = await screen.findByRole('dialog', { name: 'Mã kích hoạt Photo Booth' });
    expect(within(keyDialog).getByText(key)).toBeTruthy();
    expectWrite('/licenses/9/desktop-credentials', 'POST');
    fireEvent.click(within(keyDialog).getByRole('button', { name: 'Ẩn mã kích hoạt' }));
    expect(screen.queryByRole('dialog', { name: 'Mã kích hoạt Photo Booth' })).toBeNull();
    expect(screen.queryByText(key)).toBeNull();
    const installerReads = () => fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/api/v1/downloads/software').length;
    const readsBeforeFocus = installerReads();
    fireEvent.focus(window);
    await waitFor(() => expect(installerReads()).toBeGreaterThan(readsBeforeFocus));
  });

  it('adds the Photo Booth administration link after the account receives a connection code', async () => {
    member();
    let available = false;
    fetch.mockImplementation(async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/licenses/desktop-admin') return ok({ available });
      if (pathname === '/api/v1/licenses') return ok([{ id: 9, desktop: true, active: true }]);
      if (pathname === '/api/v1/licenses/9/desktop-credentials') {
        available = true;
        return ok({ key: 'MFC-desktop-test', license_id: 9, pin: '0427' });
      }
      return handleRequest(url, options);
    });

    mount('/profile?tab=software');
    const credentials = await screen.findByRole('button', { name: 'Xem mã kết nối và PIN' });
    const navigation = within(screen.getByRole('navigation', { name: 'Các mục hồ sơ' }));
    expect(navigation.queryByRole('link', { name: 'Quản trị buồng chụp' })).toBeNull();
    fireEvent.click(credentials);
    await screen.findByText('MFC-desktop-test');
    const directLink = await screen.findByRole('link', { name: 'Mở trang quản trị' });
    expect(directLink.getAttribute('href')).toBe('http://localhost:5180/admins?section=machines');
    fireEvent.click(await navigation.findByRole('link', { name: 'Quản trị buồng chụp' }));
    const link = await screen.findByRole('link', { name: 'Mở trang quản trị' });
    expect(link.getAttribute('href')).toBe('http://localhost:5180/admins?section=machines');
    expect(screen.getByText('http://localhost:5180')).toBeTruthy();
    expect(screen.queryByText('MFC-desktop-test')).toBeNull();
  });

  it('keeps the desktop PIN hidden and only resets it through the dialog', async () => {
    member();
    let savedPin = '0427';
    const sendPin = vi.fn();
    fetch.mockImplementation(async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/licenses') return ok([{ id: 9, desktop: true, active: true }]);
      if (pathname === '/api/v1/licenses/9/desktop-pin') {
        const body = JSON.parse(options.body);
        sendPin(options.method, body);
        savedPin = body.pin;
      }
      if (pathname.startsWith('/api/v1/licenses/9/desktop-')) {
        return ok({ key: 'MFC-desktop-test', license_id: 9, pin: savedPin });
      }
      return handleRequest(url, options);
    });

    mount('/profile?tab=software');
    fireEvent.click(await screen.findByRole('button', { name: 'Xem mã kết nối và PIN' }));
    const show = await screen.findByRole('button', { name: 'Hiện mã PIN' });
    expect(screen.queryByText(savedPin)).toBeNull();
    expect(screen.queryByLabelText('PIN mới')).toBeNull();
    fireEvent.click(show);
    expect(screen.getByText(savedPin)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn mã PIN' }));
    expect(screen.queryByText(savedPin)).toBeNull();

    const reset = screen.getByRole('button', { name: 'Đặt lại mã PIN' });
    reset.focus();
    fireEvent.click(reset);
    let dialog = within(screen.getByRole('dialog', { name: 'Đặt lại mã PIN' }));
    fireEvent.change(dialog.getByLabelText('PIN mới'), { target: { value: '0569' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(reset);

    fireEvent.click(reset);
    dialog = within(screen.getByRole('dialog', { name: 'Đặt lại mã PIN' }));
    const pin = dialog.getByLabelText('PIN mới');
    const confirmation = dialog.getByLabelText('Nhập lại PIN');
    expect(pin.value).toBe('');
    expect(pin.type).toBe('password');
    fireEvent.change(pin, { target: { value: '0569' } });
    fireEvent.change(confirmation, { target: { value: '0568' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu PIN' }));
    expect(dialog.getByRole('alert').textContent).toBe('Hai mã PIN chưa trùng khớp.');
    expect(sendPin).not.toHaveBeenCalled();

    fireEvent.change(confirmation, { target: { value: '0569' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu PIN' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(sendPin).toHaveBeenCalledExactlyOnceWith('PUT', { pin: '0569', pin_confirmation: '0569' });
    expect(screen.queryByText('0569')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hiện mã PIN' }));
    expect(screen.getByText('0569')).toBeTruthy();
  });

  it('opens the Desktop installer uploader without a software selector', async () => {
    member('admin');
    const desktopSlug = 'myfcam-photobooth-desktop';
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname === '/api/v1/admin/software') {
        return ok([{ ...photoBooth, slug: desktopSlug }, { id: 2, name: 'Phần mềm cũ', slug: 'legacy' }]);
      }
      return handleRequest(url, options);
    });

    mount('/admin?view=software');
    const tab = await screen.findByRole('button', { name: 'Bộ cài phần mềm' }, { timeout: 10000 });
    expect(screen.getByRole('button', { name: 'Tạo gói kích hoạt', exact: true })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Thêm phần mềm mới' })).toBeNull();
    expect(screen.queryByLabelText('Phiên bản')).toBeNull();
    fireEvent.click(tab);
    await screen.findByLabelText('Phiên bản');
    expect(screen.queryByRole('combobox', { name: 'Phần mềm', exact: true })).toBeNull();
    expect(screen.getByText(`Bộ cài dùng chung cho các gói của ${photoBooth.name}.`)).toBeTruthy();
    expect(fetch.mock.calls.some(([url]) => {
      const requestUrl = new URL(url);
      return requestUrl.pathname === '/api/v1/admin/software' && requestUrl.searchParams.get('slug') === desktopSlug;
    })).toBe(true);
    const upload = screen.getByRole('button', { name: 'Tải tệp lên' });
    const fileInput = screen.getByLabelText('Tệp cài đặt');
    expect(upload.disabled).toBe(true);
    fireEvent.change(fileInput, { target: { files: [new File(['setup'], 'booth.exe')] } });
    expect(screen.getByText('booth.exe')).toBeTruthy();
    expect(upload.disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ tệp đã chọn' }));
    expect(upload.disabled).toBe(true);
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('downloads');
  });

  it('creates and edits software plans with custom benefits without the software metadata section', async () => {
    member('admin');
    const desktopProduct = {
      ...photoBooth,
      slug: 'myfcam-photobooth-desktop',
      is_active: true,
      plans: [
        {
          id: 4,
          name: 'Gói dùng thử',
          kind: 'free',
          price: 0,
          device_limit: 1,
          is_active: true,
          features: ['Cấp Access Key tức thì'],
        },
      ],
    };
    fetch.mockImplementation(async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/admin/software') return ok([desktopProduct]);
      if (pathname === '/api/v1/admin/software/plans' && options.method === 'POST') {
        return ok({ id: 22, ...JSON.parse(options.body) });
      }
      if (pathname === '/api/v1/admin/software/plans/4' && options.method === 'PATCH') {
        return ok({ id: 4, ...JSON.parse(options.body) });
      }
      return handleRequest(url, options);
    });

    mount('/admin?view=software');
    expect(await screen.findByText('Cho chụp & lưu ảnh', {}, { timeout: 4000 })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo gói kích hoạt', exact: true }));
    const createDialog = await screen.findByRole('dialog', { name: 'Tạo gói kích hoạt mới' });
    expect(screen.queryByText(/1 thiết bị/)).toBeNull();
    expect(within(createDialog).queryByText('Thông tin phần mềm')).toBeNull();
    expect(within(createDialog).queryByText('Phần mềm trong gói')).toBeNull();
    expect(within(createDialog).queryByLabelText('Slug')).toBeNull();
    expect(within(createDialog).queryByLabelText('Số thiết bị tối đa')).toBeNull();
    const createPhotoToggle = within(createDialog).getByRole('checkbox', {
      name: 'Cho phép chụp và lưu ảnh lên Kho ảnh (áp dụng đúng theo thời hạn gói)',
    });
    expect(createPhotoToggle.checked).toBe(true);
    fireEvent.change(within(createDialog).getByLabelText('Tên gói'), {
      target: { value: 'Gói 1 tháng' },
    });
    fireEvent.change(within(createDialog).getByLabelText('Giá tiền (VND)'), {
      target: { value: '10000' },
    });
    fireEvent.change(within(createDialog).getByLabelText('Mô tả ngắn (hiển thị dưới giá tiền)'), {
      target: { value: 'Access Key dùng trong 30 ngày' },
    });
    fireEvent.change(within(createDialog).getByLabelText('Danh sách quyền lợi'), {
      target: { value: 'Access Key tự động\nNhận mã trong Hồ sơ' },
    });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Tạo gói kích hoạt' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expectWrite('/admin/software/plans', 'POST', {
      name: 'Gói 1 tháng',
      price: 10000,
      duration_days: 30,
      allow_photo_storage: true,
      description: 'Access Key dùng trong 30 ngày',
      features: ['Access Key tự động', 'Nhận mã trong Hồ sơ'],
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Sửa gói' }));
    const editDialog = await screen.findByRole('dialog', { name: 'Chỉnh sửa gói kích hoạt · Gói dùng thử' });
    expect(within(editDialog).queryByText('Thông tin phần mềm')).toBeNull();
    expect(within(editDialog).queryByLabelText('Số thiết bị tối đa')).toBeNull();
    expect(within(editDialog).queryByRole('button', { name: 'Lưu phần mềm' })).toBeNull();
    fireEvent.change(within(editDialog).getByLabelText('Thời hạn (ngày)'), {
      target: { value: '0' },
    });
    const editPhotoToggle = within(editDialog).getByRole('checkbox', {
      name: 'Cho phép chụp và lưu ảnh lên Kho ảnh (áp dụng đúng theo thời hạn gói)',
    });
    expect(editPhotoToggle.checked).toBe(true);
    fireEvent.click(editPhotoToggle);
    fireEvent.change(within(editDialog).getByLabelText('Danh sách quyền lợi'), {
      target: { value: 'Nhận Access Key miễn phí\nKhông cần thanh toán' },
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expectWrite('/admin/software/plans/4', 'PATCH', {
      duration_days: null,
      allow_photo_storage: false,
      features: ['Nhận Access Key miễn phí', 'Không cần thanh toán'],
    });
  });

  it('renders Cloudflare R2 product photos in catalog, detail and cart', async () => {
    const legacyPath = '/Images/catalog/cameras/may-anh-canon-eos-r50.webp';
    const expectedR2 = `${R2_PUBLIC_BASE}/catalog/cameras/may-anh-canon-eos-r50.webp`;
    api.products[0].img = legacyPath;
    mount('/products');
    const card = await screen.findByRole('link', { name: /Canon Test Camera/ });
    expect(within(card).getByRole('img').getAttribute('src')).toBe(expectedR2);
    fireEvent.click(card);
    await screen.findByRole('heading', { name: 'Canon Test Camera' });
    expect(document.querySelector('.product-main-img').getAttribute('src')).toBe(expectedR2);
    fireEvent.click(screen.getByRole('button', { name: /Thêm vào giỏ/ }));
    expect(within(screen.getByRole('dialog')).getByRole('img').getAttribute('src')).toBe(expectedR2);
  });
  it('navigates, sorts and switches collections without losing the cart', async () => {
    mount('/products.html');
    await screen.findByRole('heading', { name: 'Máy ảnh' });
    expect(window.location.pathname).toBe('/products');
    fireEvent.change(screen.getByLabelText('Sắp xếp sản phẩm'), { target: { value: 'price-asc' } });
    await screen.findByRole('link', { name: /Budget Camera/ });
    const grid = document.querySelector('.products-grid');
    expect(within(grid).getAllByRole('link')[0].textContent).toContain('Budget Camera');
    fireEvent.click(screen.getByRole('link', { name: /Canon Test Camera/ }));
    await screen.findByRole('heading', { name: 'Canon Test Camera' });
    fireEvent.click(screen.getByRole('button', { name: /Thêm vào giỏ/ }));
    const drawer = screen.getByRole('dialog');
    expect(within(drawer).getByText('Canon Test Camera')).toBeTruthy();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Đóng' }));
    fireEvent.click(screen.getAllByRole('link', { name: 'Sản phẩm', exact: true })[0]);
    await screen.findByRole('heading', { name: 'Máy ảnh' });
    fireEvent.click(screen.getByRole('button', { name: 'PHỤ KIỆN' }));
    await screen.findByRole('heading', { name: 'Ống kính và phụ kiện' });
    fireEvent.click(await screen.findByRole('link', { name: /Test Lens/ }));
    await screen.findByRole('heading', { name: 'Test Lens' });
    fireEvent.click(screen.getByRole('button', { name: /Thêm vào giỏ/ }));
    const cart = within(screen.getByRole('dialog'));
    expect(cart.getByText('Canon Test Camera')).toBeTruthy();
    expect(cart.getByText('Test Lens')).toBeTruthy();
    fireEvent.click(cart.getByRole('button', { name: 'Tăng số lượng Test Lens' }));
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('mfc-cart-laravel'))[1].qty).toBe(2),
    );
    expect(cart.getByText('1.800.000đ')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.classList.contains('drawer-lock')).toBe(false);
  });
  it('preserves legacy product parameters and handles missing products', async () => {
    mount('/product-detail.html?id=missing&type=accessories');
    await screen.findByText('Không tìm thấy sản phẩm này.');
    expect(window.location.search).toBe('?id=missing&type=accessories');
  });
  it('renders the VYART introduction and the 404 route', async () => {
    const view = mount('/about.html');
    await screen.findByText('Bắt đầu từ điều bạn muốn chụp');
    expect(screen.getByText('Máy ảnh đầu tiên')).toBeTruthy();
    view.unmount();
    mount('/unknown-page');
    await screen.findByRole('heading', { name: '404' });
  });
  it('submits the contact form through the integration boundary', async () => {
    mount('/');
    await screen.findByLabelText('Họ và tên');
    fill('Họ và tên', 'Test Visitor');
    fill('Email', 'visitor@example.test');
    fill('Số điện thoại', '0900000000');
    fill('Nội dung tin nhắn', 'Test message');
    fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }));
    await screen.findByText('Đã gửi tin nhắn cho VYART.');
    expect(sendContact).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Họ và tên').value).toBe('');
  });
});

describe('authentication and administration', () => {
  it.each([false, true])('checks password confirmation on the account form (Google setup: %s)', async (google) => {
    member();
    api.user.google_password_setup_available = google;
    mount('/profile?tab=account');
    const confirmation = await screen.findByLabelText('Nhập lại mật khẩu', {}, { timeout: 3000 });
    if (!google) fill('Mật khẩu hiện tại', 'test-password');
    fill('Mật khẩu mới', 'replacement-password');
    fill('Nhập lại mật khẩu', 'wrong');
    fireEvent.blur(confirmation);
    expect(confirmation.getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
    expect(screen.getByRole('alert').textContent).toBe('Mật khẩu nhập lại chưa khớp.');
    expect(document.activeElement).toBe(confirmation);
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname === '/api/v1/auth/password')).toBe(false);
    fill('Nhập lại mật khẩu', 'replacement-password');
    expect(confirmation.hasAttribute('aria-invalid')).toBe(false);
    expect(screen.getByLabelText('Mật khẩu mới').value).toBe('replacement-password');
  });

  it('focuses a mismatched confirmation before sending registration', async () => {
    mount('/register');
    await screen.findByRole('heading', { name: 'Tạo tài khoản' });
    fill('Họ và tên', 'Khách thử');
    fill('Email', 'qa@example.test');
    fill('Mật khẩu', 'test-password');
    fill('Nhập lại mật khẩu', 'not-matching');
    fireEvent.click(screen.getByRole('button', { name: 'Đăng ký', exact: true }));
    expect(document.activeElement).toBe(screen.getByLabelText('Nhập lại mật khẩu'));
    expect(screen.getByLabelText('Email').value).toBe('qa@example.test');
    expect(screen.getByRole('alert').textContent).toBe('Mật khẩu nhập lại chưa khớp.');
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname === '/api/v1/auth/register')).toBe(false);
  });

  it('returns home only after the first Google password is saved and keeps the user signed in', async () => {
    member();
    api.user.google_password_setup_available = true;
    let firstAttempt = true;
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname === '/api/v1/auth/password' && options.method === 'PUT') {
        if (firstAttempt) {
          firstAttempt = false;
          return Response.json({ errors: { password: ['Hãy chọn mật khẩu khác.'] } }, { status: 422 });
        }
        return new Response(null, { status: 204 });
      }
      return handleRequest(url, options);
    });

    mount('/login?oauth=success');
    await screen.findByRole('heading', { name: 'Đặt mật khẩu' }, { timeout: 3000 });
    expect(window.location.pathname + window.location.search + window.location.hash)
      .toBe('/profile?tab=account#account-password');
    expect(screen.queryByLabelText('Mật khẩu hiện tại')).toBeNull();
    fill('Mật khẩu mới', 'new-password');
    fill('Nhập lại mật khẩu', 'new-password');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));

    await screen.findByText('Hãy chọn mật khẩu khác.');
    expect(window.location.pathname + window.location.search + window.location.hash)
      .toBe('/profile?tab=account#account-password');
    fill('Mật khẩu mới', 'replacement-password');
    fill('Nhập lại mật khẩu', 'replacement-password');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));

    await waitFor(() => expect(window.location.href).toBe(window.location.origin + '/'));
    const requests = fetch.mock.calls.filter(([url, options]) =>
      new URL(url).pathname === '/api/v1/auth/password' && options.method === 'PUT');
    expect(requests).toHaveLength(2);
    expect(JSON.parse(requests.at(-1)[1].body)).toEqual({
      password: 'replacement-password',
      password_confirmation: 'replacement-password',
    });
    fireEvent.click(screen.getByRole('link', { name: 'Xin chào, member' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Thông tin cá nhân' }));
    await screen.findByRole('heading', { name: 'Đổi mật khẩu' });
    expect(screen.getByLabelText('Mật khẩu hiện tại').required).toBe(true);
  });

  it('returns to the storefront after Google login when a password already exists', async () => {
    member('admin');
    api.user.google_password_setup_available = false;
    mount('/login?oauth=success');
    await waitFor(() => expect(window.location.pathname).toBe('/'), { timeout: 3000 });
    expect(screen.queryByRole('heading', { name: 'Đặt mật khẩu' })).toBeNull();
  });

  it('opens the new-password form only after the emailed code is verified', async () => {
    fetch.mockImplementation(async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname.endsWith('/auth/forgot-password') || pathname.endsWith('/auth/reset-password')) {
        return new Response(null, { status: 204 });
      }
      if (pathname.endsWith('/auth/verify-password-reset-code')) {
        return JSON.parse(options.body).code === '012345'
          ? ok({ token: 'verified-reset-token' })
          : Response.json({ errors: { code: ['Mã không đúng.'] } }, { status: 422 });
      }
      return handleRequest(url, options);
    });
    mount('/login');
    fireEvent.click(await screen.findByRole('link', { name: 'Quên mật khẩu?' }));
    fill('Email', 'member@example.test');
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));

    const code = await screen.findByLabelText('Mã xác minh 6 số');
    expect(code.autocomplete).toBe('one-time-code');
    const verify = screen.getByRole('button', { name: 'Xác minh mã' });
    expect(verify.disabled).toBe(true);
    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.click(verify);
    await screen.findByText('Mã không đúng.');
    expect(screen.queryByLabelText('Mật khẩu mới', { exact: true })).toBeNull();

    fireEvent.paste(code, { clipboardData: { getData: () => '012 345' } });
    fireEvent.click(verify);
    await screen.findByRole('heading', { name: 'Đặt lại mật khẩu' });
    fill('Mật khẩu mới', 'myfcam-new-password');
    fill('Nhập lại mật khẩu', 'not-matching');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
    expect(screen.getByText('Mật khẩu nhập lại chưa khớp.')).toBeTruthy();
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname === '/api/v1/auth/reset-password')).toBe(false);
    fill('Nhập lại mật khẩu', 'myfcam-new-password');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
    await screen.findByRole('heading', { name: 'Đăng nhập' });
    expectWrite('/auth/reset-password', 'POST', {
      email: 'member@example.test',
      password: 'myfcam-new-password',
      token: 'verified-reset-token',
    });
  });

  it.each([true, false])(
    'shows and applies admin grants only when root admin is %s',
    async (root) => {
      member('admin');
      api.user.is_root_admin = root;
      fetch.mockImplementation(async (url, options) => {
        if (new URL(url).pathname.endsWith('/admin/users/1/admin')) {
          return ok({ ...customer, role: 'admin', is_root_admin: false });
        }
        return handleRequest(url, options);
      });
      mount('/admin?view=users');
      fireEvent.click(
        await screen.findByRole(
          'button',
          { name: 'Xem hồ sơ member@example.test' },
          { timeout: 5000 },
        ),
      );
      const grant = screen.queryByRole('button', { name: 'Cấp quyền Admin' });
      expect(Boolean(grant)).toBe(root);
      if (root) {
        fireEvent.click(grant);
        fireEvent.click(screen.getByRole('button', { name: 'Xác nhận cấp quyền' }));
        await screen.findByText('Đã cấp quyền quản trị viên.');
        expectWrite('/admin/users/1/admin', 'PUT');
        expect(within(screen.getByRole('dialog')).getByText('Quản trị viên')).toBeTruthy();
      }
    },
  );

  it('opens the dashboard for a Laravel administrator', async () => {
    member('admin');
    mount('/profile');
    fireEvent.click(await screen.findByRole('link', { name: 'Quản trị' }));
    await screen.findByRole('heading', { name: 'Tổng quan', level: 1 }, { timeout: 5000 });
    expect(window.location.pathname).toBe('/admin');
  });
  it('sends a guest on the legacy admin URL to login', async () => {
    mount('/admin.html');
    await screen.findByRole('heading', { name: 'Đăng nhập' });
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Quản trị' })).toBeNull();
    expect(window.location.pathname).toBe('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Đăng ký' }));
    expect(await screen.findByRole('heading', { name: 'Tạo tài khoản' })).toBeTruthy();
    expect(window.location.pathname).toBe('/register');
    expect(screen.queryByRole('contentinfo')).toBeNull();
  });
  it('opens registration directly and associates server validation with the email field', async () => {
    const validation = Promise.withResolvers();
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname.endsWith('/auth/register')) {
        return validation.promise;
      }
      return handleRequest(url, options);
    });
    mount('/register');

    await screen.findByRole('heading', { name: 'Tạo tài khoản' });
    fill('Họ và tên', 'Test Buyer');
    fill('Email', 'member@example.test');
    fill('Mật khẩu', 'test-password');
    fill('Nhập lại mật khẩu', 'test-password');

    const password = screen.getByLabelText('Mật khẩu', { exact: true });
    fireEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu', exact: true }));
    expect(password.type).toBe('text');
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn mật khẩu', exact: true }));
    expect(password.type).toBe('password');

    const submit = screen.getByRole('button', { name: 'Đăng ký', exact: true });
    fireEvent.click(submit);
    expect(submit.matches(':disabled')).toBe(true);
    validation.resolve(
      Response.json({ errors: { email: ['Email này đã được sử dụng.'] } }, { status: 422 }),
    );
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Email này đã được sử dụng.');
    expect(submit.matches(':disabled')).toBe(false);
    const email = screen.getByLabelText('Email');
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(email.getAttribute('aria-describedby')).toBe(alert.id);
    expectWrite('/auth/register', 'POST', {
      name: 'Test Buyer',
      email: 'member@example.test',
      password: 'test-password',
      password_confirmation: 'test-password',
    });
  });
  it('blocks a customer from rendering admin controls', async () => {
    member();
    mount('/admin');
    await screen.findByText('Bạn không có quyền truy cập trang quản trị.');
    expect(screen.queryByRole('link', { name: 'Quản trị' })).toBeNull();
    expect(screen.queryByText('QUẢN TRỊ HỆ THỐNG')).toBeNull();
  });
  it('edits a product and confirms an order through the admin API', async () => {
    member('admin');
    mount('/admin?view=products');
    await screen.findByText('Canon Test Camera');
    const row = screen.getByText('Canon Test Camera').closest('article');
    fireEvent.click(within(row).getByRole('button', { name: 'Sửa sản phẩm' }));
    fireEvent.change(await within(screen.getByRole('dialog')).findByLabelText('Tên sản phẩm'), {
      target: { value: 'Updated Canon' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu sản phẩm' }));
    await waitFor(() => expectWrite('/admin/products/11', 'PATCH', { name: 'Updated Canon' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Đơn hàng' }));
    await screen.findByText('ORDER-TEST');
    fireEvent.click(screen.getByRole('button', { name: 'Xem giao dịch' }));
    expect(screen.getByText(/Test Address/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận', exact: true }));
    await waitFor(() => expectWrite('/admin/orders/10/status', 'PATCH', { status: 'confirmed' }));
  });
  it('shows only the current customer order history', async () => {
    member();
    api.orders.push({ ...api.orders[0], id: '20', userId: '2', code: 'PRIVATE-ORDER' });
    mount('/profile');
    await screen.findByText('Mã đơn: ORDER-TEST');
    expect(screen.queryByText(/PRIVATE-ORDER/)).toBeNull();
  });

  it('shows a paid order as paid while it is still pending fulfillment', async () => {
    member();
    const order = api.orders[0];
    order.payment = { ...order.payment, method: 'bank_transfer', status: 'paid' };
    api.orders.push({
      ...order,
      id: '11',
      code: 'UNPAID-ORDER',
      payment: { ...order.payment, method: 'cod', status: 'unpaid' },
    });
    mount('/profile?tab=history&type=products');

    const paid = (await screen.findByText('Mã đơn: ORDER-TEST')).closest('summary');
    const unpaid = screen.getByText('Mã đơn: UNPAID-ORDER').closest('summary');
    expect(within(within(paid).getByRole('group', { name: 'Thanh toán' })).getByText('Đã thanh toán')).toBeTruthy();
    expect(within(within(paid).getByRole('group', { name: 'Xử lý đơn' })).getByText('CHỜ XÁC NHẬN')).toBeTruthy();
    expect(within(unpaid).getByText('Chưa thanh toán')).toBeTruthy();
  });

  it('opens a software payment in transaction history and switches between software and product orders', async () => {
    member();
    fetch.mockImplementation(async (url, options) => {
      const path = new URL(url).pathname;
      if (path === '/api/v1/software/purchases') {
        return ok([
          {
            id: 10,
            product: photoBooth.name,
            plan: 'Photobooth Pro',
            code: 'SW-TEST',
            amount: 200000,
            status: 'unpaid',
          },
        ]);
      }
      if (path === '/api/v1/software/purchases/10/payment') {
        return ok({
          state: 'waiting',
          name: 'Ngân hàng thử',
          account: '0123456',
          holder: 'MYFCAM',
          amount: 200000,
          reference: 'SW-TEST',
        });
      }
      return handleRequest(url, options);
    });

    mount('/profile?softwarePayment=10#software-purchases');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Lịch sử giao dịch' }),
    ).toBeTruthy();
    expect(await screen.findByText('Ngân hàng thử')).toBeTruthy();
    const tabs = screen.getByRole('navigation', { name: 'Loại giao dịch' });
    expect(within(tabs).getByRole('link', { name: 'Phần mềm' }).getAttribute('aria-current')).toBe(
      'page',
    );

    fireEvent.click(within(tabs).getByRole('link', { name: 'Sản phẩm đã mua' }));
    expect(await screen.findByText('Mã đơn: ORDER-TEST')).toBeTruthy();
    expect(screen.queryByText('Ngân hàng thử')).toBeNull();
    fireEvent.click(within(tabs).getByRole('link', { name: 'Phần mềm' }));
    expect(await screen.findByRole('button', { name: 'Thông tin chuyển khoản' })).toBeTruthy();
    expect(screen.queryByText('Mã đơn: ORDER-TEST')).toBeNull();

    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Các mục hồ sơ' })).getByRole('link', {
        name: 'Phần mềm của tôi',
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Bản quyền của tôi' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Giao dịch phần mềm' })).toBeNull();
  });
});

describe('dashboard workflows', () => {
  it('creates a manual order with a customer, product and quantity', async () => {
    member('admin');
    mount('/admin?view=orders');
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo đơn thủ công' }));
    await waitFor(() => expect(screen.getByLabelText('Khách hàng').options.length).toBe(2));
    fill('Khách hàng', '1');
    fill('Tên người nhận', 'Test Buyer');
    fill('Số điện thoại', '0900000000');
    fill('Địa chỉ', 'Test Address');
    fill('Sản phẩm', '11');
    fill('Số lượng', '2');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo đơn COD' }));
    await waitFor(() =>
      expectWrite(
        '/admin/orders',
        'POST',
        {
          user_id: 1,
          method: 'cod',
          items: [{ product_id: 11, quantity: 2, expected_price: 1200000 }],
        },
        { 'Idempotency-Key': expect.any(String) },
      ),
    );
  });
  it('updates only delivery details for an existing order', async () => {
    member('admin');
    mount('/admin?view=orders');
    fireEvent.click(await screen.findByRole('button', { name: 'Xem giao dịch' }));
    fireEvent.click(screen.getByText('Sửa thông tin giao hàng'));
    fill('Địa chỉ', 'Updated Address');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu giao hàng' }));
    await waitFor(() =>
      expectWrite('/admin/orders/10/delivery', 'PATCH', {
        fullName: 'Test Buyer',
        phone: '0900000000',
        address: 'Updated Address',
        note: '',
      }),
    );
  });
  it('paginates and searches the catalog on the server', async () => {
    member('admin');
    api.products = Array.from({ length: 22 }, (_, index) => ({
      ...api.products[0],
      id: String(index + 1),
      title: 'Camera ' + (index + 1),
    }));
    mount('/admin?view=products');
    await screen.findByText('Camera 1');
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await screen.findByText('Camera 22');
    fill('Tìm theo tên hoặc SKU', 'Camera 1');
    fireEvent.click(screen.getByRole('button', { name: 'Tìm sản phẩm' }));
    await screen.findByText('Camera 1');
    expect(screen.queryByText('Camera 22')).toBeNull();
  });
  it('creates a product through the catalog form', async () => {
    member('admin');
    mount('/admin?view=products');
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm sản phẩm' }, { timeout: 4000 }));
    await screen.findByLabelText('Tên sản phẩm');
    expect(screen.queryByLabelText('SKU')).toBeNull();
    expect(screen.queryByLabelText('Slug')).toBeNull();
    expect(screen.getByLabelText('Số lượng tồn kho').value).toBe('1');
    fill('Tên sản phẩm', 'New Camera');
    fill('Danh mục', '1');
    fill('Giá bán (VND)', '990000');
    fireEvent.click(screen.getByRole('tab', { name: /Thông số kỹ thuật/ }));
    fill('Tên thông số 1', 'Cảm biến');
    fill('Giá trị thông số 1', 'APS-C CMOS');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu sản phẩm' }));
    await waitFor(() =>
      expectWrite('/admin/products', 'POST', {
        name: 'New Camera',
        category_id: 1,
        sale_price: 990000,
        stock: 1,
        specifications: { 'Cảm biến': 'APS-C CMOS' },
      }),
    );
  });
  it('archives a product after confirmation', async () => {
    member('admin');
    mount('/admin?view=products');
    const row = (await screen.findByText('Canon Test Camera')).closest('article');
    fireEvent.click(within(row).getByRole('button', { name: 'Sửa sản phẩm' }));
    const editor = screen.getByRole('dialog', { name: 'Sửa sản phẩm' });
    const archive = await within(editor).findByRole('button', { name: 'Lưu trữ sản phẩm' });
    fireEvent.change(within(editor).getByLabelText('Tên sản phẩm'), {
      target: { value: 'Tên đang sửa' },
    });
    archive.focus();
    fireEvent.click(archive);
    const dialog = screen.getByRole('dialog', { name: 'Lưu trữ sản phẩm' });
    expect(fetch.mock.calls.some(([, request]) => request.method === 'DELETE')).toBe(false);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Lưu trữ sản phẩm' })).toBeNull();
    expect(within(editor).getByLabelText('Tên sản phẩm').value).toBe('Tên đang sửa');
    expect(document.activeElement).toBe(archive);
    fireEvent.click(archive);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận lưu trữ' }));
    await waitFor(() => expectWrite('/admin/products/11', 'DELETE'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('keeps the mobile menu and session open until signing out is confirmed', async () => {
    member('admin');
    mount('/admin?view=products');
    fireEvent.click(await screen.findByRole('button', { name: 'Mở menu' }));
    const menu = screen.getByRole('dialog', { name: 'MYFCam · Quản trị' });
    const logout = within(menu).getByRole('button', { name: 'Đăng xuất' });
    logout.focus();
    fireEvent.click(logout);
    const dialog = screen.getByRole('dialog', { name: 'Xác nhận đăng xuất' });
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/auth/logout'))).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(document.activeElement).toBe(logout);
    expect(window.location.pathname).toBe('/admin');
    fireEvent.click(logout);
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Xác nhận đăng xuất' })).getByRole('button', {
        name: 'Đăng xuất',
      }),
    );
    await waitFor(() => expect(document.body.classList.contains('drawer-lock')).toBe(false));
    expect(window.location.pathname).toBe('/');
    expectWrite('/auth/logout', 'POST');
  });
  it('exports filtered users to a workbook', async () => {
    member('admin');
    mount('/admin?view=users');
    await screen.findByRole('button', { name: `Xem hồ sơ ${customer.email}` });
    fill('Lọc vai trò người dùng', 'customer');
    await screen.findByRole('button', { name: `Xem hồ sơ ${customer.email}` });
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel' }));
    await waitFor(() =>
      expect(downloadAdminReport).toHaveBeenCalledWith(
        { users: [expect.objectContaining({ email: customer.email })] },
        expect.objectContaining({ selected: ['users'], reporter: customer.email }),
      ),
    );
  });
});

describe('checkout', () => {
  function prepareCart(price = 1200000) {
    member();
    localStorage.setItem(
      'mfc-cart-laravel:1',
      JSON.stringify([{ ...api.products[0], currentPrice: price, qty: 2 }]),
    );
    mount('/checkout');
  }
  async function placeOrder() {
    await screen.findByRole('heading', { name: 'Địa chỉ giao hàng' });
    fireEvent.click(screen.getByRole('button', { name: 'XÁC NHẬN ĐẶT HÀNG' }));
  }
  it('creates an order, clears cart and renders success after confirmation', async () => {
    prepareCart();
    await placeOrder();
    await screen.findByRole('heading', { name: 'Đặt hàng thành công' });
    expectWrite(
      '/orders',
      'POST',
      {
        method: 'cod',
        shipping_address_id: 23,
        items: [{ product_id: 11, quantity: 2, expected_price: 1200000 }],
      },
      { 'Idempotency-Key': expect.any(String) },
    );
    expect(JSON.parse(localStorage.getItem('mfc-cart-laravel:1'))).toEqual([]);
  });

  it('submits the discount form independently of the order and deduplicates an in-flight check', async () => {
    prepareCart();
    const code = await screen.findByLabelText('Mã giảm giá (nếu có)');
    fill('Mã giảm giá (nếu có)', 'QA10');
    expect(code.form).not.toBe(screen.getByRole('button', { name: 'XÁC NHẬN ĐẶT HÀNG' }).form);
    fireEvent.submit(code.form);
    fireEvent.submit(code.form);
    await screen.findByRole('button', { name: 'Đã áp dụng' });
    expect(fetch.mock.calls.filter(([url]) => new URL(url).pathname === '/api/v1/checkout/discount')).toHaveLength(1);
    expect(fetch.mock.calls.some(([url, options]) => new URL(url).pathname === '/api/v1/orders' && options.method === 'POST')).toBe(false);
  });

  it('returns to checkout after saving the first address', async () => {
    api.addresses = [];
    prepareCart();
    await screen.findByRole('heading', { name: 'Địa chỉ giao hàng' });
    fireEvent.change(await screen.findByLabelText('Số điện thoại'), { target: { value: '0900000000' } });
    const province = screen.getByLabelText('Tỉnh hoặc thành phố');
    fill('Tỉnh hoặc thành phố', province.options[1].value);
    const ward = screen.getByLabelText('Phường hoặc xã');
    fill('Phường hoặc xã', ward.options[1].value);
    fill('Địa chỉ cụ thể', 'Số 3');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu địa chỉ' }));
    await screen.findByRole('heading', { name: 'Địa chỉ giao hàng' });
    expect(window.location.pathname).toBe('/checkout');
    expect(JSON.parse(localStorage.getItem('mfc-cart-laravel:1'))).toHaveLength(1);
  });

  it.each([true, false])('lets checkout save an address outside the location list (manual province: %s)', async (manualProvince) => {
    api.addresses = [];
    prepareCart();
    const province = await screen.findByLabelText('Tỉnh hoặc thành phố');
    const knownProvince = province.options[1].value;
    fill('Số điện thoại', '0900000000');
    fill('Tỉnh hoặc thành phố', manualProvince ? '__other__' : knownProvince);
    if (manualProvince) fill('Nhập tỉnh hoặc thành phố', 'Tỉnh QA');
    else fill('Phường hoặc xã', '__other__');
    fill('Nhập phường hoặc xã', 'Phường QA');
    fill('Nhập tên đường (tùy chọn)', 'Đường QA');
    fill('Địa chỉ cụ thể', 'Địa chỉ thử');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu địa chỉ' }));
    await screen.findByRole('heading', { name: 'Địa chỉ giao hàng' });
    expectWrite('/profile/addresses', 'POST', {
      province: manualProvince ? 'Tỉnh QA' : knownProvince,
      ward: 'Phường QA',
      street: 'Đường QA',
    });
    expect(await screen.findByText(/Địa chỉ thử, Đường QA, Phường QA/)).toBeTruthy();
  });

  it('opens the order QR after bank checkout and shows success after automatic confirmation', async () => {
    api.paymentOptions = { bank_transfer: true };
    api.payment = {
      state: 'waiting', reference: 'TEST-PAY', name: 'BIDV', holder: 'VYART', account: '00001111',
      amount: 2400000, qr_url: 'https://example.test/qr.png', expires_at: new Date(Date.now() + 300_000).toISOString(),
    };
    prepareCart();
    await screen.findByLabelText('Mã giảm giá (nếu có)');
    fill('Mã giảm giá (nếu có)', 'PHOTO10');
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
    await screen.findByRole('button', { name: 'Đã áp dụng' });
    fireEvent.click(await screen.findByRole('radio', { name: /Chuyển khoản ngân hàng/ }));
    fireEvent.click(screen.getByRole('button', { name: 'THANH TOÁN' }));
    expect((await screen.findByRole('img', { name: 'QR chuyển khoản cho đơn này' })).getAttribute('src')).toBe(api.payment.qr_url);
    expect(screen.getByRole('timer').textContent.trim()).toMatch(/^0[45]:\d\d$/);
    expect(screen.queryByRole('button', { name: 'Tôi đã chuyển khoản' })).toBeNull();
    expectWrite('/orders', 'POST', { shipping_address_id: 23, discount_code: 'PHOTO10' });
    api.payment = { ...api.payment, state: 'paid', qr_url: null };
    await screen.findByRole('heading', { name: 'Thanh toán thành công' }, { timeout: 6000 });
    expect(screen.getByText(/Cảm ơn bạn đã mua hàng tại VYART/)).toBeTruthy();
  }, 10000);

  it('offers COD without a manual bank transfer when SePay is unavailable', async () => {
    api.paymentOptions = { cod: true, bank_transfer: false };
    prepareCart();
    await screen.findByText('Chuyển khoản qua SePay hiện chưa khả dụng.');
    expect(screen.getByRole('radio', { name: /Thanh toán khi nhận hàng/ }).checked).toBe(true);
    expect(screen.queryByRole('radio', { name: /Chuyển khoản ngân hàng/ })).toBeNull();
  });

  it('retries a failed payment-option request without clearing checkout input', async () => {
    let loadCount = 0;
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname === '/api/v1/payments/options') {
        loadCount += 1;
        return loadCount === 1
          ? failure('Tạm thời gián đoạn.', 503)
          : ok({ cod: true, bank_transfer: true });
      }
      return handleRequest(url, options);
    });
    prepareCart();
    const retry = await screen.findByRole('button', { name: 'Thử tải lại phương thức' });
    fill('Ghi chú đơn hàng (tùy chọn)', 'Nhận buổi chiều');
    fireEvent.click(retry);
    await screen.findByRole('radio', { name: /Chuyển khoản ngân hàng/ });
    expect(screen.getByLabelText('Ghi chú đơn hàng (tùy chọn)').value).toBe('Nhận buổi chiều');
    expect(screen.queryByText('Chưa tải được lựa chọn chuyển khoản.')).toBeNull();
    expect(loadCount).toBe(2);
  });

  it('retries retrieving the access key on a paid software screen', async () => {
    member();
    api.payment = { state: 'paid', amount: 10000 };
    let loadCount = 0;
    fetch.mockImplementation(async (url, options) => {
      if (new URL(url).pathname === '/api/v1/software/purchases/11/desktop-credentials') {
        loadCount += 1;
        if (loadCount === 1) return failure('Tạm thời gián đoạn.', 503);
      }
      return handleRequest(url, options);
    });
    mount('/checkout/payment?type=software&id=11');
    await screen.findByRole('heading', { name: 'Thanh toán thành công' });
    fireEvent.click(await screen.findByRole('button', { name: 'Thử tải lại mã' }));
    await screen.findByText('MFC-paid-software-token');
    expect(loadCount).toBe(2);
    expect(screen.queryByText('Chưa lấy được mã kích hoạt.')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Thanh toán thành công' })).toBeTruthy();
  });

  it('hides an expired QR and still shows success when an on-time transfer is confirmed', async () => {
    member();
    api.payment = {
      state: 'waiting', reference: 'TEST-EXPIRED', name: 'BIDV', holder: 'VYART', account: '00001111',
      amount: 35000, qr_url: 'https://example.test/qr.png', expires_at: new Date(Date.now() + 1000).toISOString(),
    };
    mount('/checkout/payment?type=order&id=10');
    await screen.findByRole('img', { name: 'QR chuyển khoản cho đơn này' });
    await screen.findByText('Mã thanh toán đã hết hạn', {}, { timeout: 2500 });
    expect(screen.queryByRole('img', { name: 'QR chuyển khoản cho đơn này' })).toBeNull();
    api.payment = { ...api.payment, state: 'expired', qr_url: null };
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => expect(fetch.mock.calls.filter(([url]) => String(url).includes('/orders/10/payment'))).toHaveLength(2));
    api.payment = { ...api.payment, state: 'paid' };
    fireEvent(document, new Event('visibilitychange'));
    await screen.findByRole('heading', { name: 'Thanh toán thành công' });
  });

  it('opens the payment QR for a paid software plan and reveals the access token once paid', async () => {
    member();
    api.software = {
      ...photoBooth,
      plans: [
        {
          id: 5,
          name: 'Photobooth Pro',
          kind: 'monthly',
          price: 90000,
          features: ['Tự động cấp Access Token'],
        },
      ],
    };
    api.payment = {
      state: 'waiting', reference: 'TEST-SOFTWARE', name: 'BIDV', holder: 'VYART', account: '00001111',
      amount: 90000, qr_url: 'https://example.test/software-qr.png',
    };
    mount('/software');
    fireEvent.click(await screen.findByRole('button', { name: 'Mua gói kích hoạt' }));
    await screen.findByRole('heading', { name: 'Thanh toán gói kích hoạt' });
    await screen.findByRole('img', { name: 'QR chuyển khoản cho đơn này' });
    api.payment = { ...api.payment, state: 'paid', qr_url: null };
    fireEvent(document, new Event('visibilitychange'));
    await screen.findByText(/Xem mã kích hoạt trong mục Phần mềm của tôi/);
    await screen.findByText('MFC-paid-software-token');
    expect(screen.getByRole('link', { name: 'Mở Phần mềm của tôi' }).getAttribute('href')).toBe('/profile?tab=software');
    expect(screen.getByRole('link', { name: 'Xem lịch sử giao dịch' }).getAttribute('href')).toBe('/profile?tab=history&type=software');
  });
  it('keeps the cart when the server refuses an outdated price', async () => {
    prepareCart(1000);
    await placeOrder();
    await screen.findByText(/Giá của Canon Test Camera đã thay đổi/);
    expect(JSON.parse(localStorage.getItem('mfc-cart-laravel:1'))).toHaveLength(1);
  });
  it('keeps the cart when the server reports a product is unavailable', async () => {
    prepareCart();
    api.products[0].isOutOfStock = true;
    await placeOrder();
    await screen.findByText(/Canon Test Camera không còn hàng/);
    expect(JSON.parse(localStorage.getItem('mfc-cart-laravel:1'))).toHaveLength(1);
  });

  it('uses modal confirmation dialogs instead of window.confirm for cart removal and admin license actions', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm');

    // Storefront: remove item from cart opens modal popup
    mount('/products');
    const card = await screen.findByRole('link', { name: /Canon Test Camera/ });
    fireEvent.click(card);
    await screen.findByRole('heading', { name: 'Canon Test Camera' });
    fireEvent.click(screen.getByRole('button', { name: /Thêm vào giỏ/ }));
    const cartDrawer = screen.getByRole('dialog', { name: /Giỏ hàng/ });
    fireEvent.click(within(cartDrawer).getByRole('button', { name: 'Xóa Canon Test Camera' }));
    const cartConfirm = await screen.findByRole('dialog', { name: 'Xóa khỏi giỏ hàng' });
    expect(nativeConfirm).not.toHaveBeenCalled();
    fireEvent.click(within(cartConfirm).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog', { name: 'Xóa khỏi giỏ hàng' })).toBeNull();
    expect(within(cartDrawer).getByText('Canon Test Camera')).toBeTruthy();
    fireEvent.click(within(cartDrawer).getByRole('button', { name: 'Xóa Canon Test Camera' }));
    const cartConfirmAgain = await screen.findByRole('dialog', { name: 'Xóa khỏi giỏ hàng' });
    fireEvent.click(within(cartConfirmAgain).getByRole('button', { name: 'Xóa sản phẩm' }));
    await waitFor(() => expect(within(cartDrawer).getByText('Giỏ hàng đang trống.')).toBeTruthy());
    cleanup();

    // Admin software licenses: re-issue key and revoke use modal popup
    member('admin');
    fetch.mockImplementation(async (url, options = {}) => {
      const { pathname } = new URL(url);
      if (pathname === '/api/v1/admin/licenses') {
        return ok([
          {
            id: 77,
            product: 'VYART Photo Booth Desktop',
            plan: 'Gói 1 tháng',
            user_name: 'Khách A',
            user_email: 'khach@example.test',
            active: true,
            key_issued: true,
            revoked_at: null,
            expires_at: null,
          },
          {
            id: 78,
            product: 'VYART Photo Booth Desktop',
            plan: 'Gói dùng thử',
            active: true,
            key_issued: false,
          },
        ]);
      }
      if (pathname === '/api/v1/admin/licenses/77/send-key' && options.method === 'POST') {
        return ok({
          key: 'MFC-reissued-key-999',
          email: 'khach@example.test',
          product: 'VYART Photo Booth Desktop',
          plan: 'Gói 1 tháng',
        });
      }
      if (pathname === '/api/v1/admin/licenses/77/revoke' && options.method === 'POST') {
        return ok({ id: 77, revoked_at: '2026-12-10T15:30:00Z' });
      }
      return handleRequest(url, options);
    });

    mount('/admin?view=software&tab=licenses');
    const reissueButton = await screen.findByRole('button', { name: 'Cấp lại mã', exact: true }, { timeout: 4000 });
    expect(screen.getByRole('button', { name: 'Cấp mã', exact: true })).toBeTruthy();
    fireEvent.click(reissueButton);
    const reissueModal = await screen.findByRole('dialog', { name: 'Cấp lại mã kích hoạt' });
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(within(reissueModal).getByText(/mã cũ sẽ hết hiệu lực/)).toBeTruthy();
    fireEvent.click(within(reissueModal).getByRole('button', { name: 'Cấp lại mã', exact: true }));
    expect(await screen.findByText('MFC-reissued-key-999')).toBeTruthy();

    fireEvent.click(within(reissueButton.closest('article')).getByRole('button', { name: 'Thu hồi bản quyền' }));
    const revokeModal = await screen.findByRole('dialog', { name: 'Thu hồi bản quyền' });
    expect(nativeConfirm).not.toHaveBeenCalled();
    fireEvent.click(within(revokeModal).getByRole('button', { name: 'Xác nhận thu hồi' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Thu hồi bản quyền' })).toBeNull());
    expectWrite('/admin/licenses/77/send-key', 'POST');
    expectWrite('/admin/licenses/77/revoke', 'POST');
  });
});
