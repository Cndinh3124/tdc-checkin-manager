// Chi ngoai ke hoach: cac lenh chi DA DUYET ma khong co du tru hoac vuot so tien du tru. Ghi nhan toan bo so tien cua lenh.
import { useEffect, useState } from 'react';
import { api, ApiError, download, Expense, Page, qs } from '../../api';
import { Pagination } from '../../components/Pagination';
import { dmy, OUT_OF_PLAN_LABEL, vnd, vnDay } from '../../format';
import { NO_YEAR, useYears, YearSelect } from './YearPicker';

const PAGE_SIZE = 20;

export function BudgetOutOfPlan() {
  const { years, yearId, setYearId } = useYears();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<(Page<Expense> & { totalAmount: number }) | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!yearId) return;
    api<Page<Expense> & { totalAmount: number }>('GET', `/admin/budget/expenses${qs({ academicYearId: yearId, outOfPlan: 'true', page, limit: PAGE_SIZE })}`)
      .then((d) => { setData(d); setError(''); })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được danh sách.'));
  }, [yearId, page]);

  async function exportDocx(e: Expense) {
    try {
      await download(`/admin/budget/expenses/${e.id}/export.docx`, `de-nghi-chi-${e.code}.docx`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xuất được tệp.');
    }
  }

  return (
    <>
      <h1>Chi ngoài kế hoạch</h1>
      <p className="sub">Các lệnh chi đã duyệt nhưng không có dự trù hoặc vượt số tiền dự trù. Mỗi lệnh được ghi nhận toàn bộ số tiền.</p>
      {years && years.length === 0 && NO_YEAR}
      {years && years.length > 0 && <div className="toolbar"><YearSelect years={years} value={yearId} onChange={(id) => { setYearId(id); setPage(1); }} /></div>}
      {error && <div className="error" role="alert">{error}</div>}
      {data && (
        <div className="stats" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
          <div className="stat"><b style={data.total > 0 ? { color: 'var(--err-fg)' } : undefined}>{vnd(data.totalAmount)}</b><span>Tổng số tiền chi ngoài kế hoạch</span></div>
          <div className="stat"><b>{data.total}</b><span>Số lệnh chi</span></div>
        </div>
      )}
      <div className="card tablewrap">
        {!data && !error && <p>Đang tải…</p>}
        {data && data.items.length === 0 && <p className="sub">Chưa có khoản chi ngoài kế hoạch nào.</p>}
        {data && data.items.length > 0 && (
          <div className="scroll-table">
          <table>
            <thead><tr><th>Mã</th><th>Đơn vị</th><th>Nội dung chi</th><th>Người đề nghị</th><th style={{ textAlign: 'right' }}>Số tiền</th><th>Lý do</th><th>Ngày duyệt</th><th /></tr></thead>
            <tbody>{data.items.map((e) => (
              <tr key={e.id}>
                <td className="mono">{e.code}</td>
                <td>{e.unit.name}</td>
                <td>{e.content}{e.plan && <small className="hint">Dự trù: {e.plan.content} ({vnd(e.plan.amount)})</small>}</td>
                <td>{e.requesterName}</td>
                <td className="mono" style={{ textAlign: 'right' }}>{vnd(e.amount)}</td>
                <td><span className="flag">{e.outOfPlan ? OUT_OF_PLAN_LABEL[e.outOfPlan] : ''}</span></td>
                <td>{e.approvedAt ? dmy(vnDay(Date.parse(e.approvedAt))) : ''}</td>
                <td><button className="link" onClick={() => exportDocx(e)}>Xuất Word</button></td>
              </tr>
            ))}</tbody>
          </table>
          </div>
        )}
        {data && <Pagination page={page} total={data.total} limit={PAGE_SIZE} onPage={setPage} />}
      </div>
    </>
  );
}
