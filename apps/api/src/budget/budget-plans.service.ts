// Du tru kinh phi nam hoc (noi dung - so tien - don vi). Doan truong nhap / sua / huy; khoa chi xem du tru cua don vi minh.
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { UnitScopeService } from '../common/unit-scope.service';
import { assertSchoolAdmin, assertUnitExists, assertYearOpen, unitFilter } from './budget-common';
import { CreatePlanDto, PlanQuery, UpdatePlanDto } from './dto/budget.dto';

export interface PlanDto {
  id: string; academicYearId: string; unit: { id: string; name: string }; content: string; amount: number;
  approvedAmount: number; pendingAmount: number; remaining: number; createdAt: Date;
}

const toDto = (r: any): PlanDto => ({
  id: r.id, academicYearId: r.academic_year_id, unit: { id: r.unit_id, name: r.unit_name }, content: r.content,
  amount: Number(r.amount), approvedAmount: Number(r.approved), pendingAmount: Number(r.pending),
  remaining: Number(r.amount) - Number(r.approved), createdAt: r.created_at,
});

const SELECT = `SELECT p.id, p.academic_year_id, p.unit_id, u.name unit_name, p.content, p.amount, p.created_at,
  COALESCE((SELECT SUM(e.amount) FROM expense_requests e WHERE e.plan_id = p.id AND e.status = 'APPROVED'), 0) approved,
  COALESCE((SELECT SUM(e.amount) FROM expense_requests e WHERE e.plan_id = p.id AND e.status = 'PENDING'), 0) pending
  FROM budget_plans p JOIN units u ON u.id = p.unit_id WHERE p.voided_at IS NULL`;

@Injectable()
export class BudgetPlansService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
    private readonly audit: AuditService,
  ) {}

  async list(actor: CurrentUser, q: PlanQuery): Promise<{ items: PlanDto[]; total: number }> {
    let ids = await this.scope.visibleUnitIds(actor);
    if (q.unitId) {
      await this.scope.assertCanAccessUnit(actor, q.unitId);
      ids = [q.unitId];
    }
    const f = unitFilter('p.unit_id', ids);
    const rows = await this.ds.query(`${SELECT} AND p.academic_year_id = ?${f.sql} ORDER BY u.name, p.created_at LIMIT 500`, [q.academicYearId, ...f.params]);
    const items = rows.map(toDto);
    return { items, total: items.length };
  }

  async get(actor: CurrentUser, id: string): Promise<PlanDto> {
    const rows = await this.ds.query(`${SELECT} AND p.id = ?`, [id]);
    if (rows.length === 0) throw Err.notFound('dòng dự trù');
    await this.scope.assertCanAccessUnit(actor, rows[0].unit_id);
    return toDto(rows[0]);
  }

  async create(actor: CurrentUser, dto: CreatePlanDto): Promise<PlanDto> {
    assertSchoolAdmin(actor);
    await assertYearOpen(this.ds.manager, dto.academicYearId);
    await assertUnitExists(this.ds.manager, dto.unitId);
    const id = randomUUID();
    await this.ds.query('INSERT INTO budget_plans (id, academic_year_id, unit_id, content, amount, created_by) VALUES (?, ?, ?, ?, ?, ?)',
      [id, dto.academicYearId, dto.unitId, dto.content, dto.amount, actor.id]);
    await this.audit.log(actor, 'BUDGET_PLAN_CREATE', 'budget_plan', id, { after: { unitId: dto.unitId, content: dto.content, amount: dto.amount } });
    return this.get(actor, id);
  }

  async update(actor: CurrentUser, id: string, dto: UpdatePlanDto): Promise<PlanDto> {
    assertSchoolAdmin(actor);
    if (dto.content === undefined && dto.amount === undefined) throw Err.bad('NOTHING_TO_UPDATE', 'Không có nội dung nào để cập nhật.');
    const before = await this.get(actor, id);
    await assertYearOpen(this.ds.manager, before.academicYearId);
    await this.ds.query('UPDATE budget_plans SET content = ?, amount = ? WHERE id = ?', [dto.content ?? before.content, dto.amount ?? before.amount, id]);
    const after = await this.get(actor, id);
    await this.audit.log(actor, 'BUDGET_PLAN_UPDATE', 'budget_plan', id, {
      before: { content: before.content, amount: before.amount }, after: { content: after.content, amount: after.amount },
    });
    return after;
  }

  // huy dong du tru (khong xoa cung); con de nghi chi dang cho / da duyet thi khong huy duoc
  async void(actor: CurrentUser, id: string, reason: string): Promise<{ ok: true }> {
    assertSchoolAdmin(actor);
    const before = await this.get(actor, id);
    await this.ds.transaction(async (m) => {
      await assertYearOpen(m, before.academicYearId);
      await m.query('SELECT id FROM budget_plans WHERE id = ? FOR UPDATE', [id]);
      const used = await m.query("SELECT COUNT(*) c FROM expense_requests WHERE plan_id = ? AND status IN ('PENDING','APPROVED')", [id]);
      if (Number(used[0].c) > 0) throw Err.conflict('PLAN_IN_USE', 'Dòng dự trù đang có đề nghị chi chờ duyệt hoặc đã duyệt, không thể hủy.');
      await m.query('UPDATE budget_plans SET voided_at = ?, void_reason = ? WHERE id = ?', [new Date(), reason, id]);
    });
    await this.audit.log(actor, 'BUDGET_PLAN_VOID', 'budget_plan', id, { before: { content: before.content, amount: before.amount }, reason });
    return { ok: true };
  }
}
