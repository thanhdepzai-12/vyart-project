import { useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Field, Icon, Loader, ErrorMessage, Overlay } from '../../components/UI';
import Pagination from '../../components/Pagination';
import useApiResource from '../../hooks/useApiResource';
import { apiRequest } from '../../services/apiClient';
import { softwareKinds } from '../../pages/Software';
import { useShop } from '../../state/ShopContext';
import { currency, formatDate } from '../../utils/shop';
import {
  dashButton,
  dashPrimary,
  optionalNumber,
  Records,
  useAccess,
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

function InstallerField({ disabled, selection, onSelection }) {
  const id = useId();
  const fileInput = useRef(null);
  const [dragging, setDragging] = useState(false);

  function select(input, files) {
    const file = files[0];
    if (!file) {
      onSelection(null);
      return;
    }
    let error;
    if (files.length > 1) error = 'Chỉ chọn một tệp cài đặt cho mỗi bản phát hành.';
    else if (!installerExtensions.some((extension) => file.name.toLowerCase().endsWith(extension)))
      error = 'Chọn tệp ZIP, MSI, EXE, DMG hoặc DEB.';
    else if (file.size > installerLimitMb * 1024 * 1024)
      error = `Tệp cài đặt vượt quá ${installerLimitMb} MB.`;

    if (error) input.value = '';
    else if (input.files !== files) input.files = files;
    onSelection(error ? { error } : { name: file.name });
  }

  return (
    <div className="input-group">
      <label htmlFor={id}>Tệp cài đặt</label>
      <div
        className={`dash-upload mfc-installer-dropzone${dragging ? ' is-dragging' : ''}${selection?.error ? ' has-error' : ''}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
          setDragging(!disabled);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled && event.dataTransfer.files.length)
            select(fileInput.current, event.dataTransfer.files);
        }}
      >
        <span className="mfc-installer-icon">
          <Icon name="cloud-arrow-up" />
        </span>
        <strong aria-live="polite">{selection?.name || 'Kéo thả tệp vào đây hoặc bấm để chọn'}</strong>
        <small id={`${id}-hint`}>
          {selection?.name && 'Bấm để chọn tệp khác · '}Tối đa {installerLimitMb} MB
        </small>
        <input
          ref={fileInput}
          id={id}
          name="installer"
          type="file"
          title=""
          accept={installerExtensions.join(',')}
          required
          disabled={disabled}
          aria-invalid={selection?.error ? true : undefined}
          aria-describedby={selection?.error ? `${id}-hint ${id}-error` : `${id}-hint`}
          onChange={(event) => select(event.currentTarget, event.currentTarget.files)}
        />
      </div>
      {selection?.error && (
        <p className="dash-error-note mfc-installer-error" role="alert" id={`${id}-error`}>
          {selection.error}
        </p>
      )}
    </div>
  );
}

export default function LaravelSoftwarePanel() {
  const can = useAccess();
  const [params, setParams] = useSearchParams();
  const tabs = [
    ['products', 'Gói bán phần mềm', 'software.manage'],
    ['downloads', 'Bộ cài ứng dụng', 'software.manage'],
    ['purchases', 'Giao dịch phần mềm', 'payments.verify'],
    ['licenses', 'Bản quyền & Mã vào app', 'software.manage'],
  ].filter(([, , permission]) => can(permission));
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
  const [page, setPage] = useState(1);
  const [softwareId, setSoftwareId] = useState('');
  const resource = useApiResource(`/admin/software?page=${page}`, { keepPreviousData: true });
  const softwareList = resource.data ?? [];
  const primary = findPrimarySoftware(softwareList);
  const software = softwareList.find((entry) => String(entry.id) === softwareId) ?? primary;

  if (resource.loading && !software) return <Loader />;
  if (resource.error) return <ErrorMessage error={resource.error} />;
  if (!software) return <p className="dash-muted">Hãy tạo gói bán trước khi tải bộ cài lên.</p>;

  return (
    <div className="dash-form mfc-sw-editor">
      {softwareList.length > 1 && (
        <Field
          label="Phần mềm"
          as="select"
          value={software.id}
          onChange={(event) => setSoftwareId(event.target.value)}
        >
          {softwareList.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </Field>
      )}
      <SoftwareReleaseEditor key={software.id} software={software} reload={resource.reload} />
      <Pagination admin meta={resource.meta} onChange={setPage} />
    </div>
  );
}

function SoftwareRecords({ selected }) {
  const { toast } = useShop();
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState(null);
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
            Tạo gói bán
          </button>
          <p className="mfc-sw-toolbar-note">
            Các gói đang bật mở bán sẽ tự động hiển thị trên trang <code>/software</code>.
          </p>
        </div>
      )}

      {selected === 'licenses' && sentKeyInfo && (
        <div className="mfc-sw-key-banner" role="status">
          <p>
            Đã cấp mã vào app cho <strong>{sentKeyInfo.product}</strong> ({sentKeyInfo.plan})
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
            Chưa có gói bán nào. Bấm &ldquo;Tạo gói bán&rdquo; để thêm gói hiển thị trên trang /software.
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
                  </div>
                  <p>
                    {softwareKinds[plan.kind] || plan.kind} ·{' '}
                    {plan.price ? currency(plan.price) : 'Miễn phí'} ·{' '}
                    {plan.duration_days ? `${plan.duration_days} ngày` : 'Trọn đời'} ·{' '}
                    {plan.device_limit} thiết bị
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
                    onClick={() => {
                      if (
                        window.confirm(
                          `Xóa gói bán "${plan.name}"? (Chỉ xóa được gói chưa có giao dịch hoặc bản quyền.)`,
                        )
                      ) {
                        void run(`/admin/software/plans/${plan.id}`, 'DELETE');
                      }
                    }}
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
                      onClick={() => {
                        if (window.confirm('Xác nhận đã nhận chuyển khoản và kích hoạt bản quyền?'))
                          void run(endpoint + '/' + row.id + '/verify', 'POST');
                      }}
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
                      Tối đa {row.device_limit} thiết bị
                      {row.expires_at ? ' · Hạn ' + formatDate(row.expires_at) : ' · Trọn đời'}
                    </p>
                  </div>
                  <div className="mfc-commerce-actions">
                    {row.active && (
                      <button
                        className={dashPrimary}
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          const confirmMsg = row.key_issued
                            ? 'Cấp mã mới và gửi lại email vào app? Mã cũ sẽ hết hiệu lực.'
                            : 'Cấp mã kích hoạt vào app và gửi email cho khách hàng?';
                          if (!window.confirm(confirmMsg)) return;
                          const result = await run(endpoint + '/' + row.id + '/send-key', 'POST');
                          if (result?.data?.key) setSentKeyInfo(result.data);
                        }}
                      >
                        Gửi mã vào app
                      </button>
                    )}
                    {!row.revoked_at && (
                      <button
                        className="dash-button danger"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Thu hồi quyền sử dụng và tải phần mềm?'))
                            void run(endpoint + '/' + row.id + '/revoke', 'POST');
                        }}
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
      {editor && (
        <Overlay
          title={editor.mode === 'create' ? 'Tạo gói bán mới' : `Chỉnh sửa gói · ${editor.plan.name}`}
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
  const [price, setPrice] = useState(plan ? String(plan.price ?? 0) : '199000');
  const [durationDays, setDurationDays] = useState(
    plan ? (plan.duration_days != null ? String(plan.duration_days) : '') : '30',
  );
  const [deviceLimit, setDeviceLimit] = useState(String(plan?.device_limit ?? 1));
  const [description, setDescription] = useState(plan?.description ?? '');
  const [featuresText, setFeaturesText] = useState(
    Array.isArray(plan?.features) ? plan.features.join('\n') : '',
  );
  const [isActive, setIsActive] = useState(plan?.is_active ?? true);
  const isLegacyProduct = Boolean(
    mode === 'edit' && primarySoftware && software && software.id !== primarySoftware.id,
  );
  const [moveToPrimary, setMoveToPrimary] = useState(isLegacyProduct);

  const isFreeKind = kind === 'free' || kind === 'trial';
  const hasDuration = kind === 'monthly' || kind === 'yearly' || kind === 'trial';
  const parsedFeatures = parseFeatureLines(featuresText);
  const numericPrice = isFreeKind ? 0 : Number(price || 0);

  function handleKindChange(nextKind) {
    setKind(nextKind);
    if (nextKind === 'free') {
      setPrice('0');
      setDurationDays('');
    } else if (nextKind === 'trial') {
      setPrice('0');
      setDurationDays((current) => current || '7');
    } else if (nextKind === 'monthly') {
      setPrice((current) => (Number(current) > 0 ? current : '199000'));
      setDurationDays('30');
    } else if (nextKind === 'yearly') {
      setPrice((current) => (Number(current) > 0 ? current : '1990000'));
      setDurationDays('365');
    } else if (nextKind === 'lifetime') {
      setPrice((current) => (Number(current) > 0 ? current : '4990000'));
      setDurationDays('');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        kind,
        price: isFreeKind ? 0 : Number(price),
        duration_days: hasDuration ? optionalNumber(durationDays) : null,
        device_limit: Number(deviceLimit),
        features: parsedFeatures,
        is_active: Boolean(isActive),
      };

      if (mode === 'create') {
        let softwareId = primarySoftware?.id;
        if (!softwareId) {
          const created = await apiRequest('/admin/software', {
            method: 'POST',
            body: {
              name: 'VYART Photo Booth Desktop',
              slug: PRIMARY_DESKTOP_SLUG,
              description: 'Ứng dụng Photo Booth dành cho Windows.',
              is_active: true,
            },
          });
          softwareId = created.data.id;
        }
        await apiRequest(`/admin/software/${softwareId}/plans`, {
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
          ? 'Đã tạo gói bán mới và hiển thị trên trang /software.'
          : 'Đã cập nhật gói bán thành công.',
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
            <h3>Thông tin gói bán</h3>
            <p>
              Đặt tên gói, giá tiền và danh sách quyền lợi. Khi khách mua gói trả phí sẽ quét QR
              SePay, thanh toán xong tự động lưu vào lịch sử và cấp mã Access Token trong Hồ sơ.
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
            placeholder="VD: Gói Miễn phí, Photobooth Pro, Studio Trọn Đời..."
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
            min="1"
            max="3660"
            placeholder={hasDuration ? 'VD: 30' : 'Không giới hạn (Trọn đời)'}
            value={hasDuration ? durationDays : ''}
            disabled={!hasDuration}
            required={kind === 'trial'}
            onChange={(event) => setDurationDays(event.target.value)}
          />
          <Field
            label="Số thiết bị tối đa"
            name="device_limit"
            type="number"
            min="1"
            max="50"
            value={deviceLimit}
            onChange={(event) => setDeviceLimit(event.target.value)}
            required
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
              'Access Token kích hoạt tự động trong Hồ sơ\nTải bộ cài VYART Photo Booth cho Windows\nCập nhật phiên bản mới miễn phí\nHỗ trợ kỹ thuật ưu tiên'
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

        <div className="mfc-sw-card-footer">
          <button type="button" className={dashButton} onClick={close} disabled={busy}>
            Hủy
          </button>
          <button type="submit" className={dashPrimary} disabled={busy}>
            {mode === 'create' ? 'Tạo gói bán' : 'Lưu thay đổi'}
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
        <InstallerField disabled={busy} selection={installer} onSelection={setInstaller} />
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
