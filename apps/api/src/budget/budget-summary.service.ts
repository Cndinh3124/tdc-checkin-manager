// Tong ket Doan - Hoi phi: tong du tru, da chi, con lai, ty le (bieu do tron) va theo don vi.
// Da chi = moi lenh chi DA DUYET (ke ca chi ngoai ke hoach, tinh ca so tien cua lenh).
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { UnitScopeService } from '../common/unit-scope.service';
import { unitFilter } from './budget-common';
import { SummaryQuery } from './dto/budget.dto';

export interface BudgetSummary {
  academicYearId: string;
  total: number;            // tong du tru con hieu luc
  spent: number;            // tong da chi (da duyet)
  remaining: number;        // am = da chi vuot tong du tru
  percentSpent: number | null; // spent / total, null khi chua co du tru
  spentInPlan: number;
  outOfPlan: { count: number; total: number };
  pending: { count: number; total: number };
  byUnit: Array<{ unitId: string; unitName: string; total: number; spent: number }>;
}

@Injectable()
export class BudgetSummaryService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly scope: UnitScopeService) {}

  async summary(actor: CurrentUser, q: SummaryQuery): Promise<BudgetSummary> {
    const year = await this.ds.query('SELECT id FROM academic_years WHERE id = ?', [q.academicYearId]);
    if (year.length === 0) throw Err.notFound('năm học');
    let ids = await this.scope.visibleUnitIds(actor);
    if (q.unitId) {
      await this.scope.assertCanAccessUnit(actor, q.unitId);
      ids = [q.unitId];
    }
    const fp = unitFilter('unit_id', ids);
    const plans: Array<{ unit_id: string; total: string }> = await this.ds.query(
      `SELECT unit_id, SUM(amount) total FROM budget_plans WHERE academic_year_id = ? AND voided_at IS NULL${fp.sql} GROUP BY unit_id`, [q.academicYearId, ...fp.params]);
    const exps: Array<{ unit_id: string; status: string; oop: number; s: string; c: string }> = await this.ds.query(
      `SELECT unit_id, status, (out_of_plan IS NOT NULL) oop, SUM(amount) s, COUNT(*) c FROM expense_requests
       WHERE academic_year_id = ? AND status IN ('PENDING','APPROVED')${fp.sql} GROUP BY unit_id, status, oop`, [q.academicYearId, ...fp.params]);

    const per = new Map<string, { total: number; spent: number }>();
    const slot = (u: string) => per.get(u) ?? (per.set(u, { total: 0, spent: 0 }), per.get(u)!);
    let total = 0, spent = 0, spentInPlan = 0;
    const outOfPlan = { count: 0, total: 0 };
    const pending = { count: 0, total: 0 };
    for (const p of plans) { slot(p.unit_id).total += Number(p.total); total += Number(p.total); }
    for (const e of exps) {
      const s = Number(e.s), c = Number(e.c);
      if (e.status === 'PENDING') { pending.count += c; pending.total += s; continue; }
      slot(e.unit_id).spent += s;
      spent += s;
      if (Number(e.oop) === 1) { outOfPlan.count += c; outOfPlan.total += s; } else spentInPlan += s;
    }
    const names = per.size === 0 ? [] : await this.ds.query(`SELECT id, name FROM units WHERE id IN (${[...per.keys()].map(() => '?').join(',')})`, [...per.keys()]);
    const nameOf = new Map<string, string>(names.map((n: { id: string; name: string }) => [n.id, n.name]));
    const byUnit = [...per.entries()]
      .map(([unitId, v]) => ({ unitId, unitName: nameOf.get(unitId) ?? '', ...v }))
      .sort((a, b) => a.unitName.localeCompare(b.unitName, 'vi'));
    return { academicYearId: q.academicYearId, total, spent, remaining: total - spent, percentSpent: total > 0 ? spent / total : null, spentInPlan, outOfPlan, pending, byUnit };
  }
}
