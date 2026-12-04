// Xac thuc 2 buoc (TOTP): bat, xem trang thai, tao lai ma khoi phuc, tat. Dung Google Authenticator / Microsoft Authenticator / Authy...
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError, TwoFactorSetup, TwoFactorStatus } from '../api';
import { useAuth } from '../auth';

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Không kết nối được máy chủ.');

export function TwoFactor() {
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await api<TwoFactorStatus>('GET', '/admin/auth/2fa'));
    } catch (e) {
      setError(msg(e));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // cap nhat co twoFactorEnabled cua phien dang nhap (Layout dua vao do de bo chan thiet lap)
  const syncUser = async () => {
    try {
      setUser(await api('GET', '/admin/auth/me'));
    } catch { /* bo qua: lan tai trang sau se dong bo */ }
  };

  async function start() {
    setBusy(true);
    setError('');
    try {
      setSetup(await api<TwoFactorSetup>('POST', '/admin/auth/2fa/setup'));
    } catch (e) {
      setError(msg(e));
    } finally {
      setBusy(false);
    }
  }

  async function finishRecovery() {
    setRecovery(null);
    await syncUser();
    if (user?.twoFactorRequired) nav('/tong-quan', { replace: true });
  }

  if (recovery) return <RecoveryCodes codes={recovery} onDone={finishRecovery} />;

  return (
    <div style={{ maxWidth: 520 }}>
      <h1>Xác thực 2 bước</h1>
      <p className="sub">Thêm một lớp bảo vệ: ngoài mật khẩu, khi đăng nhập cần mã 6 số từ ứng dụng trên điện thoại. Dùng Google Authenticator, Microsoft Authenticator, Authy… (không cần tạo tài khoản).</p>
      {user?.twoFactorRequired && !status?.enabled && (
        <div className="notice">Vai trò của bạn bắt buộc dùng xác thực 2 bước. Hãy bật để tiếp tục dùng hệ thống.</div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      {!status && !error && <p>Đang tải…</p>}

      {status && !status.enabled && !setup && (
        <div className="card">
          <p>Trạng thái: <span className="badge wait">Chưa bật</span></p>
          <button className="btn primary" disabled={busy} onClick={start}>{busy ? 'Đang tạo…' : 'Bật xác thực 2 bước'}</button>
        </div>
      )}

      {status && !status.enabled && setup && (
        <EnableForm setup={setup} onDone={async (codes) => { setSetup(null); await load(); setRecovery(codes); }} onCancel={() => setSetup(null)} />
      )}

      {status?.enabled && (
        <>
          <div className="card">
            <p>Trạng thái: <span className="badge ok">Đã bật</span></p>
            <p className="sub" style={{ margin: 0 }}>Còn <b>{status.recoveryCodesLeft}</b> mã khôi phục chưa dùng.{status.recoveryCodesLeft <= 3 && ' Nên tạo lại bộ mã mới.'}</p>
          </div>
          <ConfirmForm
            title="Tạo lại mã khôi phục"
            help="Bộ mã mới thay thế toàn bộ mã cũ (mã cũ hết hiệu lực)."
            button="Tạo mã mới"
            onSubmit={async (password, proof) => {
              const r = await api<{ recoveryCodes: string[] }>('POST', '/admin/auth/2fa/recovery-codes', { password, ...proof });
              setRecovery(r.recoveryCodes);
              await load();
            }}
          />
          {status.required ? (
            <p className="sub">Vai trò của bạn bắt buộc dùng xác thực 2 bước nên không thể tắt. Mất điện thoại: nhờ quản trị Đoàn trường đặt lại.</p>
          ) : (
            <ConfirmForm
              title="Tắt xác thực 2 bước"
              help="Sau khi tắt, đăng nhập chỉ cần mật khẩu."
              button="Tắt 2FA"
              danger
              onSubmit={async (password, proof) => {
                await api('POST', '/admin/auth/2fa/disable', { password, ...proof });
                await load();
                await syncUser();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function EnableForm({ setup, onDone, onCancel }: { setup: TwoFactorSetup; onDone: (codes: string[]) => void; onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api<{ recoveryCodes: string[] }>('POST', '/admin/auth/2fa/enable', { code });
      onDone(r.recoveryCodes);
    } catch (err) {
      setError(msg(err));
      setCode('');
      setBusy(false);
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      <ol style={{ paddingLeft: 18 }}>
        <li>Cài ứng dụng xác thực trên điện thoại (Google Authenticator, Microsoft Authenticator, Authy…).</li>
        <li>Trong ứng dụng chọn thêm tài khoản, quét mã QR dưới đây.</li>
      </ol>
      <div style={{ textAlign: 'center' }}>
        <img src={setup.qrDataUrl} alt="Mã QR thiết lập xác thực 2 bước" width={240} height={240} />
      </div>
      <details>
        <summary>Không quét được? Nhập khóa thủ công</summary>
        <p className="mono" style={{ wordBreak: 'break-all', userSelect: 'all' }}>{setup.secret}</p>
        <p className="sub">Kiểu: theo thời gian (TOTP), 6 chữ số, 30 giây.</p>
      </details>
      <ol start={3} style={{ paddingLeft: 18 }}><li>Nhập mã 6 số đang hiện trong ứng dụng để xác nhận.</li></ol>
      {error && <div className="error" role="alert">{error}</div>}
      <label className="field">
        <span>Mã 6 số</span>
        <input required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      </label>
      <div className="row">
        <button className="btn primary" disabled={busy || code.length !== 6}>{busy ? 'Đang kiểm tra…' : 'Xác nhận và bật'}</button>
        <button type="button" className="btn" onClick={onCancel}>Hủy</button>
      </div>
    </form>
  );
}

// mat khau + ma 6 so (hoac ma khoi phuc): dung cho tat 2FA / tao lai ma khoi phuc
function ConfirmForm(props: {
  title: string; help: string; button: string; danger?: boolean;
  onSubmit: (password: string, proof: { code?: string; recoveryCode?: string }) => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // 6 chu so = ma tu ung dung; con lai = ma khoi phuc
  const isTotp = /^\d{6}$/.test(code.trim());
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await props.onSubmit(password, isTotp ? { code: code.trim() } : { recoveryCode: code.trim() });
      setPassword('');
      setCode('');
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="card" onSubmit={submit}>
      <h3 style={{ marginTop: 0 }}>{props.title}</h3>
      <p className="sub">{props.help}</p>
      {error && <div className="error" role="alert">{error}</div>}
      <label className="field"><span>Mật khẩu hiện tại</span>
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <label className="field"><span>Mã 6 số từ ứng dụng (hoặc một mã khôi phục)</span>
        <input required autoComplete="off" maxLength={16} value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <button className={`btn ${props.danger ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Đang xử lý…' : props.button}</button>
    </form>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const text = codes.join('\n');
  const download = () => {
    const url = URL.createObjectURL(new Blob([`Mã khôi phục TDC-QR-Events (mỗi mã dùng một lần)\n\n${text}\n`], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ma-khoi-phuc-2fa.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div style={{ maxWidth: 520 }}>
      <h1>Lưu mã khôi phục</h1>
      <div className="notice">Mã này chỉ hiện <b>một lần</b>. Nếu mất điện thoại, mỗi mã dùng được một lần để đăng nhập. Hãy lưu ở nơi an toàn (trình quản lý mật khẩu, hoặc in ra), đừng lưu chung với mật khẩu.</div>
      <div className="card">
        <ul className="mono" style={{ columns: 2, listStyle: 'none', padding: 0, fontSize: 16, lineHeight: 1.9, userSelect: 'all' }}>
          {codes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <div className="row">
          <button className="btn" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {})}>{copied ? 'Đã sao chép' : 'Sao chép'}</button>
          <button className="btn" onClick={download}>Tải về (.txt)</button>
        </div>
      </div>
      <label className="row" style={{ margin: '12px 0' }}>
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} /> Tôi đã lưu các mã này ở nơi an toàn
      </label>
      <button className="btn primary" disabled={!saved} onClick={onDone}>Hoàn tất</button>
    </div>
  );
}
