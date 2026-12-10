import test from 'node:test';
import assert from 'node:assert/strict';
import { cartReducer, cartTotal, itemKey, normalizeCart, sortItems } from '../src/utils/shop.js';

const camera = {
  id: 'same-id',
  collectionType: 'products',
  title: 'Camera',
  currentPrice: 1200000,
  qty: 1,
};
const lens = {
  id: 'same-id',
  collectionType: 'accessories',
  title: 'Lens',
  currentPrice: 300000,
  qty: 2,
};

test('old persisted cart is migrated and malformed values do not break checkout', () => {
  assert.deepEqual(normalizeCart(null), []);
  assert.deepEqual(normalizeCart({ items: [] }), []);
  const migrated = normalizeCart([
    { id: 'old-camera', title: 'Old camera', currentPrice: '2000', qty: 2 },
    null,
    { ...camera, currentPrice: -10 },
    { ...lens, qty: 'bad' },
  ]);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].collectionType, 'products');
  assert.equal(cartTotal(migrated), 4000);
});
test('camera and accessory document IDs do not collide', () => {
  let cart = cartReducer([], { type: 'add', item: camera });
  cart = cartReducer(cart, { type: 'add', item: lens });
  assert.equal(cart.length, 2);
  cart = cartReducer(cart, { type: 'quantity', key: itemKey(lens), delta: 2 });
  assert.equal(cart[0].qty, 1);
  assert.equal(cart[1].qty, 3);
  assert.equal(cartTotal(cart), 2100000);
  cart = cartReducer(cart, { type: 'remove', key: itemKey(camera) });
  assert.deepEqual(
    cart.map((item) => item.title),
    ['Lens'],
  );
});
test('adding and changing quantities preserve the previous React state', () => {
  const previous = Object.freeze([Object.freeze({ ...camera })]);
  const next = cartReducer(previous, { type: 'add', item: camera });
  assert.equal(next[0].qty, 2);
  assert.equal(previous[0].qty, 1);
  assert.equal(
    cartReducer(previous, { type: 'quantity', key: itemKey(camera), delta: -1 })[0].qty,
    1,
  );
  assert.deepEqual(cartReducer(previous, { type: 'clear' }), []);
});
test('out of stock products are not added and duplicate persisted items are merged', () => {
  assert.deepEqual(cartReducer([], { type: 'add', item: { ...camera, isOutOfStock: true } }), []);
  const result = normalizeCart([camera, { ...camera, qty: 3 }, lens]);
  assert.equal(result.length, 2);
  assert.equal(result[0].qty, 4);
});
test('catalog sorting preserves the source list', () => {
  const source = Object.freeze([
    Object.freeze({ ...camera, purchases: 2 }),
    Object.freeze({ ...lens, purchases: 10 }),
  ]);
  assert.deepEqual(
    sortItems(source, 'price-asc').map((item) => item.title),
    ['Lens', 'Camera'],
  );
  assert.deepEqual(
    sortItems(source, 'price-desc').map((item) => item.title),
    ['Camera', 'Lens'],
  );
  assert.deepEqual(
    sortItems(source, 'purchases').map((item) => item.title),
    ['Lens', 'Camera'],
  );
  assert.deepEqual(
    source.map((item) => item.title),
    ['Camera', 'Lens'],
  );
});
