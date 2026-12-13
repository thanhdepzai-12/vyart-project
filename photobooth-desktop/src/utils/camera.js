export function checkCameraSupport() {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      supported: false,
      message: 'Thiết bị hiện tại không hỗ trợ truy cập camera.',
    };
  }
  return { supported: true, message: null };
}

export function mapCameraError(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Quyền truy cập camera bị từ chối. Vui lòng kiểm tra cài đặt Privacy Camera trên Windows.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Không tìm thấy Webcam hoặc Capture Card. Vui lòng cắm camera và bấm Thử lại.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera đang được sử dụng bởi phần mềm khác (OBS, Zoom, Camera...). Hãy đóng ứng dụng đó rồi thử lại.';
  }
  return error?.message || 'Không thể khởi động camera. Vui lòng thử lại.';
}

export async function listVideoCameras() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export async function startCameraStream({ deviceId = '' } = {}) {
  const support = checkCameraSupport();
  if (!support.supported) {
    throw new Error(support.message);
  }
  const preferred = deviceId
    ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
    : { width: { ideal: 1920 }, height: { ideal: 1080 } };

  try {
    return await navigator.mediaDevices.getUserMedia({ video: preferred, audio: false });
  } catch (err) {
    if (err?.name === 'OverconstrainedError' || err?.name === 'ConstraintNotSatisfiedError') {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { ideal: deviceId } } : true,
          audio: false,
        });
      } catch (fallbackErr) {
        throw new Error(mapCameraError(fallbackErr));
      }
    }
    throw new Error(mapCameraError(err));
  }
}

export function stopCameraStream(stream) {
  if (!stream) return;
  try {
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

export function captureFrameFromVideo(videoElement, { mirrored = true } = {}) {
  if (!videoElement || videoElement.readyState < 2 || !videoElement.videoWidth) {
    throw new Error('Camera chưa sẵn sàng để chụp ảnh.');
  }
  const width = videoElement.videoWidth;
  const height = videoElement.videoHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.save();
  if (mirrored) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoElement, 0, 0, width, height);
  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.94);
}
