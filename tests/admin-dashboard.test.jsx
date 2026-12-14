import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from '../src/App';
import { AuthProvider } from '../src/state/AuthContext';
import { ShopProvider } from '../src/state/ShopContext';
import { adminService } from '../src/services/adminService';
import { photoboothService } from '../src/services/photoboothService';

vi.mock('aos', () => ({ default: { init: vi.fn(), refreshHard: vi.fn() } }));

function mountAdmin(path = '/admin') {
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

const adminAccount = { id: 1, email: 'backend-admin@example.test', role: 'admin' };
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) =>
      json({ data: String(url).endsWith('/cart/merge') ? { items: [] } : adminAccount }),
    ),
  );
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Phase 8 Admin Dashboard panels', () => {
  it('verifies the admin email inside SePay settings', async () => {
    const settings = { verified_email: false, verification_email: adminAccount.email, banks: ['BIDV'] };
    fetch.mockImplementation(async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/sanctum/csrf-cookie') return new Response(null, { status: 204 });
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile')) return json({ data: adminAccount });
      if (pathname.endsWith('/sepay/platform/settings') || pathname.endsWith('/settings/send-email-code')) {
        return json({ data: settings });
      }
      if (pathname.endsWith('/settings/verify-email-code')) {
        expect(JSON.parse(options.body)).toEqual({ code: '012345' });
        return json({ data: { ...settings, verified_email: true, verification_email: null } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    mountAdmin('/admin?view=sepay');

    fireEvent.click(await screen.findByRole('button', { name: 'Gửi mã xác minh' }, { timeout: 4000 }));
    await screen.findByText('Đã gửi mã. Hãy kiểm tra hộp thư của bạn.');
    fireEvent.change(screen.getByLabelText('Mã xác minh email 6 số'), { target: { value: '012345' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh email' }));

    expect(await screen.findByRole('heading', { name: '1. Khai báo tài khoản nhận tiền' })).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe('/admin?view=sepay');
  });

  it('lets the admin reveal and hide the HMAC keys for a saved SePay draft', async () => {
    const draft = {
      version: 'draft-version', bank: 'BIDV', account: '00001111', holder: 'TEST',
      approved_at: '2026-12-08T00:00:00Z', can_reveal_keys: true, prefix: 'MFC', suffix_length: 12,
      test_url: 'https://example.test/webhook/test', webhook_url: 'https://example.test/webhook',
    };
    const reveal = vi.fn();
    fetch.mockImplementation(async (url, options) => {
      const { pathname } = new URL(url);
      if (pathname === '/sanctum/csrf-cookie') return new Response(null, { status: 204 });
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile')) return json({ data: adminAccount });
      if (pathname.endsWith('/sepay/platform/settings')) return json({ data: { verified_email: true, draft } });
      if (pathname.endsWith('/settings/reveal-keys')) {
        reveal(JSON.parse(options.body));
        return json({ data: { connection: draft, secret: 'live-key-sample', test_secret: 'test-key-sample' } });
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    mountAdmin('/admin?view=sepay');

    fireEvent.click(await screen.findByText('Xem khóa HMAC', {}, { timeout: 4000 }));
    expect(screen.queryByText('test-key-sample')).toBeNull();
    fireEvent.change(screen.getByLabelText('Mật khẩu VYART'), { target: { value: 'test-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hiển thị khóa' }));
    expect(await screen.findByText('test-key-sample')).toBeTruthy();
    expect(screen.getByText('live-key-sample')).toBeTruthy();
    expect(reveal).toHaveBeenCalledWith({ version: draft.version, password: 'test-password' });

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn khóa HMAC' }));
    expect(screen.queryByText('test-key-sample')).toBeNull();
    expect(screen.queryByText('live-key-sample')).toBeNull();
  });

  it('redirects a legacy analytics link to the overview after login', async () => {
    let account = null;
    const dashboardRequests = vi.fn();
    fetch.mockImplementation(async (url, options) => {
      const { pathname, search } = new URL(url);
      if (pathname === '/sanctum/csrf-cookie') return new Response(null, { status: 204 });
      if (pathname.endsWith('/auth/login') && options.method === 'POST') {
        account = adminAccount;
        return json({ data: account });
      }
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile'))
        return account ? json({ data: account }) : json({ message: 'Unauthenticated.' }, 401);
      if (pathname.endsWith('/admin/dashboard/overview')) {
        dashboardRequests(search);
        return account ? json({ data: {} }) : json({ message: 'Unauthenticated.' }, 401);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    mountAdmin('/admin?view=analytics');

    await screen.findByRole('heading', { name: 'Đăng nhập' }, { timeout: 4000 });
    expect(dashboardRequests).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/login');
    fireEvent.change(await screen.findByLabelText('Email', {}, { timeout: 4000 }), {
      target: { value: adminAccount.email },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'test-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(
      await screen.findByText('Thống kê tổng hợp hệ thống (MySQL)', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe('/admin');
    await waitFor(() => expect(dashboardRequests).toHaveBeenCalledWith('?period=month'));

    account = null;
    fireEvent.change(screen.getByLabelText('Kỳ thống kê'), { target: { value: 'year' } });
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeTruthy();
  });

  it('denies analytics even if a legacy staff response still contains dashboard permissions', async () => {
    fetch.mockImplementation(async (url) =>
      json({
        data: String(url).endsWith('/cart/merge')
          ? { items: [] }
          : { ...adminAccount, role: 'staff', permissions: ['dashboard.view'] },
      }),
    );
    const overview = vi.spyOn(adminService, 'getDashboardOverview').mockResolvedValue({});
    mountAdmin('/admin?view=analytics');

    expect(
      await screen.findByRole('heading', { name: 'Bạn không có quyền truy cập trang quản trị.' }),
    ).toBeTruthy();
    expect(overview).not.toHaveBeenCalled();
  });

  it('renders real-DB analytics panel separating actual revenue, unpaid value, and refundable deposits', async () => {
    vi.spyOn(adminService, 'getDashboardOverview').mockResolvedValue({
      period: 'month',
      revenue: {
        total_actual_revenue: 18500000,
        sales_revenue: 15000000,
        rental_revenue: 3500000,
        software_revenue: 0,
        unpaid_order_value: 4200000,
        refundable_deposits_held: 6000000,
      },
      months_6: [
        { key: '2026-06', label: 'T6/26', total: 5000000 },
        { key: '2026-07', label: 'T7/26', total: 8000000 },
        { key: '2026-08', label: 'T8/26', total: 9000000 },
        { key: '2026-09', label: 'T9/26', total: 11000000 },
        { key: '2026-10', label: 'T10/26', total: 14000000 },
        { key: '2026-11', label: 'T11/26', total: 18500000 },
      ],
      inventory: {
        active_products: 14,
        categories_count: 4,
        brands_count: 5,
        low_stock_threshold: 5,
        low_stock_products: [{ id: 1, sku: 'SONY-A74', name: 'Sony A7 IV', stock_quantity: 2 }],
      },
      rentals: { module_ready: false, active_count: 0, due_soon_count: 0 },
      software: { module_ready: false, active_licenses: 0, expiring_subscriptions: 0 },
      photobooth: { active_frames: 6, sessions_period: 42, completed_sessions_period: 36 },
      users: { total: 20, customers: 17, admins: 1 },
      recent_audit_count: 9,
    });

    mountAdmin('/admin?view=rentals');

    await screen.findByRole('heading', { name: 'Tổng quan', level: 1 }, { timeout: 4000 });
    expect(window.location.pathname + window.location.search).toBe('/admin');
    const nav = screen.getByRole('navigation', { name: 'Điều hướng quản trị' });
    expect(
      within(nav).getByRole('button', { name: 'Tổng quan' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(within(nav).queryByRole('button', { name: 'Thống kê hệ thống' })).toBeNull();
    expect(within(nav).queryByRole('button', { name: 'Lịch cho thuê' })).toBeNull();
    expect(await screen.findByText('Tổng doanh thu thực nhận')).toBeTruthy();
    expect(screen.getByText('Tiền đặt cọc đang giữ')).toBeTruthy();
    expect(screen.queryByText('Thiết bị cho thuê')).toBeNull();
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname.endsWith('/admin/rentals'))).toBe(false);
    expect(screen.getByText('Sony A7 IV')).toBeTruthy();
  });

  it('removes the staff workspace and preserves its historical audit entries', async () => {
    vi.spyOn(adminService, 'getDashboardOverview').mockResolvedValue({});
    vi.spyOn(adminService, 'getAuditLogs').mockResolvedValue({
      items: [
        {
          id: 10,
          actor_email: 'admin@myfcam.vn',
          actor_role: 'admin',
          module: 'staff',
          action: 'staff.created',
          description: 'Tạo tài khoản nhân viên sales@myfcam.vn',
          ip_address: '127.0.0.1',
          created_at: '2026-11-29T12:00:00Z',
        },
      ],
      meta: { current_page: 1, last_page: 1 },
    });

    mountAdmin('/admin?view=staff');
    const navigation = await screen.findByRole('navigation', { name: 'Điều hướng quản trị' });
    await waitFor(() => expect(location.pathname + location.search).toBe('/admin'));
    expect(within(navigation).queryByRole('button', { name: /Nhân viên/ })).toBeNull();
    expect(fetch.mock.calls.some(([url]) => new URL(url).pathname === '/api/v1/admin/staff')).toBe(false);
    fireEvent.click(within(navigation).getByRole('button', { name: 'Nhật ký hoạt động' }));
    expect(await screen.findByText('staff.created')).toBeTruthy();
  });

  it('offers seven active report types and still exports the revenue report', async () => {
    vi.spyOn(adminService, 'getReportPreview').mockResolvedValue({
      type: 'revenue',
      title: 'Báo cáo doanh thu tổng hợp MYFCam',
      module_ready: true,
      columns: [
        { key: 'source', label: 'Khoản mục' },
        { key: 'amount', label: 'Số tiền (VND)' },
      ],
      rows: [{ source: 'TỔNG DOANH THU THỰC NHẬN', amount: 18500000 }],
    });
    const exportSpy = vi
      .spyOn(adminService, 'downloadReportExcel')
      .mockResolvedValue('myfcam-report-revenue.xlsx');

    mountAdmin('/admin?view=reports');

    const types = await screen.findByRole('group', { name: 'Loại báo cáo' });
    expect(within(types).getAllByRole('button')).toHaveLength(7);
    expect(within(types).queryByRole('button', { name: 'Đơn cho thuê' })).toBeNull();
    expect(await screen.findByText('TỔNG DOANH THU THỰC NHẬN')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel (.xlsx)' }));
    await waitFor(() => expect(exportSpy).toHaveBeenCalledWith('revenue', { period: 'month' }));
  });

  it('ignores older previews and exports with the same applied report filters', async () => {
    let resolveOlder;
    let olderSignal;
    const preview = vi
      .spyOn(adminService, 'getReportPreview')
      .mockImplementation((type, filters, { signal }) => {
        if (type === 'software' && !filters.status) {
          olderSignal = signal;
          return new Promise((resolve) => {
            resolveOlder = resolve;
          });
        }
        return Promise.resolve({
          module_ready: true,
          columns: [{ key: 'name', label: 'Tên' }],
          rows: [{ name: 'Bộ lọc hiện tại' }],
        });
      });
    const download = vi.spyOn(adminService, 'downloadReportExcel').mockResolvedValue('report.xlsx');
    mountAdmin('/admin?view=reports');

    fireEvent.click(await screen.findByRole('button', { name: 'Phần mềm Photo Booth' }));
    await waitFor(() => expect(olderSignal).toBeDefined());
    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'inactive' } });
    expect(screen.getByRole('button', { name: 'Xuất Excel (.xlsx)' }).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-02' } });
    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xem dữ liệu' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Ngày kết thúc/);
    expect(preview).not.toHaveBeenCalledWith(
      'software',
      expect.objectContaining({ status: 'inactive' }),
      expect.anything(),
    );

    fireEvent.change(screen.getByLabelText('Đến ngày'), { target: { value: '2026-12-03' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xem dữ liệu' }));
    await screen.findByText('Bộ lọc hiện tại');
    expect(olderSignal.aborted).toBe(true);
    resolveOlder({ columns: [{ key: 'name', label: 'Tên' }], rows: [{ name: 'Kết quả cũ' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Excel (.xlsx)' }));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith('software', {
        from: '2026-12-02',
        to: '2026-12-03',
        status: 'inactive',
      }),
    );
    expect(screen.queryByText('Kết quả cũ')).toBeNull();
  });

  it('rejects the reports route for a legacy staff account with old finance permissions', async () => {
    fetch.mockImplementation(async () =>
      json({ data: { ...adminAccount, role: 'staff', permissions: ['reports.view', 'reports.export'] } }),
    );
    const preview = vi.spyOn(adminService, 'getReportPreview').mockResolvedValue({ rows: [] });
    mountAdmin('/admin?view=reports');
    await screen.findByRole('heading', { name: 'Bạn không có quyền truy cập trang quản trị.' });
    expect(preview).not.toHaveBeenCalled();
  });

  it('debounces UsersPanel search and keeps the table mounted while fetching', async () => {
    const userRequests = [];
    let resolveSearch;
    fetch.mockImplementation(async (url) => {
      const { pathname, searchParams } = new URL(url);
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile')) return json({ data: adminAccount });
      if (pathname.endsWith('/admin/orders')) return json({ data: [] });
      if (pathname.endsWith('/admin/users')) {
        const q = searchParams.get('q') || '';
        userRequests.push(q);
        if (q === 'an') {
          return new Promise((resolve) => {
            resolveSearch = () =>
              resolve(
                json({
                  data: [
                    {
                      id: 2,
                      name: 'An Nguyen',
                      email: 'an@example.test',
                      role: 'customer',
                      created_at: '2026-11-01T00:00:00Z',
                    },
                  ],
                  meta: { current_page: 1, last_page: 1, total: 1 },
                }),
              );
          });
        }
        return json({
          data: [
            {
              id: 1,
              name: 'Initial User',
              email: 'initial@example.test',
              role: 'customer',
              created_at: '2026-11-01T00:00:00Z',
            },
          ],
          meta: { current_page: 1, last_page: 1, total: 1 },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    mountAdmin('/admin?view=users');
    const initialTable = await screen.findByRole('table', { name: 'Người dùng' }, { timeout: 4000 });
    expect(screen.getByText('Initial User')).toBeTruthy();

    const searchInput = screen.getByPlaceholderText('Tìm tên, email hoặc ID...');
    fireEvent.change(searchInput, { target: { value: 'a' } });
    fireEvent.change(searchInput, { target: { value: 'an' } });

    // Table stays mounted immediately on keystroke (no Loader flash)
    expect(screen.getByRole('table', { name: 'Người dùng' })).toBe(initialTable);
    expect(userRequests).toEqual(['']);

    await waitFor(() => expect(userRequests).toEqual(['', 'an']), { timeout: 2000 });
    // Even while the debounced request is in flight, the exact same table DOM node remains mounted
    expect(screen.getByRole('table', { name: 'Người dùng' })).toBe(initialTable);
    expect(screen.getByText('Initial User')).toBeTruthy();

    resolveSearch();
    expect(await screen.findByText('An Nguyen')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Người dùng' })).toBe(initialTable);
  });

  it('starts on page one when returning to a previous user filter', async () => {
    const requests = [];
    fetch.mockImplementation(async (url) => {
      const { pathname, searchParams } = new URL(url);
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile')) return json({ data: adminAccount });
      if (pathname.endsWith('/admin/orders')) return json({ data: [] });
      if (pathname.endsWith('/admin/users')) {
        const role = searchParams.get('role') || '';
        const page = Number(searchParams.get('page'));
        requests.push([role, page]);
        return json({
          data: [{ id: 2, name: 'Shop User', email: 'shop@example.test', role: 'customer' }],
          meta: { current_page: page, last_page: 3, total: 30 },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    mountAdmin('/admin?view=users');
    fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
    await screen.findByText('Trang 2 / 3');

    const filter = screen.getByRole('combobox', { name: 'Lọc vai trò người dùng' });
    fireEvent.change(filter, { target: { value: 'customer' } });
    await screen.findByText('Trang 1 / 3');
    fireEvent.change(filter, { target: { value: '' } });

    await waitFor(() => expect(requests).toEqual([['', 1], ['', 2], ['customer', 1], ['', 1]]));
  });

  it('debounces AuditLogsPanel actor filter and keeps the table mounted while refreshing', async () => {
    let resolveFiltered;
    const auditSpy = vi.spyOn(adminService, 'getAuditLogs').mockImplementation((params) => {
      if (params.actor === 'ops') {
        return new Promise((resolve) => {
          resolveFiltered = () =>
            resolve({
              items: [
                {
                  id: 22,
                  actor_email: 'ops@myfcam.vn',
                  actor_role: 'staff',
                  module: 'orders',
                  action: 'order.updated',
                  description: 'Cập nhật đơn',
                  ip_address: '127.0.0.1',
                  created_at: '2026-11-29T12:00:00Z',
                },
              ],
              meta: { current_page: 1, last_page: 1 },
            });
        });
      }
      return Promise.resolve({
        items: [
          {
            id: 10,
            actor_email: 'admin@myfcam.vn',
            actor_role: 'admin',
            module: 'staff',
            action: 'staff.created',
            description: 'Tạo nhân viên',
            ip_address: '127.0.0.1',
            created_at: '2026-11-29T12:00:00Z',
          },
        ],
        meta: { current_page: 1, last_page: 1 },
      });
    });

    mountAdmin('/admin?view=audit');
    expect(await screen.findByText('staff.created', {}, { timeout: 4000 })).toBeTruthy();
    const initialTable = document.querySelector('.pba-table');
    expect(initialTable).toBeTruthy();

    const input = screen.getByPlaceholderText('Lọc theo email người thực hiện...');
    fireEvent.change(input, { target: { value: 'o' } });
    fireEvent.change(input, { target: { value: 'op' } });
    fireEvent.change(input, { target: { value: 'ops' } });

    expect(document.querySelector('.pba-table')).toBe(initialTable);
    expect(auditSpy).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(auditSpy).toHaveBeenCalledTimes(2), { timeout: 2000 });
    expect(auditSpy.mock.calls[1][0].actor).toBe('ops');
    expect(document.querySelector('.pba-table')).toBe(initialTable);

    resolveFiltered();
    expect(await screen.findByText('order.updated')).toBeTruthy();
    expect(document.querySelector('.pba-table')).toBe(initialTable);
  });

  it('debounces PhotoBooth FramesTab search without refetching categories or unmounting the table', async () => {
    let resolveSearch;
    const catSpy = vi
      .spyOn(photoboothService, 'getAdminCategories')
      .mockResolvedValue([{ id: 1, name: 'Classic' }]);
    const framesSpy = vi.spyOn(photoboothService, 'getAdminFrames').mockImplementation((params) => {
      if (params.search === 'gold') {
        return new Promise((resolve) => {
          resolveSearch = () =>
            resolve({
              items: [
                {
                  id: 2,
                  name: 'Gold Strip',
                  thumbnail_url: '/frame-gold.png',
                  category: { name: 'Classic' },
                  canvas_width: 1200,
                  canvas_height: 3600,
                  photo_count: 4,
                  sessions_count: 5,
                  is_active: true,
                  sort_order: 1,
                },
              ],
              meta: { current_page: 1, last_page: 1, total: 1 },
            });
        });
      }
      return Promise.resolve({
        items: [
          {
            id: 1,
            name: 'Classic White',
            thumbnail_url: '/frame-white.png',
            category: { name: 'Classic' },
            canvas_width: 1200,
            canvas_height: 3600,
            photo_count: 4,
            sessions_count: 10,
            is_active: true,
            sort_order: 0,
          },
        ],
        meta: { current_page: 1, last_page: 1, total: 1 },
      });
    });

    mountAdmin('/admin/photobooth/frames');
    expect(await screen.findByText('Classic White', {}, { timeout: 4000 })).toBeTruthy();
    expect(window.location.pathname + window.location.search).toBe('/admin?view=photobooth&tab=frames');
    const initialTable = document.querySelector('.pba-table');
    expect(initialTable).toBeTruthy();

    const searchInput = screen.getByPlaceholderText('Tìm theo tên khung...');
    fireEvent.change(searchInput, { target: { value: 'go' } });
    fireEvent.change(searchInput, { target: { value: 'gold' } });

    expect(document.querySelector('.pba-table')).toBe(initialTable);
    expect(framesSpy).toHaveBeenCalledTimes(1);

    await waitFor(() => expect(framesSpy).toHaveBeenCalledTimes(2), { timeout: 2000 });
    expect(framesSpy.mock.calls[1][0].search).toBe('gold');
    expect(catSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.pba-table')).toBe(initialTable);

    resolveSearch();
    expect(await screen.findByText('Gold Strip')).toBeTruthy();
    expect(document.querySelector('.pba-table')).toBe(initialTable);
  });

  it('keeps CatalogEditor form mounted with unsaved edits when uploading an image triggers reload', async () => {
    const product = {
      id: '11',
      title: 'Sony A7 IV',
      sku: 'SONY-A74',
      slug: 'sony-a7-iv',
      category_id: 1,
      brand_id: null,
      condition: 'new',
      currentPrice: 52000000,
      oldPrice: null,
      rental_price: null,
      rental_deposit: 0,
      low_stock_threshold: 3,
      description: 'Original description',
      specifications: {},
      is_active: true,
      isBestSeller: false,
      stock: 5,
    };
    let resolveReload;
    let detailCalls = 0;

    fetch.mockImplementation(async (url, options = {}) => {
      const { pathname } = new URL(url);
      if (pathname === '/sanctum/csrf-cookie') return new Response(null, { status: 204 });
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile')) return json({ data: adminAccount });
      if (pathname.endsWith('/admin/products')) {
        return json({ data: [product], meta: { current_page: 1, last_page: 1 } });
      }
      if (pathname.endsWith('/admin/catalog/categories')) {
        return json({ data: [{ id: 1, name: 'Máy ảnh', collection_type: 'products' }] });
      }
      if (pathname.endsWith('/admin/catalog/brands')) return json({ data: [] });
      if (pathname.endsWith('/admin/products/11/images') && options.method === 'POST') {
        return json({ data: { id: 99, url: '/uploaded.webp' } });
      }
      if (pathname.endsWith('/admin/products/11')) {
        detailCalls += 1;
        if (detailCalls >= 2) {
          return new Promise((resolve) => {
            resolveReload = () => resolve(json({ data: product }));
          });
        }
        return json({ data: product });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    mountAdmin('/admin?view=products');
    const editBtn = await screen.findByRole('button', { name: 'Sửa sản phẩm' }, { timeout: 4000 });
    fireEvent.click(editBtn);

    const dialog = screen.getByRole('dialog', { name: 'Sửa sản phẩm' });
    const nameInput = await within(dialog).findByLabelText('Tên sản phẩm');
    expect(within(dialog).queryByLabelText('Giá thuê mỗi ngày (VND)')).toBeNull();
    expect(within(dialog).queryByLabelText('Tiền cọc (VND)')).toBeNull();
    fireEvent.change(nameInput, { target: { value: 'Sony A7 IV Draft' } });

    const fileInput = within(dialog).getByLabelText('Ảnh sản phẩm');
    const file = new File(['img'], 'camera.webp', { type: 'image/webp' });
    expect(fileInput.multiple).toBe(false);
    expect(within(dialog).getByLabelText('Hiển thị').closest('.mfc-sw-check')).toBeTruthy();
    expect(within(dialog).getByLabelText('Nổi bật').closest('.mfc-sw-check')).toBeTruthy();
    expect(
      within(dialog).getByLabelText('Dùng làm ảnh đại diện').closest('.mfc-sw-check'),
    ).toBeTruthy();

    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const createUrlSpy = vi.fn(() => 'blob:mock-camera-preview');
    const revokeUrlSpy = vi.fn();
    URL.createObjectURL = createUrlSpy;
    URL.revokeObjectURL = revokeUrlSpy;

    try {
      const zone = fileInput.closest('.mfc-file-upload-zone');
      fireEvent.drop(zone, {
        dataTransfer: { files: [file, new File(['img'], 'lens.webp', { type: 'image/webp' })] },
      });
      expect(within(dialog).getByText('Chỉ chọn một tệp trong mỗi lần tải lên.')).toBeTruthy();
      fireEvent.change(fileInput, { target: { files: [file] } });
      expect(within(dialog).getByText('camera.webp')).toBeTruthy();
      const previewImg = within(dialog).getByAltText('Xem trước camera.webp');
      expect(previewImg.getAttribute('src')).toBe('blob:mock-camera-preview');
      expect(previewImg.closest('.mfc-file-upload-badge.has-preview')).toBeTruthy();
      fireEvent.submit(fileInput.closest('form'));
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }

    await waitFor(() => expect(resolveReload).toBeDefined());
    // While product.reload() is in flight, the input MUST stay mounted with the draft text intact
    expect(within(dialog).getByLabelText('Tên sản phẩm')).toBe(nameInput);
    expect(nameInput.value).toBe('Sony A7 IV Draft');

    resolveReload();
    await waitFor(() => expect(within(dialog).getByLabelText('Tên sản phẩm')).toBe(nameInput));
    expect(nameInput.value).toBe('Sony A7 IV Draft');
  });

  it('renders the redesigned inventory dialog with quick presets and stock ledger table', async () => {
    let stock = 12;
    const movements = [
      {
        id: 2,
        delta: -1,
        stock_after: 12,
        reason: 'Giữ hàng cho MFC-ORDER-1',
        created_at: '2026-12-09T10:00:00Z',
      },
      {
        id: 1,
        delta: 13,
        stock_after: 13,
        reason: 'Nhập lô đầu tiên',
        created_at: '2026-12-01T10:00:00Z',
      },
    ];
    const makeProduct = () => ({
      id: '11',
      title: 'Fujifilm X100VI',
      sku: 'FUJI-X100VI',
      currentPrice: 44000000,
      rental_price: null,
      low_stock_threshold: 3,
      stock,
    });

    fetch.mockImplementation(async (url, options = {}) => {
      const { pathname } = new URL(url);
      if (pathname === '/sanctum/csrf-cookie') return new Response(null, { status: 204 });
      if (pathname.endsWith('/cart/merge')) return json({ data: { items: [] } });
      if (pathname.endsWith('/profile')) return json({ data: adminAccount });
      if (pathname.endsWith('/admin/products')) {
        return json({ data: [makeProduct()], meta: { current_page: 1, last_page: 1 } });
      }
      if (pathname.endsWith('/admin/products/11/stock') && options.method === 'POST') {
        const body = JSON.parse(options.body);
        stock += body.delta;
        movements.unshift({
          id: 3,
          delta: body.delta,
          stock_after: stock,
          reason: body.reason,
          created_at: '2026-12-10T07:00:00Z',
        });
        return json({ data: makeProduct() });
      }
      if (pathname.endsWith('/admin/products/11/stock')) return json({ data: [...movements] });
      if (pathname.endsWith('/admin/products/11/units')) return json({ data: [] });
      if (pathname.endsWith('/admin/products/11')) return json({ data: makeProduct() });
      throw new Error(`Unexpected request: ${url}`);
    });

    mountAdmin('/admin?view=products');
    fireEvent.click(await screen.findByRole('button', { name: 'Quản lý kho' }, { timeout: 4000 }));

    const dialog = screen.getByRole('dialog', { name: 'Quản lý kho' });
    expect(await within(dialog).findByText('Fujifilm X100VI')).toBeTruthy();
    expect(within(dialog).getByText('Sẵn sàng bán')).toBeTruthy();
    expect(within(dialog).getByText('Giữ hàng cho MFC-ORDER-1')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: '+5' }));
    expect(within(dialog).getByText('Tồn kho sau điều chỉnh: 17')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Lý do'), {
      target: { value: 'Nhập thêm từ nhà phân phối' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận nhập/xuất' }));

    expect(await within(dialog).findByText('Nhập thêm từ nhà phân phối')).toBeTruthy();
    const ledger = within(dialog).getByRole('table');
    const entry = within(ledger).getByRole('row', { name: /Nhập thêm từ nhà phân phối/ });
    expect(within(entry).getByText('+5')).toBeTruthy();
    expect(within(entry).getByText('17')).toBeTruthy();
  });

  it('renders order status breakdown, recent orders, top products, and refreshes overview metrics', async () => {
    const overviewSpy = vi.spyOn(adminService, 'getDashboardOverview').mockResolvedValue({
      period: 'month',
      generated_at: '2026-12-10T12:00:00Z',
      revenue: {
        total_actual_revenue: 24000000,
        sales_revenue: 20000000,
        software_revenue: 4000000,
        rental_revenue: 0,
        unpaid_order_value: 3200000,
        refundable_deposits_held: 0,
      },
      months_6: [
        { key: '2026-07', label: 'T7/26', sales: 4000000, software: 1000000, total: 5000000 },
        { key: '2026-12', label: 'T12/26', sales: 20000000, software: 4000000, total: 24000000 },
      ],
      orders_by_status: [
        { status: 'pending', count: 2, total_amount: 3200000 },
        { status: 'completed', count: 5, total_amount: 20000000 },
      ],
      recent_orders: [
        {
          id: 91,
          code: 'MFC-9001',
          status: 'completed',
          total_amount: 12500000,
          created_at: '2026-12-10T09:30:00Z',
          payment_status: 'paid',
        },
      ],
      top_products: [{ name: 'Canon AE-1 Program', units_sold: 7 }],
      inventory: {
        active_products: 18,
        categories_count: 5,
        brands_count: 6,
        low_stock_threshold: 5,
        low_stock_products: [],
      },
      software: { module_ready: true, active_licenses: 12, expiring_subscriptions: 1 },
      photobooth: { active_frames: 8, sessions_period: 25, completed_sessions_period: 20 },
      users: { total: 45, customers: 40, admins: 1 },
      recent_audit_count: 14,
    });

    mountAdmin('/admin');

    expect(await screen.findByText('Phân bổ đơn hàng', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText('MFC-9001')).toBeTruthy();
    expect(screen.getByText('Canon AE-1 Program')).toBeTruthy();
    expect(screen.getByText('7 sp')).toBeTruthy();
    expect(screen.getByText('Ổn định')).toBeTruthy();
    expect(screen.getByText('80% hoàn thành')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Làm mới số liệu tổng quan' }));
    await waitFor(() => expect(overviewSpy).toHaveBeenCalledTimes(2));
  });
});
