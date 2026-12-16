// Ho so dien tu sinh vien xet danh hieu (CN 1): tim kiem, them, sua, anh chan dung, dang ky nhieu danh hieu / nam hoc.
// Ho so dung lai qua cac dot xet (mot MSSV = mot ho so); moi lan dang ky chup lai lop + don vi tai thoi diem do.
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/current-user';
import { Page } from '../common/dto/pagination.dto';
import { Err, isDuplicateError } from '../common/errors';
import { escapeLike } from '../common/sql';
import { UnitScopeService } from '../common/unit-scope.service';
import { PublicLookupService } from '../public/public-lookup.service';
import { HonorApplication, HonorProfile, HonorTitle } from './entities';
import { HonorFilesService, UploadedImage } from './honor-files.service';
import {
  CreateHonorProfileDto, HonorApplicationItemDto, HonorProfileDto, HonorProfileListQuery, HonorReferenceDto,
  HonorTitleItemDto, HonorTitleListQuery, MssvCheckResultDto, UpdateHonorProfileDto,
} from './honor-profiles.dto';

export type { UploadedImage };

const DUP_MSG = 'MSSV này đã có hồ sơ. Hãy mở hồ sơ đó để dùng lại thay vì tạo mới.';

@Injectable()
export class HonorProfilesService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
    private readonly lookup: PublicLookupService,
    private readonly audit: AuditService,
    private readonly files: HonorFilesService,
  ) {}

  // [BM] quan ly khoa chi thay ho so thuoc don vi trong pham vi
  async list(actor: CurrentUser, q: HonorProfileListQuery): Promise<Page<HonorProfileDto>> {
    const ids = await this.scope.visibleUnitIds(actor);
    const where: string[] = ['1=1'];
    const args: unknown[] = [];
    if (ids) {
      where.push(`p.faculty_unit_id IN (${ids.map(() => '?').join(',') || "''"})`);
      args.push(...ids);
    }
    if (q.facultyUnitId) {
      where.push('p.faculty_unit_id = ?');
      args.push(q.facultyUnitId);
    }
    if (q.className) {
      where.push('p.class_name LIKE ?');
      args.push(`%${escapeLike(q.className)}%`);
    }
    if (q.q) {
      where.push('(p.mssv LIKE ? OR p.full_name LIKE ?)');
      args.push(`%${escapeLike(q.q.toUpperCase())}%`, `%${escapeLike(q.q)}%`);
    }
    if (q.academicYearId) {
      where.push('EXISTS (SELECT 1 FROM honor_applications a JOIN honor_titles t ON t.id = a.title_id WHERE a.profile_id = p.id AND t.academic_year_id = ?)');
      args.push(q.academicYearId);
    }
    const cond = where.join(' AND ');
    const [{ n }] = await this.ds.query(`SELECT COUNT(*) AS n FROM honor_profiles p WHERE ${cond}`, args);
    const rows = await this.ds.query(
      `${PROFILE_SELECT} WHERE ${cond} ORDER BY p.full_name, p.mssv LIMIT ? OFFSET ?`,
      [...args, q.limit, (q.page - 1) * q.limit],
    );
    return { items: rows.map(toDto), total: Number(n), page: q.page, limit: q.limit };
  }

  async get(actor: CurrentUser, id: string): Promise<{ profile: HonorProfileDto; applications: HonorApplicationItemDto[] }> {
    const profile = await this.findInScope(actor, id);
    return { profile, applications: await this.applications(id) };
  }

  // [NV] kiem tra MSSV truoc khi them: dung dinh dang "Mau MSSV" trong Cau hinh, da co ho so chua, goi y tu du lieu diem danh
  async checkMssv(actor: CurrentUser, raw: string): Promise<MssvCheckResultDto> {
    const mssv = await this.lookup.validMssv(raw);
    const [row] = await this.ds.query(`${PROFILE_SELECT} WHERE p.mssv = ?`, [mssv]);
    if (row) {
      const visible = await this.scope.canAccessUnit(actor, row.facultyId);
      return { mssv, existing: visible ? toDto(row) : null, existsElsewhere: !visible, suggestion: null };
    }
    const [s] = await this.ds.query(
      `SELECT s.full_name_latest AS fullName, s.faculty_unit_id AS facultyUnitId
         FROM students s WHERE s.mssv = ? AND s.merged_into IS NULL`,
      [mssv],
    );
    let suggestion: MssvCheckResultDto['suggestion'] = null;
    if (s) {
      const unitOk = s.facultyUnitId && (await this.scope.canAccessUnit(actor, s.facultyUnitId));
      suggestion = { fullName: s.fullName, facultyUnitId: unitOk ? s.facultyUnitId : null };
    }
    return { mssv, existing: null, existsElsewhere: false, suggestion };
  }

  async create(actor: CurrentUser, dto: CreateHonorProfileDto): Promise<HonorProfileDto> {
    const mssv = await this.lookup.validMssv(dto.mssv);
    await this.assertUnit(actor, dto.facultyUnitId);
    const id = randomUUID();
    try {
      await this.ds.getRepository(HonorProfile).insert({
        id, mssv, fullName: dto.fullName, className: dto.className, facultyUnitId: dto.facultyUnitId,
        phone: dto.phone ?? null, email: dto.email ?? null, portraitFileId: null, createdBy: actor.id,
      });
    } catch (e) {
      if (isDuplicateError(e)) throw Err.conflict('HONOR_PROFILE_EXISTS', DUP_MSG);
      throw e;
    }
    const after = {
      mssv, fullName: dto.fullName, className: dto.className, facultyUnitId: dto.facultyUnitId,
      phone: dto.phone ?? null, email: dto.email ?? null,
    };
    await this.audit.log(actor, 'HONOR_PROFILE_CREATE', 'honor_profile', id, { after });
    return this.findInScope(actor, id);
  }

  async update(actor: CurrentUser, id: string, dto: UpdateHonorProfileDto): Promise<HonorProfileDto> {
    if (EDITABLE.every((k) => dto[k] === undefined)) {
      throw Err.bad('NO_CHANGES', 'Không có thông tin nào thay đổi.');
    }
    return this.ds.transaction(async (m) => {
      const p = await m.getRepository(HonorProfile).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p || !(await this.scope.canAccessUnit(actor, p.facultyUnitId))) throw Err.notFound('hồ sơ');
      const before = snapshot(p);
      if (dto.mssv !== undefined) p.mssv = await this.lookup.validMssv(dto.mssv);
      if (dto.facultyUnitId !== undefined && dto.facultyUnitId !== p.facultyUnitId) {
        await this.assertUnit(actor, dto.facultyUnitId); // [BM] khong chuyen ho so sang don vi ngoai pham vi
        p.facultyUnitId = dto.facultyUnitId;
      }
      if (dto.fullName !== undefined) p.fullName = dto.fullName;
      if (dto.className !== undefined) p.className = dto.className;
      // null = xoa thong tin lien he
      if (dto.phone !== undefined) p.phone = dto.phone;
      if (dto.email !== undefined) p.email = dto.email;
      const after = snapshot(p);
      try {
        await m.getRepository(HonorProfile).update(id, after);
      } catch (e) {
        if (isDuplicateError(e)) throw Err.conflict('HONOR_PROFILE_EXISTS', 'MSSV này đã thuộc một hồ sơ khác.');
        throw e;
      }
      await this.audit.log(actor, 'HONOR_PROFILE_UPDATE', 'honor_profile', id, { before, after });
      const [row] = await m.query(`${PROFILE_SELECT} WHERE p.id = ?`, [id]);
      return toDto(row);
    });
  }

  // anh chan dung: web da nen (WebP <= 500KB, bo EXIF); HonorFilesService kiem magic bytes + dung luong
  async setPortrait(actor: CurrentUser, id: string, file: UploadedImage | undefined): Promise<HonorProfileDto> {
    this.files.validate(file); // loi dinh dang / dung luong bao truoc khi khoa dong
    return this.ds.transaction(async (m) => {
      const p = await m.getRepository(HonorProfile).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p || !(await this.scope.canAccessUnit(actor, p.facultyUnitId))) throw Err.notFound('hồ sơ');
      const stored = await this.files.store(m, actor, file, `profiles/${p.mssv}`);
      const old = p.portraitFileId;
      await m.getRepository(HonorProfile).update(id, { portraitFileId: stored.id });
      await this.files.deleteIfUnused(m, old);
      await this.audit.log(actor, 'HONOR_PROFILE_PORTRAIT', 'honor_profile', id, {
        before: { fileId: old }, after: { mssv: p.mssv, fileId: stored.id, mime: stored.mime, sizeBytes: stored.sizeBytes },
      });
      const [row] = await m.query(`${PROFILE_SELECT} WHERE p.id = ?`, [id]);
      return toDto(row);
    });
  }

  async getPortrait(actor: CurrentUser, id: string): Promise<{ mime: string; data: Buffer }> {
    const p = await this.ds.getRepository(HonorProfile).findOne({ where: { id } });
    if (!p || !p.portraitFileId || !(await this.scope.canAccessUnit(actor, p.facultyUnitId))) throw Err.notFound('ảnh');
    return this.files.read(p.portraitFileId);
  }

  // [NV] du lieu tham chieu CHI DOC tu he thong diem danh hien co (khong ghi vao students / attendances):
  // luot tham gia da duyet + DRL, co bat thuong (canh bao gian lan) cua cac luot diem danh theo MSSV.
  // Tinh ca MSSV da gop vao MSSV nay (students.merged_into), bo luot da huy (voided_at).
  async reference(actor: CurrentUser, id: string): Promise<HonorReferenceDto> {
    const profile = await this.findInScope(actor, id);
    const mssv = profile.mssv;
    const MINE = '(a.mssv = ? OR a.mssv IN (SELECT m.mssv FROM students m WHERE m.merged_into = ?))';
    const [s] = await this.ds.query(
      `SELECT s.full_name_latest AS fullName, s.faculty_unit_id AS facultyUnitId, s.first_seen_at AS firstSeenAt,
              s.merged_into AS mergedInto
         FROM students s WHERE s.mssv = ?`,
      [mssv],
    );
    const [sum] = await this.ds.query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(a.review_status = 'APPROVED'), 0) AS approved,
              COALESCE(SUM(a.review_status = 'PENDING'), 0) AS pending,
              COALESCE(SUM(a.review_status = 'REJECTED'), 0) AS rejected,
              COALESCE(SUM(CASE WHEN a.review_status = 'APPROVED' THEN a.drl_awarded END), 0) AS drl
         FROM attendances a WHERE a.voided_at IS NULL AND ${MINE}`,
      [mssv, mssv],
    );
    const approved = await this.ds.query(
      `SELECT a.id AS attendanceId, e.id AS eventId, e.title AS eventTitle, e.start_at AS eventStartAt,
              a.checkin_at AS checkinAt, a.drl_awarded AS drlAwarded
         FROM attendances a JOIN events e ON e.id = a.event_id
        WHERE a.voided_at IS NULL AND a.review_status = 'APPROVED' AND ${MINE}
        ORDER BY a.checkin_at DESC LIMIT 100`,
      [mssv, mssv],
    );
    const flags = await this.ds.query(
      `SELECT f.code, COUNT(*) AS n, MAX(f.created_at) AS lastAt
         FROM attendance_flags f JOIN attendances a ON a.id = f.attendance_id
        WHERE a.voided_at IS NULL AND ${MINE}
        GROUP BY f.code ORDER BY n DESC, f.code`,
      [mssv, mssv],
    );
    const [{ n: flagged }] = await this.ds.query(
      `SELECT COUNT(DISTINCT a.id) AS n FROM attendances a JOIN attendance_flags f ON f.attendance_id = a.id
        WHERE a.voided_at IS NULL AND ${MINE}`,
      [mssv, mssv],
    );
    return {
      mssv,
      student: s
        ? { fullName: s.fullName, facultyUnitId: s.facultyUnitId, firstSeenAt: s.firstSeenAt, mergedInto: s.mergedInto }
        : null,
      attendance: {
        total: Number(sum.total), approved: Number(sum.approved), pending: Number(sum.pending),
        rejected: Number(sum.rejected), approvedDrl: Number(sum.drl),
      },
      approvedAttendances: approved.map((r: any) => ({
        attendanceId: r.attendanceId, eventId: r.eventId, eventTitle: r.eventTitle, eventStartAt: r.eventStartAt,
        checkinAt: r.checkinAt, drlAwarded: r.drlAwarded === null ? null : Number(r.drlAwarded),
      })),
      flags: {
        flaggedAttendances: Number(flagged),
        byCode: flags.map((r: any) => ({ code: r.code, count: Number(r.n), lastAt: r.lastAt })),
      },
    };
  }

  // danh hieu de chon khi dang ky (theo nam hoc)
  async titles(q: HonorTitleListQuery): Promise<HonorTitleItemDto[]> {
    const rows = await this.ds.query(
      `SELECT t.id, t.code, t.name, t.submission_open_at AS openAt, t.submission_close_at AS closeAt, t.locked_at AS lockedAt,
              y.id AS yearId, y.name AS yearName
         FROM honor_titles t JOIN academic_years y ON y.id = t.academic_year_id
        ${q.academicYearId ? 'WHERE t.academic_year_id = ?' : ''}
        ORDER BY y.start_date DESC, t.code`,
      q.academicYearId ? [q.academicYearId] : [],
    );
    const now = Date.now();
    return rows.map((r: any) => ({
      id: r.id, code: r.code, name: r.name, academicYear: { id: r.yearId, name: r.yearName },
      submissionOpenAt: r.openAt, submissionCloseAt: r.closeAt, locked: r.lockedAt !== null,
      open: r.lockedAt === null && (!r.openAt || new Date(r.openAt).getTime() <= now) && (!r.closeAt || new Date(r.closeAt).getTime() >= now),
    }));
  }

  // [NV] mot sinh vien dang ky duoc nhieu danh hieu trong cung nam hoc; moi danh hieu chi mot lan
  async register(actor: CurrentUser, id: string, titleId: string): Promise<HonorApplicationItemDto[]> {
    await this.ds.transaction(async (m) => {
      const p = await m.getRepository(HonorProfile).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!p || !(await this.scope.canAccessUnit(actor, p.facultyUnitId))) throw Err.notFound('hồ sơ');
      const t = await m.getRepository(HonorTitle).findOne({ where: { id: titleId } });
      if (!t) throw Err.notFound('danh hiệu');
      if (t.lockedAt) throw Err.conflict('HONOR_TITLE_LOCKED', 'Danh hiệu này đã chốt kết quả, không đăng ký thêm được.');
      const appId = randomUUID();
      try {
        await m.getRepository(HonorApplication).insert({
          id: appId, profileId: p.id, titleId: t.id, facultyUnitId: p.facultyUnitId, className: p.className,
          status: 'DRAFT', createdBy: actor.id,
        });
      } catch (e) {
        if (isDuplicateError(e)) throw Err.conflict('HONOR_ALREADY_REGISTERED', 'Sinh viên đã đăng ký danh hiệu này.');
        throw e;
      }
      await this.audit.log(actor, 'HONOR_APPLICATION_CREATE', 'honor_application', appId, {
        after: { mssv: p.mssv, titleId: t.id, titleCode: t.code },
      });
    });
    return this.applications(id);
  }

  // chi huy duoc ban dang ky con nhap (chua nop xet)
  async unregister(actor: CurrentUser, id: string, appId: string): Promise<HonorApplicationItemDto[]> {
    await this.ds.transaction(async (m) => {
      const a = await m.getRepository(HonorApplication).findOne({ where: { id: appId, profileId: id }, lock: { mode: 'pessimistic_write' } });
      if (!a || !(await this.scope.canAccessUnit(actor, a.facultyUnitId))) throw Err.notFound('đăng ký');
      if (a.status !== 'DRAFT') throw Err.conflict('HONOR_APPLICATION_NOT_DRAFT', 'Chỉ hủy được đăng ký chưa nộp xét.');
      const [{ n }] = await m.query('SELECT COUNT(*) AS n FROM honor_criterion_entries WHERE application_id = ?', [appId]);
      if (Number(n) > 0) throw Err.conflict('HONOR_APPLICATION_HAS_DATA', 'Đăng ký đã có minh chứng, không hủy được.');
      await m.getRepository(HonorApplication).delete(appId);
      await this.audit.log(actor, 'HONOR_APPLICATION_DELETE', 'honor_application', appId, { before: { profileId: id, titleId: a.titleId } });
    });
    return this.applications(id);
  }

  private async applications(profileId: string): Promise<HonorApplicationItemDto[]> {
    const rows = await this.ds.query(
      `SELECT a.id, a.status, a.class_name AS className, a.created_at AS createdAt,
              t.id AS titleId, t.code AS titleCode, t.name AS titleName, y.id AS yearId, y.name AS yearName
         FROM honor_applications a JOIN honor_titles t ON t.id = a.title_id JOIN academic_years y ON y.id = t.academic_year_id
        WHERE a.profile_id = ? ORDER BY y.start_date DESC, t.code`,
      [profileId],
    );
    return rows.map((r: any) => ({
      id: r.id, status: r.status, className: r.className, createdAt: r.createdAt,
      title: { id: r.titleId, code: r.titleCode, name: r.titleName }, academicYear: { id: r.yearId, name: r.yearName },
    }));
  }

  private async findInScope(actor: CurrentUser, id: string): Promise<HonorProfileDto> {
    const [row] = await this.ds.query(`${PROFILE_SELECT} WHERE p.id = ?`, [id]);
    if (!row || !(await this.scope.canAccessUnit(actor, row.facultyId))) throw Err.notFound('hồ sơ');
    return toDto(row);
  }

  private async assertUnit(actor: CurrentUser, unitId: string): Promise<void> {
    await this.scope.assertCanAccessUnit(actor, unitId);
    await this.lookup.assertFaculty(unitId);
  }
}

const PROFILE_SELECT = `SELECT p.id, p.mssv, p.full_name AS fullName, p.class_name AS className,
       p.phone, p.email, p.portrait_file_id IS NOT NULL AS hasPortrait, p.created_at AS createdAt, p.updated_at AS updatedAt,
       u.id AS facultyId, u.name AS facultyName, u.code AS facultyCode,
       (SELECT COUNT(*) FROM honor_applications a WHERE a.profile_id = p.id) AS applicationCount
  FROM honor_profiles p JOIN units u ON u.id = p.faculty_unit_id`;

function toDto(r: any): HonorProfileDto {
  return {
    id: r.id, mssv: r.mssv, fullName: r.fullName, className: r.className, phone: r.phone ?? null, email: r.email ?? null,
    faculty: { id: r.facultyId, name: r.facultyName, code: r.facultyCode },
    hasPortrait: Boolean(Number(r.hasPortrait)), applicationCount: Number(r.applicationCount),
    createdAt: r.createdAt, updatedAt: r.updatedAt,
  };
}

const EDITABLE = ['mssv', 'fullName', 'className', 'facultyUnitId', 'phone', 'email'] as const;

function snapshot(p: HonorProfile) {
  return {
    mssv: p.mssv, fullName: p.fullName, className: p.className, facultyUnitId: p.facultyUnitId,
    phone: p.phone, email: p.email,
  };
}

// giu ten cu cho noi khac dang import
export { sniffImage } from './honor-files.service';
