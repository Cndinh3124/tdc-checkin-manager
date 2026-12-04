// Nhan canh bao chi ngoai ke hoach (khong co du tru / vuot so tien du tru)
import { Expense } from '../../api';
import { OUT_OF_PLAN_LABEL } from '../../format';

export function ExpenseWarning({ e }: { e: Pick<Expense, 'warning'> }) {
  return e.warning ? <span className="flag" title="Sẽ được ghi vào Chi ngoài kế hoạch khi duyệt">{OUT_OF_PLAN_LABEL[e.warning]}</span> : null;
}
