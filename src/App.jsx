export default function App() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: '#0b1410',
        color: '#e8e8e8',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        padding: '24px',
        textAlign: 'center',
      }}
    >
      <section style={{ maxWidth: 560 }}>
        <h1 style={{ margin: '0 0 12px', color: '#d4af37' }}>MYFCam — Laravel 13 + React Vite</h1>
        <p style={{ margin: 0, color: '#8a9b91', lineHeight: 1.6 }}>
          Khung khởi tạo cơ bản của dự án. Các thành viên tách nhánh từ <code>main</code> và phát
          triển chức năng theo phân công.
        </p>
      </section>
    </main>
  );
}
