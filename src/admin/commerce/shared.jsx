import { useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../state/AuthContext';
import { useShop } from '../../state/ShopContext';
import { ErrorMessage, Loader } from '../../components/UI';

export function useAccess() {
  const { user, role } = useAuth();
  return (...permissions) =>
    role === 'admin' || permissions.some((permission) => user?.permissions?.includes(permission));
}

export function useAdminAction(reload) {
  const { toast } = useShop();
  const [busy, setBusy] = useState(false);
  async function run(path, method, body, headers) {
    if (busy) return null;
    setBusy(true);
    try {
      const result = await apiRequest(path, { method, body, headers });
      reload();
      toast('Đã cập nhật.', 'success');
      return result;
    } catch (error) {
      toast(error.message, 'error');
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

export function Records({ resource, empty, children }) {
  if (resource.loading) return <Loader />;
  if (resource.error) return <ErrorMessage error={resource.error} />;
  if (!resource.data?.length) return <p className="dash-muted">{empty}</p>;
  return resource.data.map(children);
}

export const formValues = (event) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};
export const optionalNumber = (value) => (value === '' ? null : Number(value));
export const dashButton = 'dash-button secondary';
export const dashPrimary = 'dash-button primary';
