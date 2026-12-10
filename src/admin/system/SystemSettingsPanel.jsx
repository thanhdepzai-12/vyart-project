import { useEffect, useState } from 'react';
import { Icon, Loader } from '../../components/UI';
import { PanelHeading } from '../Shared';
import { useShop } from '../../state/ShopContext';
import { adminService } from '../../services/adminService';

const SETTING_SCHEMA = [
  { group: 'store', key: 'store.name', label: 'Tên thương hiệu cửa hàng', type: 'text', is_public: true },
  { group: 'store', key: 'store.hotline', label: 'Hotline liên hệ', type: 'text', is_public: true },
  { group: 'store', key: 'store.email', label: 'Email hỗ trợ', type: 'email', is_public: true },
  { group: 'store', key: 'store.address', label: 'Địa chỉ cửa hàng', type: 'text', is_public: true },
  { group: 'rental', key: 'rental.default_deposit_percent', label: 'Tỷ lệ đặt cọc thuê mặc định (%)', type: 'number', is_public: false },
  { group: 'rental', key: 'rental.late_fee_percent_per_day', label: 'Phí trả muộn mỗi ngày (% giá thuê)', type: 'number', is_public: false },
  { group: 'rental', key: 'rental.min_rental_hours', label: 'Thời gian thuê tối thiểu (giờ)', type: 'number', is_public: true },
  { group: 'inventory', key: 'inventory.low_stock_threshold', label: 'Ngưỡng cảnh báo sắp hết hàng', type: 'number', is_public: false },
  { group: 'inventory', key: 'inventory.reservation_hold_minutes', label: 'Thời gian giữ hàng khi thanh toán (phút)', type: 'number', is_public: false },
];

const GROUP_LABELS = {
  store: 'Thông tin cửa hàng',
  rental: 'Chính sách cho thuê & đặt cọc',
  inventory: 'Cấu hình tồn kho & giữ hàng',
};

export default function SystemSettingsPanel() {
  const { toast } = useShop();
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    adminService
      .getSettings()
      .then((list) => {
        if (!active) return;
        const map = {};
        (list || []).forEach((item) => {
          map[item.key] = item.value ?? '';
        });
        setValues(map);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Không thể tải cấu hình hệ thống.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = SETTING_SCHEMA.map((def) => ({
        group: def.group,
        key: def.key,
        value: def.type === 'number' ? Number(values[def.key] || 0) : String(values[def.key] ?? ''),
        is_public: def.is_public,
      }));
      await adminService.updateSettings(payload);
      toast('Đã lưu cài đặt hệ thống và ghi nhật ký.', 'success');
    } catch (err) {
      toast(err.message || 'Không thể lưu cài đặt hệ thống.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Cài đặt hệ thống MYFCam"
        subtitle="Cấu hình thông tin cửa hàng, chính sách cho thuê và ngưỡng kho (chỉ Admin có quyền thay đổi)."
      />

      {loading ? (
        <Loader text="Đang tải cấu hình hệ thống..." />
      ) : error ? (
        <div className="dash-error-note" role="alert">
          <Icon name="circle-exclamation" /> {error}
        </div>
      ) : (
        <form className="pba-settings-form" onSubmit={handleSave}>
          {Object.entries(GROUP_LABELS).map(([groupKey, groupTitle]) => (
            <section className="pba-settings-group" key={groupKey}>
              <h3>{groupTitle}</h3>
              <div className="pbe-meta-grid">
                {SETTING_SCHEMA.filter((s) => s.group === groupKey).map((field) => (
                  <label className="pbe-field" key={field.key}>
                    <span>{field.label}</span>
                    <input
                      type={field.type}
                      value={values[field.key] ?? ''}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                    />
                  </label>
                ))}
              </div>
            </section>
          ))}

          <div className="dash-form-footer">
            <button type="submit" className="dash-button primary" disabled={saving}>
              <Icon name="floppy-disk" /> {saving ? 'Đang lưu...' : 'Lưu toàn bộ cài đặt'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
