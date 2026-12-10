/**
 * Camera / MediaDevices utility with explicit Vietnamese error diagnostics and clean resource disposal.
 */

export function checkCameraSupport() {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'not-browser', message: 'Môi trường hiện tại không hỗ trợ camera.' };
  }
  const isLocalhost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '[::1]';

  if (window.isSecureContext === false && !isLocalhost) {
    return {
      supported: false,
      reason: 'insecure-context',
      message: 'Chức năng Photo Booth yêu cầu kết nối HTTPS để truy cập camera.',
    };
  }
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      supported: false,
      reason: 'unsupported-browser',
      message: 'Trình duyệt hiện tại không hỗ trợ truy cập camera. Vui lòng dùng Chrome, Edge hoặc Safari mới nhất.',
    };
  }
  return { supported: true, reason: null, message: null };
}

export function mapCameraError(error) {
  const name = error?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'permission-denied',
      message: 'Bạn đã từ chối quyền truy cập camera. Vui lòng cấp quyền camera trong cài đặt trình duyệt rồi thử lại.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'no-camera',
      message: 'Không tìm thấy camera trên thiết bị của bạn. Vui lòng kiểm tra kết nối webcam.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'camera-in-use',
      message: 'Camera đang được sử dụng bởi ứng dụng khác. Hãy đóng ứng dụng đó rồi bật lại camera.',
    };
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'unsupported-resolution',
      message: 'Thiết bị không hỗ trợ độ phân giải yêu cầu. Hệ thống sẽ thử lại với độ phân giải tương thích.',
    };
  }
  if (name === 'SecurityError') {
    return {
      code: 'insecure-context',
      message: 'Trình duyệt chặn camera do kết nối chưa bảo mật (cần HTTPS).',
    };
  }
  return {
    code: 'unknown',
    message: error?.message || 'Không thể khởi động camera. Vui lòng thử lại.',
  };
}

export async function listVideoCameras() {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((device) => device.kind === 'videoinput')
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Camera ${index + 1}`,
      }));
  } catch {
    return [];
  }
}

export async function startCameraStream({ deviceId = '', facingMode = 'user' } = {}) {
  const support = checkCameraSupport();
  if (!support.supported) {
    const err = new Error(support.message);
    err.cameraCode = support.reason;
    throw err;
  }

  const preferredVideo = deviceId
    ? {
        deviceId: { exact: deviceId },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      }
    : {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      };

  try {
    return await navigator.mediaDevices.getUserMedia({ video: preferredVideo, audio: false });
  } catch (error) {
    if (error?.name === 'OverconstrainedError' || error?.name === 'ConstraintNotSatisfiedError') {
      try {
        // Fallback to unconstrained video if device rejects 1080p or facingMode
        return await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { ideal: deviceId } } : true,
          audio: false,
        });
      } catch (fallbackError) {
        const mapped = mapCameraError(fallbackError);
        const err = new Error(mapped.message);
        err.cameraCode = mapped.code;
        throw err;
      }
    }
    const mapped = mapCameraError(error);
    const err = new Error(mapped.message);
    err.cameraCode = mapped.code;
    throw err;
  }
}

export function stopCameraStream(stream) {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore individual track stop error
      }
    });
  } catch {
    // Ignore stream disposal error
  }
}

/**
 * Capture a single high-resolution still frame from an active <video> element.
 */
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
  if (!ctx) {
    throw new Error('Không thể khởi tạo Canvas để chụp ảnh.');
  }
  ctx.save();
  if (mirrored) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoElement, 0, 0, width, height);
  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.94);
}
