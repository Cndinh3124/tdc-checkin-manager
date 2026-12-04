// Danh muc nguoi ky tren phieu de nghi chi. Chi Doan truong them / sua / ngung dung; khong xoa cung (active = false).
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { assertSchoolAdmin } from './budget-common';
import { CreateSignerDto, UpdateSignerDto } from './dto/budget.dto';

export interface Signer { title: string; name: string }
export interface SignerDto extends Signer { id: string; sortOrder: number }

const toDto = (r: any): SignerDto => ({ id: r.id, title: r.title, name: r.name, sortOrder: Number(r.sort_order) });

@Injectable()
export class ExpenseSignersService {
  constructor(@InjectDataSource() private readonly ds: DataSource, private readonly audit: AuditService) {}

  async list(actor: CurrentUser): Promise<{ items: SignerDto[] }> {
    assertSchoolAdmin(actor);
    const rows = await this.ds.query('SELECT id, title, name, sort_order FROM expense_signers WHERE active = 1 ORDER BY sort_order, created_at, id');
    return { items: rows.map(toDto) };
  }

  // ban chup danh muc hien tai (dung khi duyet ma khong chon nguoi ky, hoac phieu cu chua co ban chup)
  async snapshot(m: EntityManager = this.ds.manager): Promise<Signer[]> {
    const rows = await m.query('SELECT title, name FROM expense_signers WHERE active = 1 ORDER BY sort_order, created_at, id');
    return rows.map((r: any) => ({ title: r.title, name: r.name }));
  }

  async create(actor: CurrentUser, dto: CreateSignerDto): Promise<SignerDto> {
    assertSchoolAdmin(actor);
    const id = randomUUID();
    // xep cuoi danh sach; trung thu tu (hai nguoi them cung luc) thi xep tiep theo thoi gian tao
    const [{ next }] = await this.ds.query('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM expense_signers');
    await this.ds.query('INSERT INTO expense_signers (id, title, name, sort_order, created_by) VALUES (?, ?, ?, ?, ?)', [id, dto.title, dto.name, Number(next), actor.id]);
    const created = await this.get(id);
    await this.audit.log(actor, 'EXPENSE_SIGNER_CREATE', 'expense_signer', id, { after: { title: dto.title, name: dto.name } });
    return created;
  }

  async update(actor: CurrentUser, id: string, dto: UpdateSignerDto): Promise<SignerDto> {
    assertSchoolAdmin(actor);
    if (dto.title === undefined && dto.name === undefined) throw Err.bad('NOTHING_TO_UPDATE', 'Không có nội dung nào để cập nhật.');
    const before = await this.get(id);
    const res = await this.ds.query('UPDATE expense_signers SET title = ?, name = ? WHERE id = ? AND active = 1', [dto.title ?? before.title, dto.name ?? before.name, id]);
    if (Number(res?.affectedRows ?? 0) === 0) throw Err.notFound('người ký');
    const after = await this.get(id);
    await this.audit.log(actor, 'EXPENSE_SIGNER_UPDATE', 'expense_signer', id, { before: { title: before.title, name: before.name }, after: { title: after.title, name: after.name } });
    return after;
  }

  // ngung dung: khong hien o danh muc nua; phieu da duyet giu nguyen ban chup nen khong bi doi
  async deactivate(actor: CurrentUser, id: string): Promise<{ ok: true }> {
    assertSchoolAdmin(actor);
    const before = await this.get(id);
    await this.ds.query('UPDATE expense_signers SET active = 0 WHERE id = ?', [id]);
    await this.audit.log(actor, 'EXPENSE_SIGNER_DEACTIVATE', 'expense_signer', id, { before: { title: before.title, name: before.name } });
    return { ok: true };
  }

  private async get(id: string): Promise<SignerDto> {
    const rows = await this.ds.query('SELECT id, title, name, sort_order FROM expense_signers WHERE id = ? AND active = 1', [id]);
    if (rows.length === 0) throw Err.notFound('người ký');
    return toDto(rows[0]);
  }
}
