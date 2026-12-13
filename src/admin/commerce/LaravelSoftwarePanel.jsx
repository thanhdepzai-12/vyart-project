import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Field, Icon, Loader, ErrorMessage, Overlay } from '../../components/UI';
import FileUpload from '../../components/FileUpload';
import Pagination from '../../components/Pagination';
import useApiResource from '../../hooks/useApiResource';
import { apiRequest } from '../../services/apiClient';
import { softwareKinds } from '../../pages/Software';
import { useShop } from '../../state/ShopContext';
import { currency, formatDate } from '../../utils/shop';
import { ConfirmAction } from '../Shared';
import {
  dashButton,
  dashPrimary,
  optionalNumber,
  Records,
  useAdminAction,
} from './shared';

const PRIMARY_DESKTOP_SLUG = 'myfcam-photobooth-desktop';
const installerExtensions = ['.zip', '.msi', '.exe', '.dmg', '.deb'];
const installerLimitMb = 200;

function findPrimarySoftware(softwareList) {
  return (
    softwareList.find((entry) => entry.slug === PRIMARY_DESKTOP_SLUG) ?? softwareList[0] ?? null
  );
}

function parseFeatureLines(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-*✓✔]+/, '').trim())
    .filter(Boolean);
}


export default function LaravelSoftwarePanel() {
  const [params, setParams] = useSearchParams();
  const tabs = [
    ['products', 'Gói kích hoạt'],
    ['downloads', 'Bộ cài phần mềm'],
    ['purchases', 'Giao dịch mua gói'],
    ['licenses', 'Mã kích hoạt đã cấp'],
  ];
  const requested = params.get('tab');
  const selected = tabs.find(([key]) => key === requested)?.[0] ?? tabs[0]?.[0];
  return (
    <section className="dash-panel mfc-admin-section">
      <div className="mfc-commerce-actions mfc-admin-tabs" aria-label="Quản lý phần mềm">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            className={selected === key ? dashPrimary : dashButton}
            type="button"
            aria-pressed={selected === key}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set('tab', key);
              setParams(next, { replace: true });
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {selected === 'downloads' ? (
        <SoftwareDownloadsAdmin />
      ) : (
        selected && <SoftwareRecords key={selected} selected={selected} />
      )}
    </section>
  );
}

function SoftwareDownloadsAdmin() {
  const resource = useApiResource(`/admin/software?slug=${PRIMARY_DESKTOP_SLUG}`, { keepPreviousData: true });
  const software = resource.data?.find((entry) => entry.slug === PRIMARY_DESKTOP_SLUG);

  if (resource.loading && !software) return <Loader />;
  if (resource.error) return <ErrorMessage error={resource.error} />;
  if (!software) return <p className="dash-muted">Hãy tạo gói bán trước khi tải bộ cài lên.</p>;

  return (
    <div className="dash-form mfc-sw-editor">
      <SoftwareReleaseEditor key={software.id} software={software} reload={resource.reload} />
    </div>
  );
}

function SoftwareRecords({ selected }) {
  const { toast } = useShop();
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [sentKeyInfo, setSentKeyInfo] = useState(null);
  const endpoint = {
    products: '/admin/software',
    purchases: '/admin/software/purchases',
    licenses: '/admin/licenses',
  }[selected];
  const resource = useApiResource(endpoint + '?page=' + page, { keepPreviousData: true });
  const { busy, run } = useAdminAction(resource.reload);

  const softwareList = selected === 'products' ? resource.data || [] : [];
  const primarySoftware = findPrimarySoftware(softwareList);
  const packageRows = softwareList
    .flatMap((software) =>
      (software.plans || []).map((plan) => ({
        key: `sw-${software.id}-plan-${plan.id}`,
        software,
        plan,
        isPrimary: !primarySoftware || software.id === primarySoftware.id,
      })),
    )
    .sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return (a.plan.price ?? 0) - (b.plan.price ?? 0) || (a.plan.id ?? 0) - (b.plan.id ?? 0);
    });

  async function copyKey(key) {
    try {
      await navigator.clipboard.writeText(key);
      toast('Đã sao chép mã kích hoạt vào clipboard.', 'success');
    } catch {
      toast('Hãy bôi đen và sao chép mã thủ công.', 'warning');
    }
  }

  return (
    <>
      {selected === 'products' && (
        <div className="mfc-software-toolbar">
          <button
            type="button"
            className="dash-button mfc-add-software-btn"
            onClick={() => setEditor({ mode: 'create', software: primarySoftware, plan: null })}
          >
            <Icon name="plus" />
            Tạo gói kích hoạt
          </button>
          <p className="mfc-sw-toolbar-note">
            Quản lý các <strong>gói kích hoạt</strong> hiển thị trên trang Phần mềm.
            File bộ cài phần mềm được quản lý riêng tại tab <strong>Bộ cài phần mềm</strong>.
          </p>
        </div>
      )}

      {selected === 'licenses' && sentKeyInfo && (
        <div className="mfc-sw-key-banner" role="status">
          <p>
            Đã cấp mã kích hoạt mới cho <strong>{sentKeyInfo.product}</strong> ({sentKeyInfo.plan})
            {sentKeyInfo.email ? ` và gửi tới email ${sentKeyInfo.email}` : ''}:
          </p>
          <code className="mfc-license-key">{sentKeyInfo.key}</code>
          <div className="mfc-commerce-actions">
            <button
              type="button"
              className={dashPrimary}
              onClick={() => void copyKey(sentKeyInfo.key)}
            >
              Sao chép mã vào app
            </button>
            <button
              type="button"
              className={dashButton}
              onClick={() => setSentKeyInfo(null)}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {selected === 'products' ? (
        resource.loading ? (
          <Loader />
        ) : resource.error ? (
          <ErrorMessage error={resource.error} />
        ) : !packageRows.length ? (
          <p className="dash-muted">
            Chưa có gói kích hoạt nào. Bấm &ldquo;Tạo gói kích hoạt&rdquo; để thêm gói hiển thị
            trên trang /software.
          </p>
        ) : (
          packageRows.map(({ key, software, plan, isPrimary }) => {
            const liveOnStorefront = Boolean(plan.is_active && software.is_active && isPrimary);
            const benefits = Array.isArray(plan.features) ? plan.features : [];
            return (
              <article className="mfc-admin-record mfc-sw-plan-row" key={key}>
                <div className="mfc-sw-plan-row-info">
                  <div className="mfc-sw-plan-row-title">
                    <strong>{plan.name}</strong>
                    <span
                      className={`mfc-sw-status-tag ${liveOnStorefront ? 'is-live' : 'is-draft'}`}
                    >
                      {liveOnStorefront
                        ? 'Đang bán'
                        : !isPrimary
                          ? `Chưa gắn /software (${software.name})`
                          : 'Đang ẩn'}
                    </span>
                    <span
                      className={
                        plan.allow_photo_storage !== false
                          ? 'mfc-sw-badge'
                          : 'mfc-sw-status-tag is-draft'
                      }
                    >
                      {plan.allow_photo_storage !== false ? 'Cho chụp & lưu ảnh' : 'Không lưu ảnh'}
                    </span>
                  </div>
                  <p>
                    {softwareKinds[plan.kind] || plan.kind} ·{' '}
                    {plan.price ? currency(plan.price) : 'Miễn phí'} ·{' '}
                    {plan.duration_days ? `${plan.duration_days} ngày` : 'Trọn đời'}
                  </p>
                  {plan.description && <p className="mfc-sw-plan-row-desc">{plan.description}</p>}
                  {benefits.length > 0 && (
                    <ul className="mfc-sw-plan-benefits-preview" aria-label="Quyền lợi gói">
                      {benefits.map((item, idx) => (
                        <li key={`${plan.id}-f-${idx}`}>
                          <Icon name="check" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="mfc-commerce-actions">
                  <button
                    type="button"
                    className={dashButton}
                    onClick={() => setEditor({ mode: 'edit', software, plan })}
                  >
                    Sửa gói
                  </button>
                  <button
                    type="button"
                    className="dash-button danger"
                    disabled={busy}
                    onClick={() =>
                      setConfirmDialog({
                        title: 'Xóa gói kích hoạt',
                        question: `Xóa gói "${plan.name}"?`,
                        note: 'Chỉ xóa được gói chưa có giao dịch hoặc bản quyền. Thao tác này không thể hoàn tác.',
                        icon: 'trash-can',
                        confirmLabel: 'Xác nhận xóa',
                        pendingLabel: 'Đang xóa…',
                        danger: true,
                        action: async () =>
                          Boolean(await run(`/admin/software/plans/${plan.id}`, 'DELETE')),
                      })
                    }
                  >
                    Xóa
                  </button>
                </div>
              </article>
            );
          })
        )
      ) : (
        <Records resource={resource} empty="Chưa có dữ liệu.">
          {(row) => (
            <article className="mfc-admin-record" key={row.id}>
              {selected === 'purchases' && (
                <>
                  <div>
                    <strong>
                      {row.code} · {row.product} ({row.plan})
                    </strong>
                    <p>
                      {row.user_email ? `${row.user_name || ''} (${row.user_email}) · ` : ''}
                      {currency(row.amount)} ·{' '}
                      {row.status === 'paid' ? 'Đã thanh toán' : row.sepay ? 'Chờ xác nhận từ SePay' : 'Chờ đối soát đơn cũ'}
                    </p>
                  </div>
                  {row.status === 'unpaid' && !row.sepay && (
                    <button
                      className={dashPrimary}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmDialog({
                          title: 'Xác nhận thanh toán',
                          question: `Xác nhận thanh toán giao dịch ${row.code}?`,
                          note: 'Hệ thống sẽ đánh dấu đã nhận chuyển khoản và kích hoạt bản quyền cho khách hàng.',
                          icon: 'circle-check',
                          confirmLabel: 'Xác nhận thanh toán',
                          pendingLabel: 'Đang xác nhận…',
                          action: async () =>
                            Boolean(await run(endpoint + '/' + row.id + '/verify', 'POST')),
                        })
                      }
                    >
                      Xác nhận thanh toán
                    </button>
                  )}
                </>
              )}
              {selected === 'licenses' && (
                <>
                  <div>
                    <div className="mfc-sw-plan-row-title">
                      <strong>
                        {row.product} · {row.plan}
                      </strong>
                      <span className={`mfc-sw-status-tag ${row.active ? 'is-live' : 'is-draft'}`}>
                        {row.active ? 'Đang hoạt động' : 'Hết hiệu lực'}
                      </span>
                      <span className="mfc-sw-badge">
                        {row.key_issued ? 'Đã cấp mã' : 'Chưa lấy mã'}
                      </span>
                    </div>
                    <p>
                      {row.user_email ? `${row.user_name || ''} (${row.user_email}) · ` : ''}
                      {row.expires_at ? 'Hạn ' + formatDate(row.expires_at) : 'Trọn đời'}
                    </p>
                  </div>
                  <div className="mfc-commerce-actions">
                    {row.active && (
                      <button
                        className={dashPrimary}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setConfirmDialog({
                            title: row.key_issued ? 'Cấp lại mã kích hoạt' : 'Cấp mã kích hoạt',
                            question: row.key_issued
                              ? `Cấp lại mã kích hoạt mới cho ${row.user_email || row.plan}?`
                              : `Cấp mã kích hoạt cho ${row.user_email || row.plan}?`,
                            note: row.key_issued
                              ? 'Mã mới sẽ được gửi lại qua email cho khách hàng và mã cũ sẽ hết hiệu lực ngay lập tức.'
                              : 'Hệ thống sẽ tạo mã kích hoạt mới và gửi email cho khách hàng.',
                            icon: 'key',
                            confirmLabel: row.key_issued ? 'Cấp lại mã' : 'Cấp mã',
                            pendingLabel: 'Đang cấp mã…',
                            danger: Boolean(row.key_issued),
                            action: async () => {
                              const result = await run(endpoint + '/' + row.id + '/send-key', 'POST');
                              if (result?.data?.key) setSentKeyInfo(result.data);
                              return Boolean(result);
                            },
                          })
                        }
                      >
                        {row.key_issued ? 'Cấp lại mã' : 'Cấp mã'}
                      </button>
                    )}
                    {!row.revoked_at && (
                      <button
                        className="dash-button danger"
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setConfirmDialog({
                            title: 'Thu hồi bản quyền',
                            question: `Thu hồi bản quyền "${row.plan}"?`,
                            note: 'Khách hàng sẽ không thể tiếp tục sử dụng mã kích hoạt hoặc tải phần mềm từ bản quyền này.',
                            icon: 'ban',
                            confirmLabel: 'Xác nhận thu hồi',
                            pendingLabel: 'Đang thu hồi…',
                            danger: true,
                            action: async () =>
                              Boolean(await run(endpoint + '/' + row.id + '/revoke', 'POST')),
                          })
                        }
                      >
                        Thu hồi bản quyền
                      </button>
                    )}
                  </div>
                </>
              )}
            </article>
          )}
        </Records>
      )}
      <Pagination admin meta={resource.meta} onChange={setPage} />
      {confirmDialog && (
        <ConfirmAction {...confirmDialog} close={() => setConfirmDialog(null)} />
      )}
      {editor && (
        <Overlay
          title={
            editor.mode === 'create'
              ? 'Tạo gói kích hoạt mới'
              : `Chỉnh sửa gói kích hoạt · ${editor.plan.name}`
          }
          className="dash-dialog mfc-software-dialog mfc-plan-dialog"
          close={() => setEditor(null)}
        >
          <PlanEditorModal
            key={editor.mode === 'edit' ? `plan-${editor.plan.id}` : 'plan-create'}
            mode={editor.mode}
            plan={editor.plan}
            software={editor.software}
            primarySoftware={primarySoftware}
            reload={resource.reload}
            close={() => setEditor(null)}
          />
        </Overlay>
      )}
    </>
  );
}

function PlanEditorModal({ mode, plan, software, primarySoftware, reload, close }) {
  const { toast } = useShop();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(plan?.name ?? '');
  const [kind, setKind] = useState(plan?.kind ?? 'monthly');
  const [price, setPrice] = useState(plan ? String(plan.price ?? 0) : '10000');
  const [durationDays, setDurationDays] = useState(
    plan ? (plan.duration_days != null ? String(plan.duration_days) : '') : '30',
  );
  const [description, setDescription] = useState(plan?.description ?? '');
  const [featuresText, setFeaturesText] = useState(
    Array.isArray(plan?.features) ? plan.features.join('\n') : '',
  );
  const [isActive, setIsActive] = useState(plan?.is_active ?? true);
  const [allowPhotoStorage, setAllowPhotoStorage] = useState(
    plan ? plan.allow_photo_storage !== false : true,
  );
  const isLegacyProduct = Boolean(
    mode === 'edit' && primarySoftware && software && software.id !== primarySoftware.id,
  );
  const [moveToPrimary, setMoveToPrimary] = useState(isLegacyProduct);

  const isFreeKind = kind === 'free' || kind === 'trial';
  const canEditDuration = kind !== 'lifetime';
  const parsedFeatures = parseFeatureLines(featuresText);
  const numericPrice = isFreeKind ? 0 : Number(price || 0);

  function handleKindChange(nextKind) {
    setKind(nextKind);
    if (nextKind === 'free' || nextKind === 'trial') {
      setPrice('0');
      setDurationDays('');
    } else if (nextKind === 'monthly') {
      setPrice((current) => (Number(current) > 0 ? current : '10000'));
      setDurationDays('30');
    } else if (nextKind === 'yearly') {
      setPrice((current) => (Number(current) > 0 ? current : '100000'));
      setDurationDays('365');
    } else if (nextKind === 'lifetime') {
      setPrice((current) => (Number(current) > 0 ? current : '500000'));
      setDurationDays('');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const parsedDuration = canEditDuration ? optionalNumber(durationDays) : null;
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        kind,
        price: isFreeKind ? 0 : Number(price),
        duration_days: parsedDuration && parsedDuration > 0 ? parsedDuration : null,
        features: parsedFeatures,
        is_active: Boolean(isActive),
        allow_photo_storage: Boolean(allowPhotoStorage),
      };

      if (mode === 'create') {
        await apiRequest('/admin/software/plans', {
          method: 'POST',
          body: payload,
        });
      } else {
        if (isLegacyProduct && moveToPrimary && primarySoftware?.id) {
          payload.target_product_id = primarySoftware.id;
        }
        await apiRequest(`/admin/software/plans/${plan.id}`, {
          method: 'PATCH',
          body: payload,
        });
      }

      reload();
      toast(
        mode === 'create'
          ? 'Đã tạo gói kích hoạt mới và hiển thị trên trang Phần mềm.'
          : 'Đã cập nhật gói kích hoạt.',
        'success',
      );
      close();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="dash-form mfc-sw-editor" onSubmit={(event) => void handleSubmit(event)}>
      <section className="mfc-sw-card">
        <div className="mfc-sw-card-head">
          <div>
            <h3>Thông tin gói kích hoạt</h3>
            <p>
              Khách nhận mã kích hoạt trong Hồ sơ sau khi SePay xác nhận thanh toán.
              Bạn có thể quản lý bộ cài ở mục Bộ cài phần mềm.
            </p>
          </div>
          <span className="mfc-sw-badge">
            {numericPrice > 0 ? currency(numericPrice) : 'Miễn phí'}
          </span>
        </div>

        <div className="dash-form-grid">
          <Field
            label="Tên gói"
            name="name"
            placeholder="VD: Gói dùng thử, Gói 1 tháng, Gói 1 năm..."
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
          <Field
            label="Loại gói"
            name="kind"
            as="select"
            value={kind}
            onChange={(event) => handleKindChange(event.target.value)}
          >
            {Object.entries(softwareKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Field>
          <Field
            label="Giá tiền (VND)"
            name="price"
            type="number"
            min={isFreeKind ? 0 : 1000}
            value={isFreeKind ? '0' : price}
            disabled={isFreeKind}
            onChange={(event) => setPrice(event.target.value)}
            required
          />
          <Field
            label="Thời hạn (ngày)"
            name="duration_days"
            type="number"
            min="0"
            max="3660"
            placeholder={
              canEditDuration ? '0 hoặc để trống = Vĩnh viễn' : 'Không giới hạn (Trọn đời)'
            }
            value={canEditDuration ? durationDays : ''}
            disabled={!canEditDuration}
            onChange={(event) => setDurationDays(event.target.value)}
          />
        </div>

        <Field
          label="Mô tả ngắn (hiển thị dưới giá tiền)"
          name="description"
          placeholder="VD: Phù hợp studio sự kiện cần chạy ổn định nhiều máy."
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        <div className="mfc-sw-features-field">
          <div className="mfc-sw-features-head">
            <span>Quyền lợi của gói (mỗi dòng 1 quyền lợi)</span>
            <span className="mfc-sw-badge">{parsedFeatures.length} quyền lợi</span>
          </div>
          <Field
            label="Danh sách quyền lợi"
            name="features"
            as="textarea"
            rows={5}
            placeholder={
              'Tự động cấp mã kích hoạt trong Hồ sơ sau khi thanh toán QR\nLưu lịch sử giao dịch và quản lý mã tập trung'
            }
            value={featuresText}
            onChange={(event) => setFeaturesText(event.target.value)}
          />
          <p className="mfc-sw-field-hint">
            Mỗi dòng tương ứng một mục quyền lợi hiển thị trên trang <code>/software</code>. Để
            trống nếu muốn dùng danh sách quyền lợi mặc định.
          </p>
        </div>

        <div className="mfc-sw-check-group">
          <label className="mfc-sw-check">
            <input
              type="checkbox"
              name="allow_photo_storage"
              checked={allowPhotoStorage}
              onChange={(event) => setAllowPhotoStorage(event.target.checked)}
            />
            <span>Cho phép chụp và lưu ảnh lên Kho ảnh (áp dụng đúng theo thời hạn gói)</span>
          </label>
          <label className="mfc-sw-check">
            <input
              type="checkbox"
              name="is_active"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            <span>Mở bán và hiển thị trên trang /software</span>
          </label>
          {isLegacyProduct && (
            <label className="mfc-sw-check">
              <input
                type="checkbox"
                name="move_to_primary"
                checked={moveToPrimary}
                onChange={(event) => setMoveToPrimary(event.target.checked)}
              />
              <span>Chuyển gói này sang trang chính /software (VYART Photo Booth Desktop)</span>
            </label>
          )}
        </div>
        <p className="mfc-sw-field-hint">
          Nhập <code>0</code> hoặc để trống ở Thời hạn để dùng vĩnh viễn cho cả mã kích hoạt và
          quyền lưu/tải ảnh. Gói 30 ngày / 365 ngày áp dụng chung thời hạn cho cả mã kích hoạt và
          Kho ảnh.
        </p>

        <div className="mfc-sw-card-footer">
          <button type="button" className={dashButton} onClick={close} disabled={busy}>
            Hủy
          </button>
          <button type="submit" className={dashPrimary} disabled={busy}>
            {mode === 'create' ? 'Tạo gói kích hoạt' : 'Lưu thay đổi'}
          </button>
        </div>
      </section>
    </form>
  );
}

function SoftwareReleaseEditor({ software, reload }) {
  const path = '/admin/software/' + software.id;
  const { busy, run } = useAdminAction(reload);
  const releases = software.releases || [];
  const [installer, setInstaller] = useState(null);

  return (
    <section className="mfc-sw-card">
      <div className="mfc-sw-card-head">
        <div>
          <h3>Bản phát hành</h3>
          <p>Bộ cài dùng chung cho các gói của {software.name}.</p>
        </div>
        <span className="mfc-sw-badge">{releases.length} phiên bản</span>
      </div>

      {releases.length > 0 && (
        <div className="mfc-sw-release-list">
          {releases.map((entry) => (
            <div key={entry.id} className="mfc-sw-release-item">
              <div className="mfc-sw-release-meta">
                <strong>v{entry.version}</strong>
                <span className="mfc-sw-platform-tag">{entry.platform}</span>
                <span
                  className={`mfc-sw-status-tag ${entry.is_published ? 'is-live' : 'is-draft'}`}
                >
                  {entry.is_published ? 'Đã phát hành' : 'Bản nháp'}
                </span>
              </div>
              <button
                type="button"
                className={dashButton}
                disabled={busy}
                onClick={() =>
                  void run(
                    '/admin/software/releases/' + entry.id + '/status',
                    'PATCH',
                    { is_published: !entry.is_published },
                  )
                }
              >
                {entry.is_published ? 'Ẩn bản phát hành' : 'Phát hành'}
              </button>
            </div>
          ))}
        </div>
      )}

      <form
        className="mfc-sw-subform"
        onReset={() => setInstaller(null)}
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          for (const key of ['is_public_free', 'is_published'])
            data.set(key, data.has(key) ? '1' : '0');
          const result = await run(path + '/releases', 'POST', data);
          if (result) form.reset();
        }}
      >
        <div className="dash-form-grid">
          <Field label="Phiên bản" name="version" placeholder="VD: 1.0.0" required />
          <Field label="Hệ điều hành" name="platform" as="select">
            <option value="windows">Windows</option>
            <option value="macos">macOS</option>
            <option value="linux">Linux</option>
          </Field>
        </div>
        <Field
          label="Ghi chú phát hành"
          name="notes"
          as="textarea"
          placeholder="Các tính năng mới, sửa lỗi hoặc hướng dẫn cài đặt..."
        />
        <FileUpload label="Tệp cài đặt" name="installer" accept={installerExtensions.join(',')}
          formats="ZIP, MSI, EXE, DMG hoặc DEB" limitMb={installerLimitMb} disabled={busy}
          required onSelect={setInstaller} />
        <div className="mfc-sw-check-group">
          <label className="mfc-sw-check">
            <input type="checkbox" name="is_public_free" />
            <span>Cho tài khoản đã đăng nhập tải miễn phí</span>
          </label>
          <label className="mfc-sw-check">
            <input type="checkbox" name="is_published" />
            <span>Phát hành ngay</span>
          </label>
        </div>
        <div className="mfc-sw-card-footer mfc-sw-card-footer-end">
          <button className={dashPrimary} disabled={busy || !installer?.name}>
            Tải tệp lên
          </button>
        </div>
      </form>
    </section>
  );
}
