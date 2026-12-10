export const currency = (value) => `${Number(value || 0).toLocaleString('vi-VN')}đ`;
export function formatDate(timestamp) {
  if (!timestamp) return 'Đang xử lý';
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return Number.isNaN(date.getTime()) ? 'Đang xử lý' : date.toLocaleDateString('vi-VN');
}
export function sortItems(items, sort) {
  return [...items].sort((a, b) => {
    if (sort === 'price-asc') return Number(a.currentPrice || 0) - Number(b.currentPrice || 0);
    if (sort === 'price-desc') return Number(b.currentPrice || 0) - Number(a.currentPrice || 0);
    if (sort === 'purchases') return Number(b.purchases || 0) - Number(a.purchases || 0);
    return 0;
  });
}
export const itemKey = (item) =>
  `${item.collectionType === 'accessories' ? 'accessories' : 'products'}:${item.id}`;
export function normalizeCart(value) {
  if (!Array.isArray(value)) return [];
  const items = new Map();
  value.forEach((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || typeof item.title !== 'string') return;
    const price = Number(item.currentPrice);
    const qty = Number(item.qty);
    if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(qty) || qty < 1) return;
    const clean = {
      ...item,
      collectionType: item.collectionType === 'accessories' ? 'accessories' : 'products',
      currentPrice: price,
      qty,
    };
    const key = itemKey(clean);
    if (items.has(key)) clean.qty += items.get(key).qty;
    items.set(key, clean);
  });
  return [...items.values()];
}
export function cartReducer(cart, action) {
  if (action.type === 'clear') return [];
  if (action.type === 'replace') return normalizeCart(action.items);
  if (action.type === 'add') {
    if (action.item.isOutOfStock) return cart;
    const key = itemKey(action.item);
    return cart.some((item) => itemKey(item) === key)
      ? cart.map((item) => (itemKey(item) === key ? { ...item, qty: item.qty + 1 } : item))
      : normalizeCart([...cart, { ...action.item, qty: 1 }]);
  }
  if (action.type === 'remove') return cart.filter((item) => itemKey(item) !== action.key);
  if (action.type === 'quantity')
    return cart.map((item) =>
      itemKey(item) === action.key ? { ...item, qty: Math.max(1, item.qty + action.delta) } : item,
    );
  return cart;
}
export const cartTotal = (cart) =>
  cart.reduce((sum, item) => sum + item.currentPrice * item.qty, 0);
export const statuses = {
  pending: ['Chờ xác nhận', 'orange'],
  confirmed: ['Đã xác nhận', 'blue'],
  processing: ['Đang chuẩn bị', 'blue'],
  shipping: ['Đang giao hàng', 'blue'],
  completed: ['Đã giao thành công', 'green'],
  cancelled: ['Đã hủy', 'red'],
};
