import { useRef, useState } from 'react';
import FileUpload from '../../../../src/components/common/FileUpload';
import SvgIcon from '../components/SvgIcon';
import FrameEditorCanvas, { buildDefaultSlots } from './FrameEditorCanvas';
import { inspectPngTransparency, normalizeLayoutConfig } from '../utils/composer';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.readAsDataURL(file);
  });
}

export default function CustomFrameModal({ editingFrame, localCategories, onClose, onSaved }) {
  const isEdit = Boolean(editingFrame);
  const [name, setName] = useState(editingFrame?.name || '');
  const [categoryId, setCategoryId] = useState(
    editingFrame?.category_id || localCategories[0]?.id || 'local-custom',
  );
  const [description, setDescription] = useState(editingFrame?.description || '');
  const [isFeatured, setIsFeatured] = useState(Boolean(editingFrame?.is_featured));

  const [pngDataUrl, setPngDataUrl] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(editingFrame?.frame_url || '');
  const [transparencyWarning, setTransparencyWarning] = useState(false);
  const [readingFrame, setReadingFrame] = useState(false);
  const pendingFrame = useRef(null);
  const previousFrame = useRef(null);

  const [layoutConfig, setLayoutConfig] = useState(() => {
    if (editingFrame?.layout_config) {
      return normalizeLayoutConfig(
        editingFrame.layout_config,
        editingFrame.canvas_width || 1200,
        editingFrame.canvas_height || 3600,
      );
    }
    return {
      canvas: { width: 1200, height: 3600 },
      photoCount: 4,
      slots: buildDefaultSlots(1200, 3600, 4),
    };
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleFileChange(file) {
    pendingFrame.current = file;
    setReadingFrame(Boolean(file));
    setError('');
    setPngDataUrl(null);
    if (!file) {
      if (previousFrame.current) {
        setPreviewUrl(previousFrame.current.url);
        setLayoutConfig(previousFrame.current.layout);
        setTransparencyWarning(false);
        previousFrame.current = null;
      }
      return;
    }
    previousFrame.current ??= { url: previewUrl, layout: layoutConfig };
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const info = await inspectPngTransparency(dataUrl);
      if (pendingFrame.current !== file) return;
      setPngDataUrl(dataUrl);
      setPreviewUrl(dataUrl);
      setTransparencyWarning(!info.hasTransparency);

      setName((current) => current.trim() ? current : file.name.replace(/\.png$/i, '').replace(/[_-]+/g, ' '));

      // If new frame or dimensions changed, update canvas size & default slots nicely
      setLayoutConfig((prev) => {
        const sameSize =
          isEdit &&
          prev.canvas.width === info.width &&
          prev.canvas.height === info.height &&
          prev.slots.length > 0;
        if (sameSize) return prev;
        return {
          canvas: { width: info.width, height: info.height },
          photoCount: 4,
          slots: buildDefaultSlots(info.width, info.height, 4),
        };
      });
    } catch (err) {
      if (pendingFrame.current === file) setError(err?.message || 'Không thể phân tích tệp PNG.');
    } finally {
      if (pendingFrame.current === file) setReadingFrame(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    if (readingFrame) return;
    if (!name.trim()) {
      setError('Vui lòng nhập tên khung ảnh.');
      return;
    }
    if (!isEdit && !pngDataUrl) {
      setError('Vui lòng chọn tệp PNG khung ảnh trước khi lưu.');
      return;
    }
    if (!layoutConfig.slots?.length) {
      setError('Khung cần có ít nhất 1 ô ảnh.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const res = await window.boothApi.saveCustomFrame({
        id: editingFrame?.id,
        name: name.trim(),
        category_id: categoryId,
        description: description.trim(),
        is_featured: isFeatured,
        pngDataUrl: pngDataUrl || undefined,
        canvas_width: layoutConfig.canvas.width,
        canvas_height: layoutConfig.canvas.height,
        photo_count: layoutConfig.photoCount,
        layout_config: layoutConfig,
      });
      onSaved(res);
    } catch (err) {
      setError(err?.message || 'Không thể lưu khung ảnh.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dash-dialog-backdrop" role="dialog" aria-modal="true">
      <div className="dash-dialog dash-frame-editor-dialog">
        <div className="dash-dialog-head">
          <div>
            <h3>{isEdit ? `Chỉnh sửa khung: ${editingFrame.name}` : 'Tải lên khung ảnh riêng (Frame Editor)'}</h3>
            <p className="dash-muted">
              Khung PNG sẽ được lưu trực tiếp trong thư mục khung riêng của bạn trên máy tính.
            </p>
          </div>
          <button type="button" className="dash-button secondary" onClick={onClose}>
            <SvgIcon name="x" size={16} /> Đóng
          </button>
        </div>

        <form onSubmit={handleSave} className="dash-frame-editor-body">
          <div className="dash-form-row">
            <label className="dash-field">
              <span>Tên khung ảnh *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Khung sinh nhật tiệm A"
                required
              />
            </label>

            <label className="dash-field">
              <span>Danh mục khung riêng</span>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {localCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <FileUpload label={isEdit ? 'Tệp khung PNG (không bắt buộc)' : 'Tệp khung PNG'}
              accept="image/png,.png" formats="PNG trong suốt" limitMb={12}
              disabled={busy} required={!isEdit} icon={<SvgIcon name="upload" size={16} />}
              onSelect={handleFileChange} />
          </div>

          <div className="dash-form-row dash-form-row-2">
            <label className="dash-field">
              <span>Mô tả ngắn</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ghi chú sự kiện hoặc kích thước in..."
              />
            </label>
            <label className="dash-check-inline">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
              />
              <span>Ưu tiên hiện trong 3 khung nổi bật ở màn hình Chào</span>
            </label>
          </div>

          {error && (
            <div className="pbe-warning-box pbe-danger-box" role="alert">
              <SvgIcon name="alert" size={16} />
              <span>{error}</span>
            </div>
          )}

          <FrameEditorCanvas
            framePreviewUrl={previewUrl}
            layoutConfig={layoutConfig}
            onChange={setLayoutConfig}
            transparencyWarning={transparencyWarning}
          />

          <div className="dash-dialog-foot">
            <button type="button" className="dash-button secondary" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="dash-button primary" disabled={busy || readingFrame}>
              <SvgIcon name="check" size={16} />{' '}
              {busy ? 'Đang lưu khung...' : isEdit ? 'Lưu thay đổi' : 'Lưu khung vào máy'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
