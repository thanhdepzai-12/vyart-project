import { apiRequest, buildQuery } from './apiClient';

export const productsPath = (filters = {}, admin = false) =>
  (admin ? '/admin/products' : '/products') + buildQuery(filters);

export const productPath = (id, type) =>
  '/products/' + encodeURIComponent(id) + buildQuery({ type });

export function cartLines(cart, includePrice = false) {
  return cart.map((item) => ({
    product_id: Number(item.id),
    quantity: item.qty,
    ...(includePrice ? { expected_price: item.currentPrice } : {}),
  }));
}

export function placeOrder(cart, { addressId, note, discountCode, method, key }) {
  return apiRequest('/orders', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: {
      items: cartLines(cart, true),
      shipping_address_id: addressId,
      customer_info: { note },
      discount_code: discountCode || undefined,
      method,
    },
  });
}

export function updateResource(path, body, method = 'PATCH') {
  return apiRequest(path, { method, body });
}
