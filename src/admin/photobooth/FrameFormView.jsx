import { useEffect, useRef, useState } from 'react';
import { Icon, Loader } from '../../components/common/UI';
import FileUpload from '../../components/common/FileUpload';
import { useShop } from '../../state/ShopContext';
import { photoboothService } from '../../services/photoboothService';
import { inspectPngTransparency, normalizeLayoutConfig } from '../../photobooth/composer';
import FrameEditorCanvas, { buildDefaultSlots } from './FrameEditorCanvas';

export default function FrameFormView({ frameId = null, onSaved, onCancel }) {
  const { toast } = useShop();
  const isEditing = Boolean(frameId);

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(0);

  const [frameFile, setFrameFile] = useState(null);
  const [savedFrameUrl, setSavedFrameUrl] = useState('');
  const [localFrameUrl, setLocalFrameUrl] = useState('');
  const [transparencyWarning, setTransparencyWarning] = useState(false);
  const [readingFrame, setReadingFrame] = useState(false);
  const pendingFrame = useRef(null);
  const previousLayout = useRef(null);
  const framePreviewUrl = localFrameUrl || savedFrameUrl;

  const [layoutConfig, setLayoutConfig] = useState(() => ({
    canvas: { width: 1200, height: 3600 },
    photoCount: 4,
    slots: buildDefaultSlots(1200, 3600, 4),
  }));

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const cats = await photoboothService.getAdminCategories();
        if (!active) return;
        const list = Array.isArray(cats) ? cats : [];
        setCategories(list);
        if (!isEditing && list.length > 0) {
          setCategoryId(String(list[0].id));
        }

        if (isEditing) {
          setLoading(true);
          const frame = await photoboothService.getAdminFrame(frameId);
          if (!active || !frame) return;
          setName(frame.name || '');
          setCategoryId(String(frame.category_id || frame.category?.id || ''));
          setDescription(frame.description || '');
          setIsFeatured(Boolean(frame.is_featured));
          setIsActive(Boolean(frame.is_active));
          setSortOrder(Number(frame.sort_order || 0));
          setSavedFrameUrl(frame.frame_url || '');
          setLayoutConfig(
            normalizeLayoutConfig(
              frame.layout_config,
              frame.canvas_width || 1200,
              frame.canvas_height || 3600,
            ),
          );
        }
      } catch (err) {
        if (active) {
          toast(err.message || 'Không thể tải dữ liệu khung ảnh.', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [frameId, isEditing, toast]);

  useEffect(() => {
    if (!frameFile) {
      setLocalFrameUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(frameFile);
    setLocalFrameUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [frameFile]);

  async function handleFrameFileChange(file) {
    pendingFrame.current = file;
    setFrameFile(file);
    setReadingFrame(Boolean(file));
    setFieldErrors((errors) => ({ ...errors, frame_file: undefined }));
    if (!file) {
      if (previousLayout.current) {
        setLayoutConfig(previousLayout.current);
        previousLayout.current = null;
      }
      setTransparencyWarning(false);
      return;
    }

    previousLayout.current ??= layoutConfig;

    try {
      const info = await inspectPngTransparency(file);
      if (pendingFrame.current !== file) return;
      setTransparencyWarning(!info.hasTransparency);
      if (info.width && info.height) {
        setLayoutConfig((prev) => {
          const sameSize =
            prev.canvas.width === info.width && prev.canvas.height === info.height;
          if (sameSize && prev.slots.length > 0) return prev;
          return {
            canvas: { width: info.width, height: info.height },
            photoCount: prev.slots.length || 4,
            slots: buildDefaultSlots(info.width, info.height, Math.max(1, prev.slots.length || 4)),
          };
        });
      }
    } catch {
      if (pendingFrame.current === file) setTransparencyWarning(false);
    } finally {
      if (pendingFrame.current === file) setReadingFrame(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (readingFrame) return;
    setFieldErrors({});

    if (!name.trim()) {
      setFieldErrors({ name: ['Vui lòng nhập tên khung ảnh.'] });
      return;
    }
    if (!categoryId) {
      setFieldErrors({ category_id: ['Vui lòng chọn danh mục khung ảnh.'] });
      return;
    }
    if (!isEditing && !frameFile) {
      setFieldErrors({ frame_file: ['Vui lòng tải lên tệp khung PNG trong suốt.'] });
      return;
    }
    if (!layoutConfig.slots?.length) {
      setFieldErrors({ layout_config: ['Khung ảnh cần ít nhất 1 ô ảnh.'] });
      return;
    }

    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('category_id', String(categoryId));
    formData.append('description', description.trim());
    formData.append('is_featured', isFeatured ? '1' : '0');
    formData.append('is_active', isActive ? '1' : '0');
    formData.append('sort_order', String(Number(sortOrder) || 0));
    formData.append('canvas_width', String(layoutConfig.canvas.width));
    formData.append('canvas_height', String(layoutConfig.canvas.height));
    formData.append('photo_count', String(layoutConfig.photoCount));
    formData.append('layout_config', JSON.stringify(layoutConfig));
    if (frameFile) formData.append('frame_file', frameFile);

    setSaving(true);
    try {
      const saved = isEditing
        ? await photoboothService.updateAdminFrame(frameId, formData)
        : await photoboothService.createAdminFrame(formData);
      toast(
        isEditing ? 'Đã cập nhật khung ảnh thành công.' : 'Đã tạo khung ảnh mới thành công.',
        'success',
      );
      if (saved?.transparency_warning) {
        toast('Lưu ý: Máy chủ phát hiện khung PNG chưa có vùng trong suốt.', 'info');
      }
      onSaved?.(saved);
    } catch (err) {
      if (err.errors) {
        setFieldErrors(err.errors);
      }
      toast(err.message || 'Không thể lưu khung ảnh.', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="dash-panel">
        <Loader text="Đang tải cấu hình khung ảnh..." />
      </div>
    );
  }

  return (
    <form className="pbe-form" onSubmit={handleSubmit}>
      <div className="dash-panel">
        <div className="dash-panel-heading">
          <div>
            <h2>{isEditing ? 'Chỉnh sửa khung ảnh' : 'Thêm khung ảnh mới'}</h2>
            <p>
              Tải lên tệp PNG trong suốt và bố trí các ô ảnh trong trình chỉnh sửa trước khi
              xuất bản.
            </p>
          </div>
          <div className="dash-actions">
            <button type="button" className="dash-button secondary" onClick={onCancel}>
              <Icon name="arrow-left" /> Quay lại danh sách
            </button>
            <button type="submit" className="dash-button primary" disabled={saving || readingFrame}>
              <Icon name="floppy-disk" /> {saving ? 'Đang lưu...' : 'Lưu khung ảnh'}
            </button>
          </div>
        </div>

        <div className="pbe-meta-grid">
          <div className="pbe-field">
            <label htmlFor="pb-frame-name">Tên khung ảnh *</label>
            <input
              id="pb-frame-name"
              type="text"
              required
              placeholder="Ví dụ: Classic Gold 4-Cut"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {fieldErrors.name && <small className="pbe-error-text">{fieldErrors.name[0]}</small>}
          </div>

          <div className="pbe-field">
            <label htmlFor="pb-frame-category">Danh mục *</label>
            <select
              id="pb-frame-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">-- Chọn danh mục --</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {fieldErrors.category_id && (
              <small className="pbe-error-text">{fieldErrors.category_id[0]}</small>
            )}
          </div>

          <div className="pbe-field">
            <label htmlFor="pb-frame-order">Thứ tự hiển thị</label>
            <input
              id="pb-frame-order"
              type="number"
              min="0"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
            />
          </div>

          <div className="pbe-field pbe-field-span">
            <label htmlFor="pb-frame-desc">Mô tả ngắn</label>
            <textarea
              id="pb-frame-desc"
              rows={2}
              placeholder="Mô tả phong cách khung, số lượng ảnh hoặc dịp sử dụng..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="pbe-field pbe-field-span">
            <FileUpload
              label={isEditing ? 'Tệp khung PNG trong suốt (không bắt buộc)' : 'Tệp khung PNG trong suốt'}
              accept="image/png,.png"
              formats="PNG trong suốt"
              disabled={saving}
              required={!isEditing}
              onSelect={handleFrameFileChange}
            />
            {fieldErrors.frame_file && (
              <small className="pbe-error-text">{fieldErrors.frame_file[0]}</small>
            )}
          </div>

          <div className="pbe-toggles">
            <label className="pbe-checkbox">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
              />
              <span>Đánh dấu khung nổi bật</span>
            </label>
            <label className="pbe-checkbox">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Hiển thị trên trang khách hàng</span>
            </label>
          </div>
        </div>
      </div>

      <div className="dash-panel">
        <div className="dash-panel-heading">
          <div>
            <h2>Bố trí ô ảnh</h2>
            <p>
              Kéo thả hoặc nhập tọa độ X, Y, rộng, cao và góc xoay cho từng ô ảnh. Tọa độ lưu theo
              độ phân giải gốc của khung PNG.
            </p>
          </div>
        </div>
        {fieldErrors.layout_config && (
          <p className="pbe-error-text" role="alert">
            {fieldErrors.layout_config[0]}
          </p>
        )}
        <FrameEditorCanvas
          framePreviewUrl={framePreviewUrl}
          layoutConfig={layoutConfig}
          onChange={setLayoutConfig}
          transparencyWarning={transparencyWarning}
        />
      </div>
    </form>
  );
}
