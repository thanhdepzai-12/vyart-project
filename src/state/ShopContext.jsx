import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { cartReducer, normalizeCart, cartTotal } from '../utils/shop';
import { apiRequest } from '../services/apiClient';
import { cartLines, productPath } from '../services/commerceService';
import { useAuth } from './AuthContext';

const ShopContext = createContext(null);
const guestCartKey = 'mfc-cart-laravel';

function loadCart(key) {
  try {
    return normalizeCart(JSON.parse(localStorage.getItem(key) || '[]'));
  } catch {
    return [];
  }
}
export function ShopProvider({ children }) {
  const auth = useAuth();
  const id = auth?.user?.id;
  const storageKey = id ? `${guestCartKey}:${id}` : guestCartKey;
  return (
    <ShopStateProvider key={storageKey} storageKey={storageKey} userId={id}>
      {children}
    </ShopStateProvider>
  );
}

function ShopStateProvider({ children, storageKey, userId }) {
  const [cart, dispatch] = useReducer(cartReducer, storageKey, loadCart);
  const [drawer, setDrawer] = useState(null);
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Set());
  const nextId = useRef(0);
  const toast = useCallback((message, type = 'info') => {
    const id = ++nextId.current;
    setToasts((current) => [...current, { id, message, type }]);
    const timer = setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
      timers.current.delete(timer);
    }, 4500);
    timers.current.add(timer);
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cart));
    } catch {
      toast('Không thể lưu giỏ hàng trên trình duyệt này.', 'warning');
    }
  }, [cart, toast, storageKey]);
  useEffect(() => {
    function sync(event) {
      if (event.key === storageKey) {
        try {
          dispatch({ type: 'replace', items: JSON.parse(event.newValue || '[]') });
        } catch {
          /* Ignore malformed external storage. */
        }
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [storageKey]);
  useCartSynchronization({ cart, userId, dispatch, toast });
  function addToCart(item, open = true) {
    if (item.isOutOfStock) {
      toast('Sản phẩm này đang tạm hết hàng.', 'warning');
      return;
    }
    dispatch({ type: 'add', item });
    toast('Đã thêm vào giỏ hàng.', 'success');
    if (open) setDrawer('cart');
  }
  return (
    <ShopContext.Provider
      value={{
        cart,
        dispatch,
        total: cartTotal(cart),
        count: cart.reduce((sum, item) => sum + item.qty, 0),
        drawer,
        setDrawer,
        addToCart,
        toast,
      }}
    >
      {children}
      <div className="toast-container" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`toast ${item.type}`}
            role={item.type === 'error' ? 'alert' : 'status'}
          >
            {item.message}
          </div>
        ))}
      </div>
    </ShopContext.Provider>
  );
}

function useCartSynchronization({ cart, userId, dispatch, toast }) {
  const [ready, setReady] = useState(false);
  const latest = useRef(cart);
  latest.current = cart;
  const active = useRef(false);
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    if (!userId) return;
    let current = true;
    active.current = true;
    const guest = loadCart(guestCartKey);
    const initial = latest.current;
    const local = new Map();
    for (const row of [...guest, ...initial]) {
      const existing = local.get(row.id);
      local.set(row.id, { ...row, qty: Math.min(99, Math.max(row.qty, existing?.qty || 0)) });
    }

    async function sync() {
      try {
        const { data } = await apiRequest('/cart/merge', {
          method: 'POST',
          body: { items: cartLines([...local.values()].slice(0, 50)) },
        });
        const hydrated = await Promise.all(
          data.items.map(async (line) => {
            const cached = local.get(String(line.product_id));
            if (cached) return { ...cached, qty: line.quantity };
            try {
              const { data: product } = await apiRequest(productPath(line.product_id));
              return product.currentPrice === null ? null : { ...product, qty: line.quantity };
            } catch (error) {
              if (error.status === 404) return null;
              throw error;
            }
          }),
        );
        if (!current) return;
        const reconciled = new Map(hydrated.filter(Boolean).map((row) => [row.id, row]));
        const touched = new Map(latest.current.map((row) => [row.id, row]));
        for (const row of initial) if (!touched.has(row.id)) reconciled.delete(row.id);
        for (const row of latest.current)
          if (initial.find((old) => old.id === row.id) !== row) reconciled.set(row.id, row);
        dispatch({ type: 'replace', items: [...reconciled.values()] });
        try {
          localStorage.removeItem(guestCartKey);
        } catch {
          /* cart remains available in memory */
        }
        setReady(true);
      } catch (error) {
        if (current && error.status !== 401)
          toast('Chưa thể đồng bộ giỏ hàng. Tải lại trang để thử lại.', 'warning');
      }
    }
    void sync();
    return () => {
      current = false;
      active.current = false;
    };
  }, [userId, dispatch, toast]);

  useEffect(() => {
    if (!userId || !ready) return;
    const timeout = setTimeout(() => {
      writes.current = writes.current
        .then(() => {
          if (!active.current) return undefined;
          const items = cartLines(latest.current)
            .slice(0, 50)
            .map((line) => ({ ...line, quantity: Math.min(99, line.quantity) }));
          return apiRequest('/cart', { method: 'PUT', body: { items } });
        })
        .catch((error) => {
          if (active.current && error.status !== 401)
            toast('Giỏ hàng đang được giữ trên trình duyệt.', 'warning');
        });
    }, 200);
    return () => clearTimeout(timeout);
  }, [cart, userId, ready, toast]);
}
export const useShop = () => useContext(ShopContext);
