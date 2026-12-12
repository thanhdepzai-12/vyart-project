import { normalizeRole } from '../utils/auth.js';

export const SECTIONS = {
  overview: {
    label: 'Tổng quan',
    icon: 'chart-pie',
    group: 'overview',
    description: 'Theo dõi doanh thu, tiền cọc, tồn kho, cho thuê và Photo Booth của cửa hàng.',
  },
  products: {
    label: 'Máy ảnh',
    icon: 'camera',
    group: 'catalog',
    description: 'Quản lý danh mục máy ảnh, giá bán và trạng thái kho.',
  },
  accessories: {
    label: 'Phụ kiện',
    icon: 'headphones',
    group: 'catalog',
    description: 'Quản lý phụ kiện và các sản phẩm nổi bật.',
  },
  catalog: {
    label: 'Danh mục & Thương hiệu',
    icon: 'tags',
    group: 'catalog',
    description: 'Quản lý danh mục sản phẩm và thương hiệu máy ảnh trên MySQL.',
  },
  orders: {
    label: 'Đơn hàng',
    icon: 'bag-shopping',
    group: 'operations',
    description: 'Theo dõi, xử lý và cập nhật đơn hàng của khách hàng.',
  },
  rentals: {
    label: 'Lịch cho thuê',
    icon: 'calendar-check',
    group: 'operations',
    description: 'Xác nhận lịch, bàn giao thiết bị, nhận lại và ghi nhận tiền cọc.',
  },
  software: {
    label: 'Phần mềm & Bản quyền',
    icon: 'laptop-code',
    group: 'operations',
    description: 'Quản lý gói dịch vụ, bản phát hành, thanh toán và mã bản quyền.',
  },
  photobooth: {
    label: 'Photo Booth',
    icon: 'camera-retro',
    group: 'photobooth',
    description: 'Quản lý khung ảnh PNG, Frame Editor, danh mục và thống kê sử dụng.',
  },
  users: {
    label: 'Người dùng',
    icon: 'users',
    group: 'system',
    description: 'Tra cứu hồ sơ, quyền truy cập và lịch sử mua hàng.',
  },
  staff: {
    label: 'Nhân viên & Phân quyền',
    icon: 'user-shield',
    group: 'system',
    description: 'Tạo nhân viên và cấu hình ma trận phân quyền chi tiết theo từng phân hệ.',
  },
  reports: {
    label: 'Báo cáo',
    icon: 'file-excel',
    group: 'system',
    description: 'Lọc dữ liệu cửa hàng và tải báo cáo Excel.',
  },
  audit: {
    label: 'Nhật ký hoạt động',
    icon: 'clock-rotate-left',
    group: 'system',
    description: 'Tra cứu lịch sử thao tác quản trị, phân quyền và xuất báo cáo.',
  },
  settings: {
    label: 'Cài đặt hệ thống',
    icon: 'gear',
    group: 'system',
    description: 'Cấu hình cửa hàng, chuyển khoản ngân hàng, chính sách cho thuê và kho.',
  },
  sepay: {
    label: 'Cài đặt thanh toán',
    icon: 'credit-card',
    group: 'system',
    description: 'Kết nối SePay và đối soát các khoản thu của MYFCam.',
  },
};
export const NAV_GROUPS = [
  { key: 'overview', label: 'TỔNG QUAN' },
  { key: 'catalog', label: 'SẢN PHẨM & KHO' },
  { key: 'operations', label: 'BÁN HÀNG & ĐƠN' },
  { key: 'photobooth', label: 'PHOTO BOOTH' },
  { key: 'system', label: 'QUẢN TRỊ & HỆ THỐNG' },
];
export const COLLECTIONS = ['products', 'accessories', 'orders', 'users'];
export function toDate(value) {
  if (!value) return null;
  const date = value.toDate
    ? value.toDate()
    : value.seconds != null
      ? new Date(value.seconds * 1000)
      : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
export function dateKey(value) {
  const date = toDate(value);
  if (!date) return '';
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (key) => parts.find((item) => item.type === key)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function inDateRange(value, from = '', to = '') {
  if (!from && !to) return true;
  const key = dateKey(value);
  return !!key && (!from || key >= from) && (!to || key <= to);
}
export const searchText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
export function filterRecords(type, items, { search = '', status = '', from = '', to = '' } = {}) {
  const text = searchText(search.trim());
  return items.filter((item) => {
    const haystack =
      type === 'orders'
        ? [item.id, item.userEmail, item.customerInfo?.fullName, item.customerInfo?.phone]
        : type === 'users'
          ? [item.id, item.uid, item.email, item.fullName, item.displayName]
          : [item.id, item.title];
    if (text && !haystack.some((value) => searchText(value).includes(text))) return false;
    if (status) {
      if (type === 'orders' && item.status !== status) return false;
      if (type === 'users' && normalizeRole(item.role) !== status) return false;
      if (type === 'products' || type === 'accessories') {
        if (status === 'in-stock' && item.isOutOfStock) return false;
        if (status === 'out-of-stock' && !item.isOutOfStock) return false;
        if (status === 'featured' && !item.isBestSeller) return false;
      }
    }
    return type !== 'orders' || inDateRange(item.createdAt, from, to);
  });
}
export function dashboardStats(data, now = new Date()) {
  const completed = data.orders.filter((item) => item.status === 'completed');
  const current = dateKey(now);
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${current.slice(0, 7)}-01T12:00:00+07:00`);
    date.setUTCMonth(date.getUTCMonth() - 5 + index);
    const key = dateKey(date).slice(0, 7);
    return {
      key,
      label: `T${Number(key.slice(5))}/${key.slice(2, 4)}`,
      value: completed
        .filter((order) => dateKey(order.createdAt).startsWith(key))
        .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0),
    };
  });
  return {
    revenue: completed.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0),
    pending: data.orders.filter((item) => item.status === 'pending').length,
    catalogCount: data.products.length + data.accessories.length,
    outOfStock: [...data.products, ...data.accessories].filter((item) => item.isOutOfStock).length,
    months,
  };
}
