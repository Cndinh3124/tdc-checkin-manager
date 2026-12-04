// Danh muc nguoi ky tren phieu de nghi chi. Chi Doan truong them / sua / ngung dung.
// Khi duyet, danh muc nay duoc chon san cho phieu; phieu da duyet giu nguoi ky luc duyet nen doi nguoi o day khong lam doi phieu cu.
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, SignerRow } from '../../api';
import { useAuth } from '../../auth';
import { Dialog } from '../../components/Dialog';

type Action = { kind: 'edit'; item: SignerRow | null } | { kind: 'remove'; item: SignerRow };

export function BudgetSigners() {
  const { user } = useAuth();
  const [items, setItems] = useState<SignerRow[] | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: SignerRow[] }>('GET', '/admin/budget/signers')).items);
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được danh sách người ký.');
    }
  }, []);
  useEffect(() => { if (user?.role === 'SCHOOL_ADMIN') load(); }, [load, user?.role]);
  const done = () => { setAction(null); load(); };

  if (user?.role !== 'SCHOOL_ADMIN') return <div className="error" role="alert">Chỉ Đoàn trường quản lý người ký.</div>;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1>Người ký phiếu đề nghị chi</h1>
          <p className="sub">Danh sách này được chọn sẵn khi duyệt đề nghị; mỗi phiếu vẫn thêm, bớt hoặc đổi người ký riêng được. Phiếu đã duyệt giữ nguyên người ký lúc duyệt, nên có người nghỉ việc thì chỉ cần cập nhật ở đây cho các phiếu sau.</p>
        </div>
        <button className="btn primary" onClick={() => setAction({ kind: 'edit', item: null })}>+ Thêm người ký</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="card tablewrap">
        {!items && !error && <p>Đang tải…</p>}
        {items && items.length === 0 && <p className="sub">Chưa có người ký nào. Thêm người ký để chọn nhanh khi duyệt.</p>}
        {items && items.length > 0 && (
          <div className="scroll-table">
          <table>
            <thead><tr><th>#</th><th>Chức danh</th><th>Họ tên</th><th>Thao tác</th></tr></thead>
            <tbody>{items.map((s, i) => (
              <tr key={s.id}>
                <td>{i + 1}</td>
                <td style={{ whiteSpace: 'pre-line' }}>{s.title}</td>
                <td>{s.name}</td>
                <td className="row" style={{ gap: 12 }}>
                  <button className="link" onClick={() => setAction({ kind: 'edit', item: s })}>Sửa</button>
                  <button className="link danger" onClick={() => setAction({ kind: 'remove', item: s })}>Ngừng dùng</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
          </div>
        )}
      </div>
      {action?.kind === 'edit' && <SignerForm item={action.item} onClose={() => setAction(null)} onDone={done} />}
      {action?.kind === 'remove' && <RemoveDialog item={action.item} onClose={() => setAction(null)} onDone={done} />}
    </>
  );
}

function SignerForm({ item, onClose, onDone }: { item: SignerRow | null; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(item?.title ?? '');
  const [name, setName] = useState(item?.name ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (item) await api('PATCH', `/admin/budget/signers/${item.id}`, { title, name });
      else await api('POST', '/admin/budget/signers', { title, name });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được.');
      setBusy(false);
    }
  }
  return (
    <Dialog title={item ? 'Sửa người ký' : 'Thêm người ký'} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <div className="error" role="alert">{error}</div>}
        <label className="field">
          <span>Chức danh (tối đa 3 dòng)</span>
          <textarea rows={2} required minLength={2} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={'TM. BTV ĐOÀN TRƯỜNG\nBÍ THƯ'} />
        </label>
        <label className="field">
          <span>Họ tên</span>
          <input required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function RemoveDialog({ item, onClose, onDone }: { item: SignerRow; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    setError('');
    try {
      await api('POST', `/admin/budget/signers/${item.id}/deactivate`);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không thực hiện được.');
      setBusy(false);
    }
  }
  return (
    <Dialog title="Ngừng dùng người ký" onClose={onClose}>
      {error && <div className="error" role="alert">{error}</div>}
      <p><b>{item.name}</b> ({item.title.replace(/\n/g, ' ')}) sẽ không còn được chọn sẵn cho các phiếu duyệt sau. Phiếu đã duyệt vẫn giữ nguyên tên này.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn danger" disabled={busy} onClick={remove}>{busy ? 'Đang xử lý…' : 'Ngừng dùng'}</button>
      </div>
    </Dialog>
  );
}
