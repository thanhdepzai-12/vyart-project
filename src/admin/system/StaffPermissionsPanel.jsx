import { useEffect, useState } from 'react';
import { Icon, Loader, Overlay } from '../../components/UI';
import { PanelHeading } from '../Shared';
import { useShop } from '../../state/ShopContext';
import { adminService } from '../../services/adminService';

export default function StaffPermissionsPanel() {
  const { toast } = useShop();
  const [staff, setStaff] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [reloadTick, setReloadTick] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    Promise.all([
      adminService.getStaffList({ signal: controller.signal }),
      adminService.getPermissions({ signal: controller.signal }),
    ])
      .then(([staffList, permList]) => {
        if (controller.signal.aborted) return;
        setStaff(staffList);
        setPermissions(permList);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải danh sách nhân viên & phân quyền.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadTick]);

  const load = () => setReloadTick((value) => value + 1);

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Nhân viên & Phân quyền (RBAC)"
        subtitle="Cấp quyền chi tiết cho nhân viên theo từng phân hệ. Nhân viên không thể tự nâng quyền lên Admin hoặc thay đổi cấu hình bảo mật."
      >
        <button type="button" className="dash-button primary" onClick={() => setCreateOpen(true)}>
          <Icon name="user-plus" /> Thêm nhân viên
        </button>
      </PanelHeading>

      {loading && !hasLoaded ? (
        <Loader text="Đang tải danh sách nhân viên..." />
      ) : error && !hasLoaded ? (
        <div className="dash-error-note" role="alert">
          <Icon name="circle-exclamation" /> {error}
        </div>
      ) : (
        <div className={loading ? 'dash-refreshing' : undefined} aria-busy={loading || undefined}>
          {error && (
            <div className="dash-error-note" role="alert">
              <Icon name="circle-exclamation" /> {error}
            </div>
          )}
          <div className="table-scroll">
            <table className="pba-table">
              <thead>
                <tr>
                  <th>Tài khoản</th>
                  <th>Vai trò</th>
                  <th>Quyền được cấp</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <strong>{member.name}</strong>
                      <small className="pba-subline">{member.email}</small>
                    </td>
                    <td>
                      <span className={`pba-status-pill ${member.role === 'admin' ? 'active' : ''}`}>
                        {member.role === 'admin' ? 'Admin' : 'Nhân viên'}
                      </span>
                    </td>
                    <td>
                      {member.role === 'admin' ? (
                        <span className="muted-text">Toàn quyền quản trị hệ thống</span>
                      ) : member.permissions?.length ? (
                        <div className="pba-perm-tags">
                          {member.permissions.map((slug) => (
                            <code key={slug} className="pba-perm-chip">
                              {slug}
                            </code>
                          ))}
                        </div>
                      ) : (
                        <span className="muted-text">Chưa cấp quyền cụ thể</span>
                      )}
                    </td>
                    <td>
                      {member.role === 'staff' ? (
                        <button
                          type="button"
                          className="dash-button secondary"
                          onClick={() => setEditingMember(member)}
                        >
                          <Icon name="key" /> Phân quyền
                        </button>
                      ) : (
                        <span className="muted-text">Mặc định</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {createOpen && (
        <CreateStaffDialog
          permissions={permissions}
          close={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            load();
            toast('Đã tạo tài khoản nhân viên và ghi nhận nhật ký.', 'success');
          }}
        />
      )}

      {editingMember && (
        <EditPermissionsDialog
          member={editingMember}
          permissions={permissions}
          close={() => setEditingMember(null)}
          onSaved={() => {
            setEditingMember(null);
            load();
            toast('Đã cập nhật quyền nhân viên.', 'success');
          }}
        />
      )}
    </div>
  );
}

function CreateStaffDialog({ permissions, close, onCreated }) {
  const { toast } = useShop();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selected, setSelected] = useState(['dashboard.view', 'sales.manage']);
  const [busy, setBusy] = useState(false);

  function togglePerm(slug) {
    setSelected((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug],
    );
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await adminService.createStaff({
        name: name.trim(),
        email: email.trim(),
        password,
        permissions: selected,
      });
      onCreated();
    } catch (err) {
      toast(err.message || 'Không thể tạo tài khoản nhân viên.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay title="Thêm tài khoản nhân viên" className="dash-dialog" close={() => !busy && close()}>
      <form className="pba-dialog-form" onSubmit={submit}>
        <label className="pbe-field">
          <span>Họ tên *</span>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="pbe-field">
          <span>Email đăng nhập *</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="pbe-field">
          <span>Mật khẩu tạm (tối thiểu 8 ký tự) *</span>
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <div className="pba-perm-grid">
          {permissions.map((perm) => (
            <label key={perm.slug} className="pbe-checkbox">
              <input
                type="checkbox"
                checked={selected.includes(perm.slug)}
                onChange={() => togglePerm(perm.slug)}
              />
              <span>
                <strong>{perm.name}</strong> ({perm.slug})
              </span>
            </label>
          ))}
        </div>
        <div className="dash-form-footer">
          <button type="button" className="dash-button secondary" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button type="submit" className="dash-button primary" disabled={busy}>
            {busy ? 'Đang tạo...' : 'Tạo nhân viên'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}

function EditPermissionsDialog({ member, permissions, close, onSaved }) {
  const { toast } = useShop();
  const [selected, setSelected] = useState(member.permissions || []);
  const [role, setRole] = useState(member.role || 'staff');
  const [busy, setBusy] = useState(false);

  function togglePerm(slug) {
    setSelected((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug],
    );
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await adminService.updateStaffPermissions(member.id, {
        role,
        permissions: role === 'staff' ? selected : [],
      });
      onSaved();
    } catch (err) {
      toast(err.message || 'Không thể cập nhật phân quyền.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay
      title={`Phân quyền: ${member.name}`}
      className="dash-dialog"
      close={() => !busy && close()}
    >
      <form className="pba-dialog-form" onSubmit={submit}>
        <label className="pbe-field">
          <span>Vai trò</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="staff">Nhân viên (Staff)</option>
            <option value="customer">Thu hồi về Khách hàng (Customer)</option>
          </select>
        </label>
        {role === 'staff' && (
          <div className="pba-perm-grid">
            {permissions.map((perm) => (
              <label key={perm.slug} className="pbe-checkbox">
                <input
                  type="checkbox"
                  checked={selected.includes(perm.slug)}
                  onChange={() => togglePerm(perm.slug)}
                />
                <span>
                  <strong>{perm.name}</strong> ({perm.slug})
                </span>
              </label>
            ))}
          </div>
        )}
        <div className="dash-form-footer">
          <button type="button" className="dash-button secondary" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button type="submit" className="dash-button primary" disabled={busy}>
            {busy ? 'Đang lưu...' : 'Lưu phân quyền'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}
