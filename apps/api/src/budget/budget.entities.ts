// Bang du tru kinh phi nam hoc va de nghi chi - tinh nang Doan - Hoi phi.
// So tien: dong VND nguyen, bigint doc ra chuoi nen doi sang so.
import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

const MONEY = { to: (v: number) => v, from: (v: string | number | null) => (v === null ? null : Number(v)) };

export type ExpenseStatus = 'PENDING' | 'APPROVED' | 'CANCELLED';
export type OutOfPlan = 'NO_PLAN' | 'OVER_AMOUNT';

@Index('IDX_budget_plans_year_unit', ['academicYearId', 'unitId'])
@Entity('budget_plans')
export class BudgetPlan {
  @PrimaryColumn({ type: 'char', length: 36 })
  id: string;

  @Column({ name: 'academic_year_id', type: 'char', length: 36 })
  academicYearId: string;

  @Column({ name: 'unit_id', type: 'varchar', length: 36 })
  unitId: string;

  @Column({ type: 'varchar', length: 500 })
  content: string;

  @Column({ type: 'bigint', unsigned: true, transformer: MONEY })
  amount: number;

  @Column({ name: 'voided_at', type: 'datetime', precision: 3, nullable: true })
  voidedAt: Date | null;

  @Column({ name: 'void_reason', type: 'varchar', length: 500, nullable: true })
  voidReason: string | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 6 })
  updatedAt: Date;
}

@Index('IDX_expense_requests_year_unit', ['academicYearId', 'unitId', 'status'])
@Index('IDX_expense_requests_plan', ['planId', 'status'])
@Entity('expense_requests')
export class ExpenseRequest {
  @PrimaryColumn({ type: 'char', length: 36 })
  id: string;

  // so thu tu hien thi (DNC-0001): DB tu tang, khong ghi tu code
  @Index('UQ_expense_requests_no', { unique: true })
  @Column({ type: 'bigint', unsigned: true, insert: false, update: false, transformer: MONEY })
  no: number;

  @Column({ name: 'academic_year_id', type: 'char', length: 36 })
  academicYearId: string;

  @Column({ name: 'unit_id', type: 'varchar', length: 36 })
  unitId: string;

  @Column({ name: 'plan_id', type: 'char', length: 36, nullable: true })
  planId: string | null;

  @Column({ type: 'varchar', length: 500 })
  content: string;

  @Column({ type: 'bigint', unsigned: true, transformer: MONEY })
  amount: number;

  @Column({ name: 'requester_name', type: 'varchar', length: 150 })
  requesterName: string;

  @Column({ type: 'varchar', length: 12, default: 'PENDING' })
  status: ExpenseStatus;

  // [NV] chot luc duyet: NO_PLAN = khong co du tru, OVER_AMOUNT = cong don vuot so tien du tru
  @Column({ name: 'out_of_plan', type: 'varchar', length: 12, nullable: true })
  outOfPlan: OutOfPlan | null;

  @Column({ name: 'approved_by', type: 'varchar', length: 36, nullable: true })
  approvedBy: string | null;

  @Column({ name: 'approved_at', type: 'datetime', precision: 3, nullable: true })
  approvedAt: Date | null;

  // ban chup nguoi ky tren phieu [{ title, name }]; null = phieu cu, lay danh muc hien tai
  @Column({ type: 'json', nullable: true })
  signers: Array<{ title: string; name: string }> | null;

  @Column({ name: 'cancel_reason', type: 'varchar', length: 500, nullable: true })
  cancelReason: string | null;

  @Column({ name: 'cancelled_at', type: 'datetime', precision: 3, nullable: true })
  cancelledAt: Date | null;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 6 })
  updatedAt: Date;
}

// Danh muc nguoi ky tren phieu de nghi chi. Doan truong them / sua / ngung dung (active = false), khong xoa cung.
@Index('IDX_expense_signers_active', ['active', 'sortOrder'])
@Entity('expense_signers')
export class ExpenseSigner {
  @PrimaryColumn({ type: 'char', length: 36 })
  id: string;

  // chuc danh, co the 2 dong (xuong dong bang \n), vi du "TM. BTV ĐOÀN TRƯỜNG" + "BÍ THƯ"
  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'tinyint', width: 1, default: 1, transformer: { to: (v: boolean) => (v ? 1 : 0), from: (v: number) => v === 1 } })
  active: boolean;

  @Column({ name: 'created_by', type: 'varchar', length: 36, nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 6 })
  updatedAt: Date;
}
