import { useState } from 'react';
import { currency, formatDate } from '../utils/shop';
import { ErrorMessage, Icon, Loader, Overlay, Status } from '../components/UI';
import { toDate } from './model';
import DataTable from './DataTable';
import Pagination from '../components/Pagination';
import useApiResource from '../hooks/useApiResource';
import useDebouncedValue from '../hooks/useDebouncedValue';
import { buildQuery } from '../services/apiClient';
import { ConfirmAction, PanelHeading, RecordCount, SearchField, TableExport } from './Shared';
import { adminService } from '../services/adminService';
import { useShop } from '../state/ShopContext';

const roleLabels = {
  admin: 'Quản trị viên',
  customer: 'Khách hàng',
};

function roleLabel(user) {
  if (user.disabled) return 'Đã vô hiệu hóa';
  return user.is_root_admin ? 'Quản trị viên gốc' : roleLabels[user.role] || user.role;
}

export default function UsersPanel({ ordersResource, exportUsers, exporting, canGrantAdmin }) {
  const { toast } = useShop();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const filterKey = `${debouncedSearch}|${role}`;
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  if (pageState.filterKey !== filterKey) setPageState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const setPage = (nextPage) => setPageState({ filterKey, page: nextPage });
  const [selected, setSelected] = useState(null);
  const [confirmingGrant, setConfirmingGrant] = useState(false);
  const resource = useApiResource('/admin/users' + buildQuery({ q: debouncedSearch, role, page }), {
    keepPreviousData: true,
  });
  const { data, meta, loading, refreshing, error } = resource;
  const items = (data ?? []).map((user) => ({
    ...user,
    id: String(user.id),
    displayName: user.name,
    createdAt: user.created_at ?? user.createdAt,
  }));
  const history = selected
    ? ordersResource.items.filter((order) => order.userId === selected.id)
    : [];
  const columns = [
    {
      key: 'person',
      label: 'Người dùng',
      sort: (user) => user.email,
      render: (user) => (
        <div className="dash-person">
          <span className="dash-avatar">
            {(user.displayName || user.fullName || user.email || '?').slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>
              {user.displayName || user.fullName || user.email?.split('@')[0] || 'Người dùng'}
            </strong>
            <small>{user.email}</small>
          </div>
        </div>
      ),
    },
    {
      key: 'id',
      label: 'ID',
      render: (user) => (
        <span className="dash-code" title={user.id}>
          {user.id}
        </span>
      ),
    },
    {
      key: 'role',
      label: 'Vai trò',
      render: (user) => (
        <span className={`dash-badge ${user.role === 'admin' ? 'gold' : 'neutral'}`}>
          <Icon name={user.role === 'admin' ? 'user-shield' : 'user'} />
          {roleLabel(user)}
        </span>
      ),
    },
    {
      key: 'created',
      label: 'Ngày tham gia',
      sort: (user) => toDate(user.createdAt)?.getTime() || 0,
      render: (user) => <span className="dash-muted">{formatDate(user.createdAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (user) => (
        <button
          className="dash-icon-button"
          aria-label={`Xem hồ sơ ${user.email}`}
          onClick={() => setSelected(user)}
        >
          <Icon name="eye" />
          <span>Xem hồ sơ</span>
        </button>
      ),
    },
  ];
  return (
    <section className="dash-panel">
      <PanelHeading title="Hồ sơ người dùng" subtitle="Danh sách hồ sơ từ hệ thống cửa hàng.">
        <TableExport
          count={items.length}
          disabled={loading || !!error || exporting}
          exportRows={() =>
            exportUsers(
              items,
              `Người dùng đã lọc, trang ${page}; vai trò: ${role || 'tất cả'}; tìm kiếm: ${search || 'không'}`,
            )
          }
        />
      </PanelHeading>
      <div className="dash-toolbar">
        <SearchField
          value={search}
          onChange={setSearch}
          maxLength={255}
          placeholder="Tìm tên, email hoặc ID..."
        />
        <select
          aria-label="Lọc vai trò người dùng"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        >
          <option value="">Tất cả vai trò</option>
          {Object.entries(roleLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <RecordCount count={items.length} total={meta?.total ?? items.length} />
      </div>
      {loading ? (
        <Loader />
      ) : error ? (
        <ErrorMessage error={error} />
      ) : (
        <div className={refreshing ? 'dash-refreshing' : undefined} aria-busy={refreshing || undefined}>
          <DataTable label="Người dùng" columns={columns} rows={items} />
          <Pagination admin meta={meta} onChange={setPage} disabled={refreshing} />
        </div>
      )}
      {selected && !confirmingGrant && (
        <Overlay title="Hồ sơ người dùng" className="dash-dialog" close={() => setSelected(null)}>
          <div className="dash-user-profile">
            <span className="dash-avatar large">
              {(selected.email || '?').slice(0, 1).toUpperCase()}
            </span>
            <h3>{selected.displayName || selected.fullName || selected.email}</h3>
            <p>{selected.email}</p>
          </div>
          <dl className="dash-details">
            <dt>ID</dt>
            <dd className="dash-wrap">{selected.id}</dd>
            <dt>Vai trò</dt>
            <dd>{roleLabel(selected)}</dd>
            <dt>Ngày tham gia</dt>
            <dd>{formatDate(selected.createdAt)}</dd>
          </dl>
          {canGrantAdmin && selected.role !== 'admin' && !selected.disabled && (
            <button
              type="button"
              className="dash-button secondary"
              onClick={() => setConfirmingGrant(true)}
            >
              <Icon name="user-shield" /> Cấp quyền Admin
            </button>
          )}
          <h4 className="dash-section-title">Đơn hàng của người dùng</h4>
          {ordersResource.loading ? (
            <Loader />
          ) : ordersResource.error ? (
            <ErrorMessage error={ordersResource.error} />
          ) : (
            <>
              <div className="dash-user-stats">
                <span>
                  <b>{history.length}</b> đơn hàng
                </span>
                <span>
                  <b>
                    {currency(
                      history
                        .filter((order) => order.status === 'completed')
                        .reduce((sum, order) => sum + Number(order.totalAmount || 0), 0),
                    )}
                  </b>{' '}
                  đã hoàn tất
                </span>
              </div>
              {!history.length ? (
                <p className="dash-muted">Chưa có đơn hàng.</p>
              ) : (
                <div className="dash-user-orders">
                  {history.map((order) => (
                    <div key={order.id}>
                      <span>#{order.id.slice(0, 8).toUpperCase()}</span>
                      <Status value={order.status} />
                      <strong>{currency(order.totalAmount)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Overlay>
      )}
      {selected && confirmingGrant && (
        <ConfirmAction
          title="Cấp quyền Admin"
          question={`Cấp quyền Admin cho ${selected.email}?`}
          note="Tài khoản này sẽ có toàn quyền quản trị cửa hàng và cần đăng nhập lại."
          icon="user-shield"
          confirmLabel="Xác nhận cấp quyền"
          pendingLabel="Đang cấp quyền…"
          close={() => setConfirmingGrant(false)}
          action={async () => {
            try {
              const account = await adminService.grantAdmin(selected.id);
              setSelected({ ...selected, role: account.role });
              resource.reload();
              toast('Đã cấp quyền quản trị viên.', 'success');
            } catch (error) {
              toast(error.message || 'Không thể cấp quyền quản trị viên.', 'error');
              return false;
            }
          }}
        />
      )}
    </section>
  );
}
