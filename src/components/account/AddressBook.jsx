import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../state/AuthContext';
import { apiRequest } from '../../services/apiClient';
import useApiResource from '../../hooks/useApiResource';
import { ErrorMessage, Field, Loader } from '../common/UI';
import vnAddresses from '../../data/vnAddresses.json';
import '../../styles/checkout.css';

const otherAddress = '__other__';

export default function AddressBook({ returnToCheckout }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const addresses = useApiResource('/profile/addresses');
  const [adding, setAdding] = useState(false);
  const [location, setLocation] = useState({ province: '', ward: '', street: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const wards = vnAddresses.find(({ province }) => province === location.province)?.wards ?? [];
  const streets = wards.find(({ name }) => name === location.ward)?.streets ?? [];
  const manualProvince = location.province === otherAddress;
  const manualWard = manualProvince || location.ward === otherAddress;
  const manualStreet = manualWard || location.street === otherAddress;

  async function save(path, method, body) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await apiRequest(path, { method, body });
      if (method === 'POST' && returnToCheckout && data.is_default) {
        navigate('/checkout', { replace: true });
        return;
      }
      setAdding(false);
      setLocation({ province: '', ward: '', street: '' });
      addresses.reload();
    } catch (failure) {
      setError(Object.values(failure.errors ?? {}).flat()[0] || failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (addresses.loading && !addresses.data) return <Loader />;
  if (addresses.error) return <ErrorMessage error={addresses.error} />;
  const saved = addresses.data ?? [];
  const showForm = adding || saved.length === 0;

  return (
    <div className="account-address-book">
      {returnToCheckout && saved.length === 0 && <p className="muted-text">Thêm địa chỉ nhận hàng để tiếp tục đặt đơn.</p>}
      {saved.map((address) => (
        <div className="mfc-sw-row-card" key={address.id}>
          <div className="mfc-sw-row-info">
            <strong>{address.full_name}</strong>
            <p>{address.phone}</p>
            <p>{address.address}</p>
          </div>
          {address.is_default ? <span className="mfc-co-free-tag">Mặc định</span> : (
            <button className="btn btn-outline" type="button" disabled={busy}
              onClick={() => void save(`/profile/addresses/${address.id}/default`, 'PUT')}>
              Đặt làm mặc định
            </button>
          )}
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      {showForm ? (
        <form className="mfc-co-shell" onSubmit={(event) => {
          event.preventDefault();
          void save('/profile/addresses', 'POST', Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <section className="mfc-co-section">
            <h2 className="mfc-co-section-title">Thông tin giao hàng</h2>
            <div className="mfc-co-fields-grid">
              <Field label="Họ và tên" name="full_name" defaultValue={user?.name || ''} autoComplete="name" maxLength={255} required />
              <Field label="Email" type="email" value={user?.email || ''} readOnly />
            </div>
            <Field label="Số điện thoại" name="phone" type="tel" autoComplete="tel" placeholder="0901 234 567" maxLength={35} required />
            <div className="mfc-co-address-grid">
              <div className="mfc-co-address-field">
                <Field label="Tỉnh hoặc thành phố" name={manualProvince ? undefined : 'province'} as="select"
                  value={location.province} onChange={(event) => setLocation({ province: event.target.value, ward: '', street: '' })} required>
                  <option value="">Chọn Tỉnh hoặc thành phố</option>
                  {vnAddresses.map(({ province }) => <option key={province}>{province}</option>)}
                  <option value={otherAddress}>Tỉnh hoặc thành phố khác</option>
                </Field>
                {manualProvince && <Field label="Nhập tỉnh hoặc thành phố" name="province" maxLength={100} required />}
              </div>
              <div className="mfc-co-address-field">
                {!manualProvince && (
                  <Field label="Phường hoặc xã" name={manualWard ? undefined : 'ward'} as="select" value={location.ward}
                    disabled={!location.province} onChange={(event) => setLocation({ ...location, ward: event.target.value, street: '' })} required>
                    <option value="">{location.province ? 'Chọn Phường hoặc xã' : 'Chọn tỉnh hoặc thành phố trước'}</option>
                    {wards.map(({ name }) => <option key={name}>{name}</option>)}
                    <option value={otherAddress}>Phường hoặc xã khác</option>
                  </Field>
                )}
                {manualWard && <Field label="Nhập phường hoặc xã" name="ward" maxLength={100} required />}
              </div>
              <div className="mfc-co-address-field">
                {!manualWard && (
                  <Field label="Tên đường" name={manualStreet ? undefined : 'street'} as="select" value={location.street}
                    disabled={!location.ward} onChange={(event) => setLocation({ ...location, street: event.target.value })}>
                    <option value="">{location.ward ? 'Chọn tên đường (tùy chọn)' : 'Chọn phường hoặc xã trước'}</option>
                    {streets.map((street) => <option key={street}>{street}</option>)}
                    <option value={otherAddress}>Tên đường khác</option>
                  </Field>
                )}
                {manualStreet && <Field label="Nhập tên đường (tùy chọn)" name="street" maxLength={100} />}
              </div>
            </div>
            <Field label="Địa chỉ cụ thể" name="detail" autoComplete="street-address"
              placeholder="Số nhà, ngõ, tòa nhà" maxLength={190} required />
            <div className="mfc-commerce-actions">
              <button className="btn btn-gold" disabled={busy}>Lưu địa chỉ</button>
              {saved.length > 0 && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setAdding(false)}>Hủy</button>}
            </div>
          </section>
        </form>
      ) : <div className="mfc-commerce-actions">
        <button type="button" className="btn btn-outline" onClick={() => setAdding(true)}>Thêm địa chỉ</button>
        {returnToCheckout && <Link className="btn btn-gold" to="/checkout">Quay lại thanh toán</Link>}
      </div>}
    </div>
  );
}
