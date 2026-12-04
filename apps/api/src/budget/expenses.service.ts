// De nghi chi: lap (lien ket du tru), sua khi cho duyet, duyet (chi Doan truong), huy. Chi ngoai ke hoach chot luc duyet.
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { Page } from '../common/dto/pagination.dto';
import { UnitScopeService } from '../common/unit-scope.service';
import { assertSchoolAdmin, assertUnitExists, assertYearOpen, unitFilter } from './budget-common';
import { classifyExpense } from './budget-rules';
import { ExpenseStatus, OutOfPlan } from './budget.entities';
import { CreateExpenseDto, ExpenseQuery, SignerInputDto, UpdateExpenseDto } from './dto/budget.dto';
import { ExpenseSignersService, Signer } from './expense-signers.service';

export interface ExpenseDto {
  id: string; no: number; code: string; academicYearId: string; unit: { id: string; name: string };
  plan: { id: string; content: string; amount: number } | null;
  content: string; amount: number; requesterName: string; status: ExpenseStatus;
  outOfPlan: OutOfPlan | null; // da chot luc duyet
  warning: OutOfPlan | null;   // cho duyet: tinh tam theo so lieu hien tai; da duyet: bang outOfPlan
  approvedAt: Date | null; approvedByName: string | null; cancelReason: string | null; createdAt: Date;
  signers: Signer[] | null; // nguoi ky in tren phieu (ban chup); null = chua chon, in theo danh muc hien tai
}

export const expenseCode = (no: number) => `ĐNC-${String(no).padStart(4, '0')}`;

const SELECT = `SELECT e.id, e.no, e.academic_year_id, e.unit_id, u.name unit_name, e.plan_id, p.content plan_content, p.amount plan_amount,
  p.voided_at plan_voided_at, e.content, e.amount, e.requester_name, e.status, e.out_of_plan, e.approved_at, au.full_name approved_by_name,
  e.cancel_reason, e.created_at, e.signers,
  COALESCE((SELECT SUM(x.amount) FROM expense_requests x WHERE x.plan_id = e.plan_id AND x.status = 'APPROVED' AND x.id <> e.id), 0) approved_others
  FROM expense_requests e JOIN units u ON u.id = e.unit_id
  LEFT JOIN budget_plans p ON p.id = e.plan_id LEFT JOIN admin_users au ON au.id = e.approved_by`;

// cot JSON: mysql2 tra ve doi tuong, MariaDB tra ve chuoi
function parseSigners(v: unknown): Signer[] | null {
  if (v === null || v === undefined) return null;
  const a = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(a) ? a.map((x) => ({ title: String(x.title), name: String(x.name) })) : null;
}

export function toExpenseDto(r: any): ExpenseDto {
  const planLive = r.plan_id && !r.plan_voided_at;
  const warning: OutOfPlan | null = r.status === 'PENDING'
    ? classifyExpense(planLive ? { amount: Number(r.plan_amount) } : null, Number(r.approved_others), Number(r.amount))
    : r.status === 'APPROVED' ? r.out_of_plan : null;
  return {
    id: r.id, no: Number(r.no), code: expenseCode(Number(r.no)), academicYearId: r.academic_year_id,
    unit: { id: r.unit_id, name: r.unit_name },
    plan: r.plan_id ? { id: r.plan_id, content: r.plan_content, amount: Number(r.plan_amount) } : null,
    content: r.content, amount: Number(r.amount), requesterName: r.requester_name, status: r.status,
    outOfPlan: r.out_of_plan, warning, approvedAt: r.approved_at, approvedByName: r.approved_by_name,
    cancelReason: r.cancel_reason, createdAt: r.created_at, signers: parseSigners(r.signers),
  };
}

const view = (e: ExpenseDto) => ({ unitId: e.unit.id, planId: e.plan?.id ?? null, content: e.content, amount: e.amount, requesterName: e.requesterName, status: e.status });

@Injectable()
export class ExpensesService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
    private readonly audit: AuditService,
    private readonly signers: ExpenseSignersService,
  ) {}

  async list(actor: CurrentUser, q: ExpenseQuery): Promise<Page<ExpenseDto> & { totalAmount: number }> {
    let ids = await this.scope.visibleUnitIds(actor);
    if (q.unitId) {
      await this.scope.assertCanAccessUnit(actor, q.unitId);
      ids = [q.unitId];
    }
    const f = unitFilter('e.unit_id', ids);
    let where = ` WHERE e.academic_year_id = ?${f.sql}`;
    const params: unknown[] = [q.academicYearId, ...f.params];
    if (q.outOfPlan) where += " AND e.status = 'APPROVED' AND e.out_of_plan IS NOT NULL";
    if (q.status) { where += ' AND e.status = ?'; params.push(q.status); }
    const agg = await this.ds.query(`SELECT COUNT(*) c, COALESCE(SUM(e.amount), 0) s FROM expense_requests e${where}`, params);
    const rows = await this.ds.query(`${SELECT}${where} ORDER BY e.no DESC LIMIT ? OFFSET ?`, [...params, q.limit, (q.page - 1) * q.limit]);
    return { items: rows.map(toExpenseDto), total: Number(agg[0].c), page: q.page, limit: q.limit, totalAmount: Number(agg[0].s) };
  }

  // [BM] ngoai pham vi don vi tra 404 (khong lo su ton tai)
  async get(actor: CurrentUser, id: string, m: EntityManager = this.ds.manager): Promise<ExpenseDto> {
    const rows = await m.query(`${SELECT} WHERE e.id = ?`, [id]);
    if (rows.length === 0) throw Err.notFound('đề nghị chi');
    await this.scope.assertCanAccessUnit(actor, rows[0].unit_id);
    return toExpenseDto(rows[0]);
  }

  async create(actor: CurrentUser, dto: CreateExpenseDto): Promise<ExpenseDto> {
    const unitId = dto.unitId ?? actor.unitId;
    await this.scope.assertCanAccessUnit(actor, unitId);
    await assertYearOpen(this.ds.manager, dto.academicYearId);
    await assertUnitExists(this.ds.manager, unitId);
    if (dto.planId) await this.assertPlanFits(this.ds.manager, dto.planId, dto.academicYearId, unitId);
    const id = randomUUID();
    await this.ds.query(
      'INSERT INTO expense_requests (id, academic_year_id, unit_id, plan_id, content, amount, requester_name, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, dto.academicYearId, unitId, dto.planId ?? null, dto.content, dto.amount, dto.requesterName, actor.id],
    );
    const created = await this.get(actor, id);
    await this.audit.log(actor, 'EXPENSE_CREATE', 'expense_request', id, { after: view(created) });
    return created;
  }

  // chi sua khi dang cho duyet
  async update(actor: CurrentUser, id: string, dto: UpdateExpenseDto): Promise<ExpenseDto> {
    const before = await this.get(actor, id);
    if (before.status !== 'PENDING') throw Err.conflict('NOT_PENDING', 'Chỉ sửa được đề nghị đang chờ duyệt.');
    if (Object.values(dto).every((v) => v === undefined)) throw Err.bad('NOTHING_TO_UPDATE', 'Không có nội dung nào để cập nhật.');
    await assertYearOpen(this.ds.manager, before.academicYearId);
    const planId = dto.planId === undefined ? (before.plan?.id ?? null) : dto.planId;
    if (planId) await this.assertPlanFits(this.ds.manager, planId, before.academicYearId, before.unit.id);
    const res = await this.ds.query('UPDATE expense_requests SET plan_id = ?, content = ?, amount = ?, requester_name = ? WHERE id = ? AND status = ?', [
      planId, dto.content ?? before.content, dto.amount ?? before.amount, dto.requesterName ?? before.requesterName, id, 'PENDING',
    ]);
    if (Number(res?.affectedRows ?? 0) === 0) throw Err.conflict('NOT_PENDING', 'Chỉ sửa được đề nghị đang chờ duyệt.');
    const after = await this.get(actor, id);
    await this.audit.log(actor, 'EXPENSE_UPDATE', 'expense_request', id, { before: view(before), after: view(after) });
    return after;
  }

  // [NV] duyet: khoa dong du tru de cong don dung khi nhieu lenh duyet cung luc; chot nhan chi ngoai ke hoach
  async approve(actor: CurrentUser, id: string, chosen?: SignerInputDto[]): Promise<ExpenseDto> {
    assertSchoolAdmin(actor);
    await this.get(actor, id);
    const flag = await this.ds.transaction(async (m) => {
      const [e] = await m.query('SELECT academic_year_id, plan_id, amount, status FROM expense_requests WHERE id = ? FOR UPDATE', [id]);
      if (e.status !== 'PENDING') throw Err.conflict('NOT_PENDING', 'Đề nghị này không còn ở trạng thái chờ duyệt.');
      // [BM] khoa dong du tru TRUOC moi lenh doc thuong (assertYearOpen, SUM): lenh doc thuong dau tien tao anh chup du lieu
      // cua giao dich; neu tao truoc khi lay khoa thi lenh duyet thu hai cong don bang so lieu cu va ca hai cung lot duoi han muc.
      const [p] = e.plan_id ? await m.query('SELECT amount, voided_at FROM budget_plans WHERE id = ? FOR UPDATE', [e.plan_id]) : [];
      await assertYearOpen(m, e.academic_year_id);
      let plan: { amount: number } | null = null;
      let approvedSoFar = 0;
      if (p && !p.voided_at) {
        plan = { amount: Number(p.amount) };
        const [s] = await m.query("SELECT COALESCE(SUM(amount), 0) s FROM expense_requests WHERE plan_id = ? AND status = 'APPROVED'", [e.plan_id]);
        approvedSoFar = Number(s.s);
      }
      const result = classifyExpense(plan, approvedSoFar, Number(e.amount));
      // chot nguoi ky luc duyet: lay theo lua chon, khong chon thi lay danh muc hien tai
      const signers = chosen ?? (await this.signers.snapshot(m));
      await m.query("UPDATE expense_requests SET status = 'APPROVED', approved_by = ?, approved_at = ?, out_of_plan = ?, signers = ? WHERE id = ?", [actor.id, new Date(), result, signers.length > 0 ? JSON.stringify(signers) : null, id]);
      return result;
    });
    const after = await this.get(actor, id);
    await this.audit.log(actor, 'EXPENSE_APPROVE', 'expense_request', id, { after: { amount: after.amount, outOfPlan: flag, signers: after.signers } });
    return after;
  }

  // doi nguoi ky tren phieu (cho duyet hoac da duyet, de in lai khi co nguoi nghi / vang mat). Chi Doan truong.
  async setSigners(actor: CurrentUser, id: string, signers: SignerInputDto[]): Promise<ExpenseDto> {
    assertSchoolAdmin(actor);
    const before = await this.get(actor, id);
    if (before.status === 'CANCELLED') throw Err.conflict('ALREADY_CANCELLED', 'Đề nghị đã hủy, không đổi người ký được.');
    await assertYearOpen(this.ds.manager, before.academicYearId);
    const clean = signers.map((s) => ({ title: s.title, name: s.name }));
    const res = await this.ds.query("UPDATE expense_requests SET signers = ? WHERE id = ? AND status <> 'CANCELLED'", [JSON.stringify(clean), id]);
    if (Number(res?.affectedRows ?? 0) === 0) throw Err.conflict('STATUS_CHANGED', 'Trạng thái đề nghị vừa thay đổi, vui lòng tải lại.');
    const after = await this.get(actor, id);
    await this.audit.log(actor, 'EXPENSE_SIGNERS_SET', 'expense_request', id, { before: { signers: before.signers }, after: { signers: clean } });
    return after;
  }

  // cho duyet: nguoi trong pham vi huy duoc; da duyet: chi Doan truong, bat buoc ly do
  async cancel(actor: CurrentUser, id: string, reason: string): Promise<ExpenseDto> {
    const before = await this.get(actor, id);
    if (before.status === 'CANCELLED') throw Err.conflict('ALREADY_CANCELLED', 'Đề nghị này đã được hủy.');
    if (before.status === 'APPROVED') assertSchoolAdmin(actor);
    await assertYearOpen(this.ds.manager, before.academicYearId);
    const res = await this.ds.query("UPDATE expense_requests SET status = 'CANCELLED', cancel_reason = ?, cancelled_at = ? WHERE id = ? AND status = ?", [reason, new Date(), id, before.status]);
    if (Number(res?.affectedRows ?? 0) === 0) throw Err.conflict('STATUS_CHANGED', 'Trạng thái đề nghị vừa thay đổi, vui lòng tải lại.');
    const after = await this.get(actor, id);
    await this.audit.log(actor, 'EXPENSE_CANCEL', 'expense_request', id, { before: view(before), after: { status: 'CANCELLED' }, reason });
    return after;
  }

  // du tru phai con hieu luc, cung nam hoc va cung don vi voi de nghi chi
  private async assertPlanFits(m: EntityManager, planId: string, yearId: string, unitId: string): Promise<void> {
    const rows = await m.query('SELECT academic_year_id, unit_id, voided_at FROM budget_plans WHERE id = ?', [planId]);
    const p = rows[0];
    if (!p || p.voided_at || p.academic_year_id !== yearId || p.unit_id !== unitId) {
      throw Err.bad('PLAN_MISMATCH', 'Dòng dự trù không tồn tại hoặc không thuộc năm học và đơn vị của đề nghị này.');
    }
  }
}
