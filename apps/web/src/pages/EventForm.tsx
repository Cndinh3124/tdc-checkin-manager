// Form tao / sua su kien (POST / PATCH /admin/events). Gio nhap theo gio may, gui di dang ISO 8601 co mui gio.
// Sua: chi gui cac truong that su doi; su kien da mo diem danh thi sua gio, vi tri, DRL... phai kem ly do (dac ta 3.7).
import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, EventItem, Page, Unit } from '../api';
import { useAuth } from '../auth';
import { emptyGeo, Geo, GeoFields, geoError, geoPayload } from '../components/GeoFields';
import { toIso, toLocalInput } from '../format';

interface FormState {
  unitId: string; title: string; description: string; locationName: string; startAt: string; endAt: string;
  checkinOpenAt: string; checkinCloseAt: string; graceMinutes: string;
  hasDrl: boolean; drlPoints: string; controlLevel: string; requireCheckout: boolean;
  samCode: string; samName: string;
}

// hinh thuc diem danh = (muc kiem soat, co diem danh ra): chon mot, khong con o tick "Yeu cau diem danh ra" rieng
const MODES: Record<string, { level: string; out: boolean }> = {
  IN: { level: 'NORMAL', out: false },
  IN_CODE: { level: 'CODE', out: false },
  IN_OUT: { level: 'NORMAL', out: true },
  TIGHT: { level: 'TIGHT', out: true },
  STRONG: { level: 'STRONG', out: true },
};
const modeOf = (level: string, out: boolean): string =>
  level === 'NORMAL' ? (out ? 'IN_OUT' : 'IN') : level === 'CODE' ? 'IN_CODE' : level;

const BLANK: FormState = {
  unitId: '', title: '', description: '', locationName: '', startAt: '', endAt: '',
  checkinOpenAt: '', checkinCloseAt: '', graceMinutes: '',
  hasDrl: false, drlPoints: '3', controlLevel: 'NORMAL', requireCheckout: false,
  samCode: '', samName: '',
};

const toForm = (e: EventItem): FormState => ({
  unitId: e.unit?.id ?? '', title: e.title, description: e.description ?? '', locationName: e.locationName ?? '',
  startAt: toLocalInput(e.startAt), endAt: toLocalInput(e.endAt),
  checkinOpenAt: toLocalInput(e.checkinOpenAt), checkinCloseAt: toLocalInput(e.checkinCloseAt),
  graceMinutes: String(e.graceMinutes), hasDrl: e.hasDrl, drlPoints: String(e.drlPoints ?? 3),
  controlLevel: e.controlLevel, requireCheckout: e.requireCheckout,
  samCode: e.samCode ?? '', samName: e.samName ?? '',
});

const toGeo = (e: EventItem): Geo =>
  e.latitude === null ? emptyGeo : { latitude: String(e.latitude), longitude: String(e.longitude), radiusM: String(e.radiusM) };

const sameTime = (a: string, b: string) => new Date(a).getTime() === new Date(b).getTime();

export function EventForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { user } = useAuth();
  const nav = useNavigate();
  const [units, setUnits] = useState<Unit[]>([]);
  const [orig, setOrig] = useState<EventItem | null>(null);
  const [f, setF] = useState<FormState>(BLANK);
  const [geo, setGeo] = useState<Geo>(emptyGeo);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isSchool = user?.role === 'SCHOOL_ADMIN';

  // QTV truong chon don vi (de trong = su kien cap truong); quan ly khoa dung don vi cua minh
  useEffect(() => {
    if (isSchool && !editing) api<Page<Unit>>('GET', '/admin/units?limit=100').then((p) => setUnits(p.items)).catch(() => {});
  }, [isSchool, editing]);

  useEffect(() => {
    if (!id) return;
    api<EventItem>('GET', `/admin/events/${id}`)
      .then((e) => {
        setOrig(e);
        setF(toForm(e));
        setGeo(toGeo(e));
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Không tải được sự kiện.'));
  }, [id]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  // [NV] 5.2: muc Chat / Manh luon co diem danh ra (QR ra + ma 4 so); muc Ma 4 so chi can ma luc vao
  const forcedOut = f.controlLevel === 'TIGHT' || f.controlLevel === 'STRONG';
  const requireCheckout = forcedOut || f.requireCheckout;
  const pickMode = (m: string) => setF((s) => ({ ...s, controlLevel: MODES[m].level, requireCheckout: MODES[m].out }));

  // bat dau diem danh roi thi sua nhay cam can ly do - khop dieu kien o API (hasCheckinStarted)
  const started = orig !== null && (['CHECKIN_OPEN', 'CHECKIN_CLOSED', 'REVIEWING', 'FINALIZED'].includes(orig.status)
    || (orig.status === 'PUBLISHED' && new Date() >= new Date(orig.checkinOpenAt)));

  function createBody(): Record<string, unknown> {
    const body: Record<string, unknown> = {
      title: f.title, startAt: toIso(f.startAt), endAt: toIso(f.endAt),
      hasDrl: f.hasDrl, controlLevel: f.controlLevel, requireCheckout,
    };
    if (f.unitId) body.unitId = f.unitId;
    if (f.description) body.description = f.description;
    if (f.samCode.trim()) body.samCode = f.samCode.trim();
    if (f.samName.trim()) body.samName = f.samName.trim();
    if (f.locationName) body.locationName = f.locationName;
    const g = geoPayload(geo);
    if (g.latitude !== null) Object.assign(body, g);
    if (f.hasDrl) body.drlPoints = Number(f.drlPoints);
    if (f.checkinOpenAt) body.checkinOpenAt = toIso(f.checkinOpenAt);
    if (f.checkinCloseAt) body.checkinCloseAt = toIso(f.checkinCloseAt);
    if (f.graceMinutes !== '') body.graceMinutes = Number(f.graceMinutes);
    return body;
  }

  // chi cac truong da doi so voi ban dang luu
  function patchBody(o: EventItem): Record<string, unknown> {
    const b: Record<string, unknown> = {};
    if (f.title !== o.title) b.title = f.title;
    if (f.description !== (o.description ?? '')) b.description = f.description === '' ? null : f.description;
    if (f.locationName !== (o.locationName ?? '')) b.locationName = f.locationName === '' ? null : f.locationName;
    const og = toGeo(o);
    if (geo.latitude !== og.latitude || geo.longitude !== og.longitude || geo.radiusM !== og.radiusM) Object.assign(b, geoPayload(geo));
    if (!sameTime(toIso(f.startAt), o.startAt)) b.startAt = toIso(f.startAt);
    if (!sameTime(toIso(f.endAt), o.endAt)) b.endAt = toIso(f.endAt);
    if (f.checkinOpenAt && !sameTime(toIso(f.checkinOpenAt), o.checkinOpenAt)) b.checkinOpenAt = toIso(f.checkinOpenAt);
    if (f.checkinCloseAt && !sameTime(toIso(f.checkinCloseAt), o.checkinCloseAt)) b.checkinCloseAt = toIso(f.checkinCloseAt);
    if (f.graceMinutes !== '' && Number(f.graceMinutes) !== o.graceMinutes) b.graceMinutes = Number(f.graceMinutes);
    if (f.hasDrl !== o.hasDrl || (f.hasDrl && Number(f.drlPoints) !== o.drlPoints)) {
      b.hasDrl = f.hasDrl;
      b.drlPoints = f.hasDrl ? Number(f.drlPoints) : null;
    }
    if (f.samCode.trim() !== (o.samCode ?? '')) b.samCode = f.samCode.trim() === '' ? null : f.samCode.trim();
    if (f.samName.trim() !== (o.samName ?? '')) b.samName = f.samName.trim() === '' ? null : f.samName.trim();
    if (f.controlLevel !== o.controlLevel) b.controlLevel = f.controlLevel;
    if (requireCheckout !== o.requireCheckout) b.requireCheckout = requireCheckout;
    return b;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const gErr = geoError(geo);
    if (gErr) return setError(gErr);
    if (f.controlLevel === 'STRONG' && geo.latitude.trim() === '') return setError('Mức kiểm soát "Mạnh" bắt buộc nhập vị trí (vĩ độ, kinh độ, bán kính) của sự kiện.');
    setBusy(true);
    setError('');
    try {
      if (editing && orig) {
        const body = patchBody(orig);
        if (Object.keys(body).length === 0) return setError('Chưa có thay đổi nào để lưu.');
        if (reason.trim()) body.reason = reason.trim();
        await api('PATCH', `/admin/events/${orig.id}`, body);
        nav(`/su-kien/${orig.id}`);
      } else {
        const res = await api<EventItem & { verifyCode: string | null }>('POST', '/admin/events', createBody());
        // ma 4 so chi hien mot lan (DB chi luu hash) nen chuyen sang man chi tiet de QTV ghi lai
        nav(`/su-kien/${res.id}`, { state: { verifyCode: res.verifyCode } });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ.');
    } finally {
      setBusy(false);
    }
  }

  if (editing && !orig) return error ? <div className="error" role="alert">{error}</div> : <p>Đang tải…</p>;
  if (editing && orig && !orig.canManage) return <div className="error">Bạn chỉ được xem sự kiện này, không sửa được.</div>;

  return (
    <div style={{ maxWidth: 720 }}>
      <p className="sub">{editing && orig ? <Link to={`/su-kien/${orig.id}`}>← Quay lại sự kiện</Link> : <Link to="/su-kien">← Danh sách sự kiện</Link>}</p>
      <h1>{editing ? 'Sửa sự kiện' : 'Thêm sự kiện'}</h1>
      <p className="sub">{editing ? 'Chỉ những trường bạn đổi mới được lưu.' : 'Sự kiện mới ở trạng thái Nháp; công bố sau khi kiểm tra lại thông tin.'}</p>
      <form className="card" onSubmit={submit}>
        {error && <div className="error" role="alert">{error}</div>}
        {isSchool && !editing && (
          <label className="field">
            <span>Đơn vị tổ chức</span>
            <select value={f.unitId} onChange={(e) => set('unitId', e.target.value)}>
              <option value="">Cấp trường (Đoàn trường)</option>
              {units.filter((u) => u.type === 'FACULTY').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span>Tên sự kiện *</span>
          <input required minLength={3} maxLength={200} value={f.title} onChange={(e) => set('title', e.target.value)} />
        </label>
        <label className="field">
          <span>Mô tả</span>
          <textarea rows={3} maxLength={2000} value={f.description} onChange={(e) => set('description', e.target.value)} />
        </label>
        <label className="field">
          <span>Địa điểm</span>
          <input maxLength={200} value={f.locationName} onChange={(e) => set('locationName', e.target.value)} />
        </label>
        <GeoFields value={geo} onChange={setGeo} />
        <div className="grid2">
          <label className="field">
            <span>Bắt đầu *</span>
            <input type="datetime-local" required value={f.startAt} onChange={(e) => set('startAt', e.target.value)} />
          </label>
          <label className="field">
            <span>Kết thúc *</span>
            <input type="datetime-local" required value={f.endAt} onChange={(e) => set('endAt', e.target.value)} />
          </label>
        </div>
        <details className="adv">
          <summary>Khung giờ điểm danh và ân hạn (tùy chọn)</summary>
          <p className="sub">Để trống: mở điểm danh trước giờ bắt đầu theo cấu hình hệ thống (mặc định 30 phút) và đóng lúc kết thúc.
            Đổi giờ bắt đầu không tự dời khung điểm danh.</p>
          <div className="grid2">
            <label className="field">
              <span>Mở điểm danh lúc</span>
              <input type="datetime-local" value={f.checkinOpenAt} onChange={(e) => set('checkinOpenAt', e.target.value)} />
            </label>
            <label className="field">
              <span>Đóng điểm danh lúc</span>
              <input type="datetime-local" value={f.checkinCloseAt} onChange={(e) => set('checkinCloseAt', e.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>Ân hạn “Đúng giờ” (phút sau giờ bắt đầu, 0–120)</span>
            <input type="number" min={0} max={120} placeholder="Mặc định theo cấu hình" value={f.graceMinutes} onChange={(e) => set('graceMinutes', e.target.value)} />
          </label>
        </details>
        <label className="check">
          <input type="checkbox" checked={f.hasDrl} onChange={(e) => set('hasDrl', e.target.checked)} />
          Sự kiện có cộng điểm rèn luyện
        </label>
        {f.hasDrl && (
          <label className="field">
            <span>Điểm rèn luyện (1–10)</span>
            <input type="number" min={1} max={10} required value={f.drlPoints} onChange={(e) => set('drlPoints', e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>Mã SAM (tuỳ chọn)</span>
          <input maxLength={40} placeholder="Ví dụ 252-01-301A-002" value={f.samCode} onChange={(e) => set('samCode', e.target.value)} />
        </label>
        <label className="field">
          <span>Tên danh mục SAM (tuỳ chọn)</span>
          <input maxLength={300} placeholder="Ví dụ Tham gia lễ chào cờ đầu tuần, ngày 02/03/2026" value={f.samName} onChange={(e) => set('samName', e.target.value)} />
          <small className="hint">Chỉ để biết sự kiện thuộc ID nào trong SAM. Mã, tên danh mục và điểm sự kiện được xuất kèm file điểm danh để nhập vào SAM.</small>
        </label>
        <label className="field">
          <span>Hình thức điểm danh</span>
          <select value={modeOf(f.controlLevel, requireCheckout)} onChange={(e) => pickMode(e.target.value)}>
            <option value="IN">Chỉ điểm danh vào — quét QR, hệ thống gắn cờ lượt bất thường</option>
            <option value="IN_CODE">Điểm danh vào + mã 4 số — nhập mã ban tổ chức đọc tại chỗ ngay lúc điểm danh vào</option>
            <option value="IN_OUT">Điểm danh vào + điểm danh ra — quét QR vào và QR ra</option>
            <option value="TIGHT">Chặt — vào + ra, mã 4 số nhập lúc điểm danh ra</option>
            <option value="STRONG">Mạnh — Chặt + vị trí GPS bắt buộc + mã 4 số cả lúc vào</option>
          </select>
          {f.controlLevel === 'STRONG' && <small className="hint">Mức Mạnh bắt buộc nhập vị trí và bán kính của sự kiện (phần Vị trí bên dưới). Sinh viên phải ở trong bán kính và nhập mã 4 số do ban tổ chức đọc tại chỗ mới điểm danh được.</small>}
          {!editing && f.hasDrl && Number(f.drlPoints) >= 5 && f.controlLevel === 'NORMAL' && (
            <small className="hint">Sự kiện từ 5 điểm trở lên nên dùng hình thức Chặt.</small>
          )}
        </label>
        {editing && orig && orig.status !== 'DRAFT' && (
          <label className="field">
            <span>Lý do thay đổi{started ? ' *' : ''}</span>
            <input maxLength={500} required={started} value={reason} onChange={(e) => setReason(e.target.value)} />
            {started && <small className="hint">Sự kiện đã mở điểm danh: đổi giờ, vị trí, điểm, ân hạn, mức kiểm soát hoặc điểm danh ra đều phải ghi lý do.</small>}
          </label>
        )}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Tạo sự kiện'}</button>
          <Link to={editing && orig ? `/su-kien/${orig.id}` : '/su-kien'} className="btn">Hủy</Link>
        </div>
      </form>
    </div>
  );
}
