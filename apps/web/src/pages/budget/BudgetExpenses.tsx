// Duyet de nghi chi: lap de nghi (noi dung chi, tong tien chi, nguoi de nghi, lien ket du tru), nut Duyet, xuat file Word de in.
// Lenh chi khong co du tru hoac vuot so tien du tru van duyet duoc nhung bi gan canh bao va ghi vao "Chi ngoai ke hoach".
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, BudgetPlan, download, Expense, Page, qs, Signer, Unit } from '../../api';
import { useAuth } from '../../auth';
import { Dialog } from '../../components/Dialog';
import { Pagination } from '../../components/Pagination';
import { ReasonDialog } from '../../components/ReasonDialog';
import { dmy, EXPENSE_STATUS, OUT_OF_PLAN_LABEL, vnd, vnDay } from '../../format';
import { ExpenseWarning } from './ExpenseWarning';
import { SignerPicker, useSignerCatalog } from './SignerPicker';
import { NO_YEAR, useYears, YearSelect } from './YearPicker';

const PAGE_SIZE = 20;
type Action = { kind: 'edit'; item: Expense | null } | { kind: 'approve' | 'cancel' | 'signers'; item: Expense };
type Listing = Page<Expense> & { totalAmount: number };

export function BudgetExpenses() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SCHOOL_ADMIN';
  const { years, yearId, setYearId } = useYears();
  const [units, setUnits] = useState<Unit[]>([]);
  const [status, setStatus] = useState('PENDING');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Listing | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    api<Page<Unit>>('GET', '/admin/units?limit=100').then((p) => setUnits(p.items.filter((u) => u.isActive !== false))).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!yearId) return;
    try {
      setData(await api<Listing>('GET', `/admin/budget/expenses${qs({ academicYearId: yearId, status, page, limit: PAGE_SIZE })}`));
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được danh sách.');
    }
  }, [yearId, status, page]);
  useEffect(() => { load(); }, [load]);
  const done = () => { setAction(null); load(); };

  const locked = years?.find((y) => y.id === yearId)?.locked ?? false;

  async function exportDocx(e: Expense) {
    setBusyId(e.id);
    try {
      await download(`/admin/budget/expenses/${e.id}/export.docx`, `de-nghi-chi-${e.code}.docx`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xuất được tệp.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1>Đề nghị chi</h1>
          <p className="sub">{isAdmin ? 'Duyệt đề nghị chi và xuất file Word để in.' : 'Lập đề nghị chi cho đơn vị của bạn; Đoàn trường sẽ duyệt.'} Lệnh chi không có dự trù hoặc vượt số tiền dự trù vẫn duyệt được nhưng bị cảnh báo và ghi vào “Chi ngoài kế hoạch”.</p>
        </div>
        {yearId && <button className="btn primary" disabled={locked} onClick={() => setAction({ kind: 'edit', item: null })}>+ Lập đề nghị chi</button>}
      </div>
      {years && years.length === 0 && NO_YEAR}
      {years && years.length > 0 && (
        <div className="toolbar">
          <YearSelect years={years} value={yearId} onChange={(id) => { setYearId(id); setPage(1); }} />
          <label>Trạng thái{' '}
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Tất cả</option>
              <option value="PENDING">Chờ duyệt</option>
              <option value="APPROVED">Đã duyệt</option>
              <option value="CANCELLED">Đã hủy</option>
            </select>
          </label>
        </div>
      )}
      {locked && <div className="notice">Năm học đã khóa sổ, không lập hay duyệt được đề nghị chi.</div>}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="card tablewrap">
        {!data && !error && <p>Đang tải…</p>}
        {data && data.items.length === 0 && <p className="sub">Không có đề nghị chi nào.</p>}
        {data && data.items.length > 0 && (
          <div className="scroll-table">
          <table>
            <thead><tr><th>Mã</th><th>Đơn vị</th><th>Nội dung chi</th><th>Người đề nghị</th><th style={{ textAlign: 'right' }}>Tổng tiền chi</th><th>Dự trù</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>{data.items.map((e) => {
              const [label, tone] = EXPENSE_STATUS[e.status];
              return (
                <tr key={e.id}>
                  <td className="mono">{e.code}</td>
                  <td>{e.unit.name}</td>
                  <td>{e.content}</td>
                  <td>{e.requesterName}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{vnd(e.amount)}</td>
                  <td>{e.plan ? <span title={`Dự trù ${vnd(e.plan.amount)}`}>{e.plan.content}</span> : <span className="sub">—</span>} <ExpenseWarning e={e} /></td>
                  <td><span className={`badge ${tone}`}>{label}</span>{e.status === 'APPROVED' && e.approvedAt && <small className="hint">{dmy(vnDay(Date.parse(e.approvedAt)))}</small>}</td>
                  <td className="row" style={{ gap: 12 }}>
                    {e.status === 'PENDING' && isAdmin && <button className="btn primary" disabled={locked} onClick={() => setAction({ kind: 'approve', item: e })}>Duyệt</button>}
                    {e.status === 'PENDING' && <button className="link" disabled={locked} onClick={() => setAction({ kind: 'edit', item: e })}>Sửa</button>}
                    {e.status === 'APPROVED' && isAdmin && <button className="link" disabled={locked} onClick={() => setAction({ kind: 'signers', item: e })}>Người ký</button>}
                    {e.status === 'APPROVED' && <button className="link" disabled={busyId === e.id} onClick={() => exportDocx(e)}>Xuất Word</button>}
                    {(e.status === 'PENDING' || (e.status === 'APPROVED' && isAdmin)) && <button className="link danger" disabled={locked} onClick={() => setAction({ kind: 'cancel', item: e })}>Hủy</button>}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
          </div>
        )}
        {data && <Pagination page={page} total={data.total} limit={PAGE_SIZE} onPage={setPage} />}
      </div>
      {action?.kind === 'edit' && <ExpenseForm yearId={yearId} units={units} item={action.item} onClose={() => setAction(null)} onDone={done} />}
      {action?.kind === 'approve' && <ApproveDialog item={action.item} onClose={() => setAction(null)} onDone={done} />}
      {action?.kind === 'signers' && <SignersDialog item={action.item} onClose={() => setAction(null)} onDone={done} />}
      {action?.kind === 'cancel' && (
        <ReasonDialog title={`Hủy đề nghị ${action.item.code}`} confirmText="Hủy đề nghị" danger onClose={() => setAction(null)}
          extra={<p>{action.item.content} ({vnd(action.item.amount)}){action.item.status === 'APPROVED' ? '. Đề nghị đã duyệt: số tiền sẽ được trả lại vào phần còn lại.' : ''}</p>}
          onSubmit={async (reason) => { await api('POST', `/admin/budget/expenses/${action.item.id}/cancel`, { reason }); done(); }} />
      )}
    </>
  );
}

function ApproveDialog({ item, onClose, onDone }: { item: Expense; onClose: () => void; onDone: () => void }) {
  const { catalog, failed } = useSignerCatalog();
  const [signers, setSigners] = useState<Signer[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // chon san theo danh muc nguoi ky; Doan truong them / bot cho tung phieu
  useEffect(() => { if (catalog && signers === null) setSigners(catalog.map(({ title, name }) => ({ title, name }))); }, [catalog, signers]);
  async function approve(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('POST', `/admin/budget/expenses/${item.id}/approve`, signers ? { signers } : {});
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không duyệt được.');
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Duyệt đề nghị ${item.code}`} onClose={onClose}>
      <form onSubmit={approve}>
        {error && <div className="error" role="alert">{error}</div>}
        <p><b>{item.content}</b><br />{item.unit.name} · {item.requesterName} · <b>{vnd(item.amount)}</b></p>
        {item.warning && (
          <div className="proxy-alert" role="alert">
            Cảnh báo: {OUT_OF_PLAN_LABEL[item.warning]}. Duyệt xong, toàn bộ {vnd(item.amount)} sẽ được ghi vào “Chi ngoài kế hoạch”.
          </div>
        )}
        {signers && catalog && <SignerPicker value={signers} onChange={setSigners} catalog={catalog} />}
        {!signers && !failed && <p className="sub">Đang tải danh sách người ký…</p>}
        {failed && <div className="notice">Không tải được danh sách người ký; phiếu sẽ dùng danh sách hiện tại của hệ thống. Có thể đổi người ký sau khi duyệt.</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Đóng</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Đang duyệt…' : 'Duyệt'}</button>
        </div>
      </form>
    </Dialog>
  );
}

// doi nguoi ky cua phieu da duyet (co nguoi nghi / vang mat) roi xuat Word lai
function SignersDialog({ item, onClose, onDone }: { item: Expense; onClose: () => void; onDone: () => void }) {
  const { catalog, failed } = useSignerCatalog();
  const [signers, setSigners] = useState<Signer[] | null>(item.signers);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // phieu cu chua chot nguoi ky: bat dau tu danh muc hien tai
  useEffect(() => { if (catalog && signers === null) setSigners(catalog.map(({ title, name }) => ({ title, name }))); }, [catalog, signers]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!signers) return;
    setBusy(true);
    setError('');
    try {
      await api('PUT', `/admin/budget/expenses/${item.id}/signers`, { signers });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được.');
      setBusy(false);
    }
  }
  return (
    <Dialog title={`Người ký phiếu ${item.code}`} onClose={onClose}>
      <form onSubmit={save}>
        {error && <div className="error" role="alert">{error}</div>}
        <p className="sub">Đổi xong, bấm “Xuất Word” để in lại phiếu với người ký mới.</p>
        {signers && catalog && <SignerPicker value={signers} onChange={setSigners} catalog={catalog} />}
        {!signers && !failed && <p className="sub">Đang tải…</p>}
        {failed && !signers && <div className="error" role="alert">Không tải được danh sách người ký.</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={busy || !signers}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function ExpenseForm({ yearId, units, item, onClose, onDone }: { yearId: string; units: Unit[]; item: Expense | null; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const [unitId, setUnitId] = useState(item?.unit.id ?? user?.unitId ?? units[0]?.id ?? '');
  const [plans, setPlans] = useState<BudgetPlan[]>([]);
  const [planId, setPlanId] = useState(item?.plan?.id ?? '');
  const [content, setContent] = useState(item?.content ?? '');
  const [amount, setAmount] = useState(item ? String(item.amount) : '');
  const [requester, setRequester] = useState(item?.requesterName ?? user?.fullName ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!unitId) return;
    api<{ items: BudgetPlan[] }>('GET', `/admin/budget/plans${qs({ academicYearId: yearId, unitId })}`).then((r) => setPlans(r.items)).catch(() => setPlans([]));
  }, [yearId, unitId]);

  const plan = plans.find((p) => p.id === planId);
  const n = Number(amount);
  const warn = n > 0 ? (!plan ? 'NO_PLAN' : n > plan.remaining ? 'OVER_AMOUNT' : null) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (item) await api('PATCH', `/admin/budget/expenses/${item.id}`, { planId: planId || null, content, amount: n, requesterName: requester });
      else await api('POST', '/admin/budget/expenses', { academicYearId: yearId, unitId, planId: planId || null, content, amount: n, requesterName: requester });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được.');
      setBusy(false);
    }
  }

  return (
    <Dialog title={item ? `Sửa đề nghị ${item.code}` : 'Lập đề nghị chi'} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <div className="error" role="alert">{error}</div>}
        <label className="field">
          <span>Đơn vị</span>
          <select value={unitId} disabled={item !== null} onChange={(e) => { setUnitId(e.target.value); setPlanId(''); }} required>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Liên kết dự trù</span>
          <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">— Không có dự trù (chi ngoài kế hoạch) —</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.content} · còn {vnd(p.remaining)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Nội dung chi</span>
          <textarea rows={3} required minLength={3} maxLength={500} value={content} onChange={(e) => setContent(e.target.value)} />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Tổng tiền chi (đồng)</span>
            <input type="number" required min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
            {n > 0 && <small className="hint">{vnd(n)}</small>}
          </label>
          <label className="field">
            <span>Người đề nghị</span>
            <input required minLength={2} maxLength={150} value={requester} onChange={(e) => setRequester(e.target.value)} />
          </label>
        </div>
        {warn && <div className="notice" role="status">Cảnh báo: {OUT_OF_PLAN_LABEL[warn]}. Khi duyệt, lệnh chi này sẽ được ghi vào “Chi ngoài kế hoạch”.</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>
  );
}
