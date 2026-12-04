// Man dang nhap QTV (A01): bo cuc chia doi - trai nhan dien Doan/Hoi/TDC, phai la form.
import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ApiError, login, loginTwoFactor } from '../api';
import { useAuth } from '../auth';
import { LogoTrio } from '../components/Brand';

export function Login() {
  const { user, loading, setUser } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // buoc 2: TK bat xac thuc 2 buoc
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);

  if (!loading && user) return <Navigate to="/tong-quan" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await login(email, password);
      if ('challengeToken' in r) {
        setChallenge(r.challengeToken);
        setPassword('');
      } else {
        setUser(r.user);
        nav('/tong-quan', { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ.');
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError('');
    try {
      const v = code.trim();
      setUser(await loginTwoFactor(challenge, useRecovery ? { recoveryCode: v } : { code: v }));
      nav('/tong-quan', { replace: true });
    } catch (err) {
      // het han phien buoc 1: ve lai man nhap mat khau
      if (err instanceof ApiError && err.code === 'CHALLENGE_EXPIRED') setChallenge(null);
      setError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ.');
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-split">
      <section className="login-art">
        <div className="login-brand">
          <LogoTrio size={84} />
          <b>TRƯỜNG CAO ĐẲNG CÔNG NGHỆ THỦ ĐỨC</b>
        </div>
        <div className="login-main">
          <div className="login-slogan">
            <h2><span>Sức trẻ tiên phong.</span><span>Khát vọng vươn mình.</span></h2>
            <p>Hệ thống điểm danh sự kiện QR<br />Đoàn Thanh niên – Hội Sinh viên</p>
          </div>
        </div>
        <div className="login-values">
          <span>ĐOÀN KẾT - SÁNG TẠO - CỐNG HIẾN - TRƯỞNG THÀNH</span>
        </div>
      </section>
      <section className="login-form-side">
        {challenge ? (
          <form className="login-form" onSubmit={submitCode}>
            <h1>Xác thực 2 bước</h1>
            <p className="sub">
              {useRecovery ? 'Nhập một mã khôi phục (mỗi mã chỉ dùng được một lần).' : 'Mở ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…) và nhập mã 6 số.'}
            </p>
            {error && <div className="error" role="alert">{error}</div>}
            <label className="field">
              <span>{useRecovery ? 'Mã khôi phục' : 'Mã 6 số'}</span>
              {useRecovery
                ? <input autoFocus required autoComplete="off" maxLength={16} placeholder="XXXXX-XXXXX" value={code} onChange={(e) => setCode(e.target.value)} />
                : <input autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />}
            </label>
            <button className="btn primary" style={{ width: '100%', padding: '12px 16px' }} disabled={busy}>
              {busy ? 'Đang xác thực…' : 'Xác nhận'}
            </button>
            <p className="login-note">
              <button type="button" className="link" onClick={() => { setUseRecovery((v) => !v); setCode(''); setError(''); }}>
                {useRecovery ? 'Dùng mã từ ứng dụng' : 'Mất điện thoại? Dùng mã khôi phục'}
              </button>
              {' · '}
              <button type="button" className="link" onClick={() => { setChallenge(null); setCode(''); setError(''); setUseRecovery(false); }}>Quay lại</button>
            </p>
          </form>
        ) : (
        <form className="login-form" onSubmit={submit}>
          <h1>Đăng nhập</h1>
          <p className="sub">Dành cho cán bộ Đoàn – Hội trường và các khoa.</p>
          {error && <div className="error" role="alert">{error}</div>}
          <label className="field">
            <span>Email</span>
            <input type="email" autoComplete="username" required placeholder="ten@tdc.edu.vn" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Mật khẩu</span>
            <div className="pw">
              <input type={show ? 'text' : 'password'} autoComplete="current-password" required placeholder="Nhập mật khẩu" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="link" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Ẩn' : 'Hiện'}</button>
            </div>
          </label>
          <p className="login-forgot">Quên mật khẩu? Liên hệ quản trị Đoàn trường.</p>
          <button className="btn primary" style={{ width: '100%', padding: '12px 16px' }} disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
          <p className="login-note">Tài khoản do Đoàn trường hoặc khoa cấp, không tự đăng ký.</p>
        </form>
        )}
        <div className="login-foot">Hệ thống điểm danh sự kiện QR · TDC</div>
      </section>
    </div>
  );
}
