// Du tru kinh phi nam hoc: noi dung - so tien - don vi. Doan truong nhap / sua / huy; khoa xem du tru cua don vi minh.
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError, BudgetPlan, Page, qs, Unit } from '../../api';
import { useAuth } from '../../auth';
import { Dialog } from '../../components/Dialog';
import { ReasonDialog } from '../../components/ReasonDialog';
import { vnd } from '../../format';
import { NO_YEAR, useYears, YearSelect } from './YearPicker';

type Action = { kind: 'edit'; plan: BudgetPlan | null } | { kind: 'void'; plan: BudgetPlan };

export function BudgetPlans() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SCHOOL_ADMIN';
  const { years, yearId, setYearId } = useYears();
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitId, setUnitId] = useState('');
  const [items, setItems] = useState<BudgetPlan[] | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Page<Unit>>('GET', '/admin/units?limit=100').then((p) => setUnits(p.items.filter((u) => u.isActive !== false))).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    if (!yearId) return;
    try {
      setItems((await api<{ items: BudgetPlan[] }>('GET', `/admin/budget/plans${qs({ academicYearId: yearId, unitId })}`)).items);
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được dự trù.');
    }
  }, [yearId, unitId]);
  useEffect(() => { load(); }, [load]);
  const done = () => { setAction(null); load(); };

  const locked = years?.find((y) => y.id === yearId)?.locked ?? false;
  const total = items?.reduce((s, p) => s + p.amount, 0) ?? 0;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1>Dự trù kinh phí năm học</h1>
          <p className="sub">{isAdmin ? 'Nhập nội dung, số tiền và đơn vị (cấp trường hoặc khoa). Đề nghị chi sẽ liên kết với từng dòng dự trù.' : 'Dự trù của đơn vị bạn do Đoàn trường nhập. Bạn chỉ xem được.'}</p>
        </div>
        {isAdmin && yearId && <button className="btn primary" disabled={locked} onClick={() => setAction({ kind: 'edit', plan: null })}>+ Thêm dự trù</button>}
      </div>
      {years && years.length === 0 && NO_YEAR}
      {years && years.length > 0 && (
        <div className="toolbar">
          <YearSelect years={years} value={yearId} onChange={setYearId} />
          {units.length > 1 && (
            <label>Đơn vị{' '}
              <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                <option value="">Tất cả</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {locked && <div className="notice">Năm học đã khóa sổ, không sửa được dự trù.</div>}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="card tablewrap">
        {!items && !error && <p>Đang tải…</p>}
        {items && items.length === 0 && <p className="sub">Chưa có dòng dự trù nào.</p>}
        {items && items.length > 0 && (
          <div className="scroll-table">
          <table>
            <thead><tr><th>Đơn vị</th><th>Nội dung</th><th style={{ textAlign: 'right' }}>Số tiền dự trù</th><th style={{ textAlign: 'right' }}>Đã chi</th><th style={{ textAlign: 'right' }}>Còn lại</th>{isAdmin && <th>Thao tác</th>}</tr></thead>
            <tbody>{items.map((p) => (
              <tr key={p.id}>
                <td>{p.unit.name}</td>
                <td>{p.content}</td>
                <td className="mono" style={{ textAlign: 'right' }}>{vnd(p.amount)}</td>
                <td className="mono" style={{ textAlign: 'right' }}>{vnd(p.approvedAmount)}</td>
                <td className="mono" style={{ textAlign: 'right', color: p.remaining < 0 ? 'var(--err-fg)' : undefined }}>{vnd(p.remaining)}</td>
                {isAdmin && (
                  <td className="row" style={{ gap: 12 }}>
                    <button className="link" disabled={locked} onClick={() => setAction({ kind: 'edit', plan: p })}>Sửa</button>
                    <button className="link danger" disabled={locked} onClick={() => setAction({ kind: 'void', plan: p })}>Hủy</button>
                  </td>
                )}
              </tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={2}><b>Tổng dự trù</b></td><td className="mono" style={{ textAlign: 'right' }}><b>{vnd(total)}</b></td><td colSpan={isAdmin ? 3 : 2} /></tr></tfoot>
          </table>
          </div>
        )}
      </div>
      {action?.kind === 'edit' && <PlanForm yearId={yearId} units={units} plan={action.plan} defaultUnit={unitId} onClose={() => setAction(null)} onDone={done} />}
      {action?.kind === 'void' && (
        <ReasonDialog title="Hủy dòng dự trù" confirmText="Hủy dòng dự trù" danger onClose={() => setAction(null)}
          extra={<p>{action.plan.unit.name}: {action.plan.content} ({vnd(action.plan.amount)})</p>}
          onSubmit={async (reason) => { await api('POST', `/admin/budget/plans/${action.plan.id}/void`, { reason }); done(); }} />
      )}
    </>
  );
}

function PlanForm({ yearId, units, plan, defaultUnit, onClose, onDone }: { yearId: string; units: Unit[]; plan: BudgetPlan | null; defaultUnit: string; onClose: () => void; onDone: () => void }) {
  const [unitId, setUnitId] = useState(plan?.unit.id ?? (defaultUnit || units[0]?.id || ''));
  const [content, setContent] = useState(plan?.content ?? '');
  const [amount, setAmount] = useState(plan ? String(plan.amount) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (plan) await api('PATCH', `/admin/budget/plans/${plan.id}`, { content, amount: Number(amount) });
      else await api('POST', '/admin/budget/plans', { academicYearId: yearId, unitId, content, amount: Number(amount) });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được.');
      setBusy(false);
    }
  }

  return (
    <Dialog title={plan ? 'Sửa dòng dự trù' : 'Thêm dòng dự trù'} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <div className="error" role="alert">{error}</div>}
        <label className="field">
          <span>Đơn vị</span>
          <select value={unitId} disabled={plan !== null} onChange={(e) => setUnitId(e.target.value)} required>
            {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Nội dung</span>
          <textarea rows={3} required minLength={3} maxLength={500} autoFocus value={content} onChange={(e) => setContent(e.target.value)} />
        </label>
        <label className="field">
          <span>Số tiền (đồng)</span>
          <input type="number" required min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
          {Number(amount) > 0 && <small className="hint">{vnd(Number(amount))}</small>}
        </label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>
  );
}
