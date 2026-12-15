import { useEffect, useState } from 'react';
import { Icon, Loader, Overlay } from '../../components/common/UI';
import { ConfirmDelete, PanelHeading } from '../components/AdminSharedUI';
import { useShop } from '../../state/ShopContext';
import { adminService } from '../../services/adminService';

export default function CatalogMetaPanel() {
  const { toast } = useShop();
  const [tab, setTab] = useState('categories');
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [reloadTick, setReloadTick] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    Promise.all([
      adminService.getCatalogCategories({ signal: controller.signal }),
      adminService.getCatalogBrands({ signal: controller.signal }),
    ])
      .then(([cats, brs]) => {
        if (controller.signal.aborted) return;
        setCategories(cats);
        setBrands(brs);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setError(err.message || 'Không thể tải danh mục & thương hiệu.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadTick]);

  const load = () => setReloadTick((value) => value + 1);

  const items = tab === 'categories' ? categories : brands;

  return (
    <div className="dash-panel">
      <PanelHeading
        title="Danh mục & Thương hiệu (MySQL)"
        subtitle="Quản lý danh mục sản phẩm và thương hiệu máy ảnh trực tiếp trên cơ sở dữ liệu Laravel."
      >
        <div className="pba-subnav">
          <button
            type="button"
            className={`pba-subtab ${tab === 'categories' ? 'active' : ''}`}
            onClick={() => setTab('categories')}
          >
            Danh mục ({categories.length})
          </button>
          <button
            type="button"
            className={`pba-subtab ${tab === 'brands' ? 'active' : ''}`}
            onClick={() => setTab('brands')}
          >
            Thương hiệu ({brands.length})
          </button>
        </div>
        <button
          type="button"
          className="dash-button primary"
          onClick={() =>
            setDialog({ kind: tab, item: { name: '', description: '', is_active: true } })
          }
        >
          <Icon name="plus" /> Thêm {tab === 'categories' ? 'danh mục' : 'thương hiệu'}
        </button>
      </PanelHeading>

      {loading && !hasLoaded ? (
        <Loader text="Đang tải danh mục & thương hiệu..." />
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
                  <th>Tên</th>
                  <th>Slug</th>
                  <th>Sản phẩm</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.name}</strong>
                      {item.description && <small className="pba-subline">{item.description}</small>}
                    </td>
                    <td>
                      <code>{item.slug}</code>
                    </td>
                    <td>{item.products_count ?? 0}</td>
                    <td>
                      <span className={`pba-status-pill ${item.is_active ? 'active' : 'inactive'}`}>
                        {item.is_active ? 'Hoạt động' : 'Tạm ẩn'}
                      </span>
                    </td>
                    <td>
                      <div className="pba-row-actions">
                        <button
                          type="button"
                          className="dash-button secondary"
                          onClick={() => setDialog({ kind: tab, item })}
                        >
                          <Icon name="pen-to-square" /> Sửa
                        </button>
                        <button
                          type="button"
                          className="dash-button danger"
                          onClick={() => setDeleteTarget({ kind: tab, item })}
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {dialog && (
        <CatalogEntityDialog
          kind={dialog.kind}
          initial={dialog.item}
          close={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            load();
            toast('Đã lưu dữ liệu thành công.', 'success');
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDelete
          title={deleteTarget.kind === 'categories' ? 'Xóa danh mục' : 'Xóa thương hiệu'}
          name={deleteTarget.item.name}
          note="Chỉ xóa được khi không còn sản phẩm đang tham chiếu."
          remove={async () => {
            if (deleteTarget.kind === 'categories') {
              await adminService.deleteCatalogCategory(deleteTarget.item.id);
            } else {
              await adminService.deleteCatalogBrand(deleteTarget.item.id);
            }
            load();
          }}
          close={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

function CatalogEntityDialog({ kind, initial, close, onSaved }) {
  const { toast } = useShop();
  const [name, setName] = useState(initial.name || '');
  const [description, setDescription] = useState(initial.description || '');
  const [collectionType, setCollectionType] = useState(initial.collection_type || 'products');
  const [isActive, setIsActive] = useState(initial.is_active ?? true);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const payload =
        kind === 'categories'
          ? {
              name: name.trim(),
              description: description.trim(),
              is_active: isActive,
              collection_type: collectionType,
            }
          : { name: name.trim(), is_active: isActive };
      if (kind === 'categories') {
        if (initial.id) await adminService.updateCatalogCategory(initial.id, payload);
        else await adminService.createCatalogCategory(payload);
      } else {
        if (initial.id) await adminService.updateCatalogBrand(initial.id, payload);
        else await adminService.createCatalogBrand(payload);
      }
      onSaved();
    } catch (err) {
      toast(err.message || 'Không thể lưu dữ liệu.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay
      title={`${initial.id ? 'Chỉnh sửa' : 'Thêm'} ${kind === 'categories' ? 'danh mục' : 'thương hiệu'}`}
      className="dash-dialog"
      close={() => !busy && close()}
    >
      <form className="pba-dialog-form" onSubmit={submit}>
        <label className="pbe-field">
          <span>Tên *</span>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {kind === 'categories' && (
          <label className="pbe-field">
            <span>Mô tả</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
        )}
        <label className="pbe-checkbox">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          <span>Kích hoạt hiển thị</span>
        </label>
        {kind === 'categories' && (
          <label className="dash-field">
            Nhóm trên cửa hàng
            <select
              value={collectionType}
              onChange={(event) => setCollectionType(event.target.value)}
            >
              <option value="products">Máy ảnh</option>
              <option value="accessories">Phụ kiện</option>
            </select>
          </label>
        )}
        <div className="dash-form-footer">
          <button type="button" className="dash-button secondary" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button type="submit" className="dash-button primary" disabled={busy}>
            {busy ? 'Đang lưu...' : 'Lưu'}
          </button>
        </div>
      </form>
    </Overlay>
  );
}
