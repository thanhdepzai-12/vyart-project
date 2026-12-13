import { useEffect, useRef, useState } from 'react';

export default function CameraViewer() {
  const root = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        import('@google/model-viewer')
          .then(() => {
            if (active) setReady(true);
          })
          .catch(() => {
            if (active) setError(true);
          });
      },
      { rootMargin: '200px' },
    );
    observer.observe(root.current);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const viewer = root.current.querySelector('model-viewer');
    const onError = () => setError(true);
    viewer?.addEventListener('error', onError);
    return () => viewer?.removeEventListener('error', onError);
  }, [ready]);
  return (
    <div ref={root} className="camera-viewer">
      {error ? (
        <p>Không thể tải mô hình 3D. Vui lòng tải lại trang.</p>
      ) : ready ? (
        <model-viewer
          src="/Models/camera-compressed.glb"
          alt="Mô hình máy ảnh Canon 3D"
          auto-rotate=""
          camera-controls=""
          shadow-intensity="1.5"
          exposure="1"
          environment-image="neutral"
          style={{ width: '100%', height: '100%', backgroundColor: 'transparent' }}
        >
          <div slot="poster">Đang tải mô hình 3D…</div>
        </model-viewer>
      ) : (
        <p>Đang tải mô hình 3D…</p>
      )}
    </div>
  );
}
