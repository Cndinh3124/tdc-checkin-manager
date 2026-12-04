// Ham dung chung cua module Doan - Hoi phi: kiem tra quyen, nam hoc khoa so, loc theo pham vi don vi
import { EntityManager } from 'typeorm';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';

// [BM] ngoai @Roles o controller, service kiem tra lai (phong thu theo chieu sau)
export function assertSchoolAdmin(actor: CurrentUser): void {
  if (actor.role !== 'SCHOOL_ADMIN') throw Err.forbidden();
}

// nam hoc phai ton tai va chua khoa so thi moi ghi duoc
export async function assertYearOpen(m: EntityManager, yearId: string): Promise<void> {
  const rows: Array<{ locked_at: Date | null }> = await m.query('SELECT locked_at FROM academic_years WHERE id = ?', [yearId]);
  if (rows.length === 0) throw Err.notFound('năm học');
  if (rows[0].locked_at) throw Err.conflict('YEAR_LOCKED', 'Năm học đã khóa sổ, mở lại trước khi sửa.');
}

export async function assertUnitExists(m: EntityManager, unitId: string): Promise<void> {
  const rows = await m.query('SELECT id FROM units WHERE id = ?', [unitId]);
  if (rows.length === 0) throw Err.notFound('đơn vị');
}

// ids = null: khong gioi han. Tra ve doan SQL + tham so; danh sach rong thi khong khop dong nao
export function unitFilter(column: string, ids: string[] | null): { sql: string; params: string[] } {
  if (ids === null) return { sql: '', params: [] };
  if (ids.length === 0) return { sql: ' AND 1 = 0', params: [] };
  return { sql: ` AND ${column} IN (${ids.map(() => '?').join(',')})`, params: ids };
}
