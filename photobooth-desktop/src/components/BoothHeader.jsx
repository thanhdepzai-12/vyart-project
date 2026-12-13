import SvgIcon from './SvgIcon';

const steps = ['Gói chụp', 'Thanh toán', 'Chụp ảnh', 'Nhận ảnh'];

export default function BoothHeader({ station, step, title, children }) {
  return (
    <header className="booth-shell-header nav">
      <div className="booth-shell-bar wrap">
        <a className="booth-skip-link skip-link" href="#booth-content">Đến nội dung</a>
        <div className="booth-wordmark">
          <SvgIcon name="camera" size={20} />
          <span><strong>MYFCam</strong> <span>Photo Booth</span></span>
        </div>
        {step != null && (
          <ol className="booth-progress" aria-label="Tiến độ phiên chụp">
            {steps.map((label, index) => (
              <li key={label} aria-current={step === index ? 'step' : undefined}
                data-complete={index < step ? true : undefined}>
                <span aria-hidden="true">{index < step ? <SvgIcon name="check" size={13} /> : index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
        )}
        {(station || children) && (
          <div className="booth-shell-tools">
            {station && <span className="booth-station">{station}</span>}
            {children}
          </div>
        )}
      </div>
      {title && <div className="booth-workspace-heading"><h1>{title}</h1></div>}
    </header>
  );
}
