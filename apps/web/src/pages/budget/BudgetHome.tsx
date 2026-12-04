// Trang chu "DOAN - HOI PHI": tong du tru, da su dung, con lai, bieu do tron ty le da chi, chi ngoai ke hoach, theo don vi.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, BudgetSummary, Page, qs, Unit } from '../../api';
import { PieChart } from '../../components/PieChart';
import { vnd } from '../../format';
import { NO_YEAR, useYears, YearSelect } from './YearPicker';

export function BudgetHome() {
  const { years, yearId, setYearId } = useYears();
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitId, setUnitId] = useState('');
  const [data, setData] = useState<BudgetSummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Page<Unit>>('GET', '/admin/units?limit=100').then((p) => setUnits(p.items.filter((u) => u.isActive !== false))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!yearId) return;
    setData(null);
    api<BudgetSummary>('GET', `/admin/budget/summary${qs({ academicYearId: yearId, unitId })}`)
      .then((d) => { setData(d); setError(''); })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được số liệu.'));
  }, [yearId, unitId]);

  const over = data !== null && data.remaining < 0;
  const maxUnit = Math.max(1, ...(data?.byUnit.map((u) => Math.max(u.total, u.spent)) ?? [1]));

  return (
    <>
      <h1>ĐOÀN - HỘI PHÍ</h1>
      <p className="sub">Tổng kết kinh phí theo năm học. “Đã sử dụng” là tổng các đề nghị chi đã duyệt, kể cả chi ngoài kế hoạch.</p>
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
      {error && <div className="error" role="alert">{error}</div>}
      {!data && !error && years && years.length > 0 && <p>Đang tải…</p>}
      {data && (
        <>
          {data.pending.count > 0 && (
            <div className="notice" role="status">
              Có <b>{data.pending.count}</b> đề nghị chi đang chờ duyệt ({vnd(data.pending.total)}). <Link to="/doan-hoi-phi/de-nghi-chi">Xem đề nghị chi</Link>
            </div>
          )}
          <div className="stats">
            <div className="stat"><b>{vnd(data.total)}</b><span>Tổng dự trù</span></div>
            <div className="stat"><b>{vnd(data.spent)}</b><span>Tổng tiền đã sử dụng</span></div>
            <div className="stat"><b style={over ? { color: 'var(--err-fg)' } : undefined}>{vnd(data.remaining)}</b><span>{over ? 'Vượt tổng dự trù' : 'Tổng tiền còn lại'}</span></div>
            <div className="stat">
              <b style={data.outOfPlan.count > 0 ? { color: 'var(--err-fg)' } : undefined}>{vnd(data.outOfPlan.total)}</b>
              <span>Chi ngoài kế hoạch ({data.outOfPlan.count} lệnh) · <Link to="/doan-hoi-phi/ngoai-ke-hoach">xem</Link></span>
            </div>
          </div>
          <div className="cols2">
            <div className="card">
              <h2>Tổng đã chi / Tổng tiền</h2>
              <PieChart ratio={data.percentSpent} label={data.percentSpent === null ? 'Chưa có dự trù' : `Đã chi ${vnd(data.spent)} trên tổng ${vnd(data.total)}`} />
              <p className="sub" style={{ textAlign: 'center', margin: '10px 0 0' }}>
                {data.percentSpent === null ? 'Chưa có dự trù cho năm học này.' : `${vnd(data.spent)} / ${vnd(data.total)}`}
              </p>
            </div>
            <div className="card">
              <h2>Theo đơn vị</h2>
              {data.byUnit.length === 0 && <p className="sub">Chưa có số liệu.</p>}
              {data.byUnit.map((u) => (
                <div key={u.unitId} style={{ marginBottom: 12 }} title={`${u.unitName}: đã chi ${vnd(u.spent)} / dự trù ${vnd(u.total)}`}>
                  <div className="row" style={{ justifyContent: 'space-between', fontSize: 14 }}>
                    <span>{u.unitName}</span>
                    <b className="mono" style={u.spent > u.total ? { color: 'var(--err-fg)' } : undefined}>{vnd(u.spent)} / {vnd(u.total)}</b>
                  </div>
                  <div className="hbar-track" aria-hidden="true">
                    <span style={{ width: `${(Math.min(u.spent, u.total) / maxUnit) * 100}%`, background: u.spent > u.total ? '#d96666' : undefined }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
