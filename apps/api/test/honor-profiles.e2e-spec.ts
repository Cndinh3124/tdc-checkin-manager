// Test ho so sinh vien xet danh hieu (CN 1): them, sua, tim kiem, trung MSSV, Mau MSSV, lien he, anh + tep, pham vi,
// du lieu tham chieu chi doc tu diem danh, dang ky nhieu danh hieu
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { SettingsService } from '../src/settings/settings.service';
import { as, createTestApp, login, makeUser, resetDb, Session, unitId } from './helpers';
import { checkinAs, openEvent, runWorker, World } from './public-helpers';

// WebP 1x1 toi gian (RIFF....WEBP)
const WEBP = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('Ho so xet danh hieu', () => {
  let app: INestApplication;
  let ds: DataSource;
  let admin: Session;
  let cntt: Session;
  let kt: Session;
  let CNTT: string;
  let KT: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    ds = await resetDb(app);
    await makeUser(ds, { email: 'admin@tdc.edu.vn', role: 'SCHOOL_ADMIN' });
    await makeUser(ds, { email: 'cntt@tdc.edu.vn', unit: 'CNTT' });
    await makeUser(ds, { email: 'kt@tdc.edu.vn', unit: 'KT' });
    admin = await login(app, 'admin@tdc.edu.vn');
    cntt = await login(app, 'cntt@tdc.edu.vn');
    kt = await login(app, 'kt@tdc.edu.vn');
    CNTT = await unitId(ds, 'CNTT');
    KT = await unitId(ds, 'KT');
  });

  const api = (s: Session) => as(app, s);
  const base = '/api/admin/honors/profiles';
  const make = (s: Session, o: Record<string, unknown> = {}) =>
    api(s).post(base).send({ mssv: '24211TM1001', fullName: 'Nguyễn  Văn An', className: 'CD24TT1', facultyUnitId: CNTT, ...o });

  async function makeTitle(code: string, yearName = '2025-2026', locked = false): Promise<string> {
    let [y] = await ds.query('SELECT id FROM academic_years WHERE name = ?', [yearName]);
    if (!y) {
      y = { id: randomUUID() };
      await ds.query('INSERT INTO academic_years (id, name, start_date, end_date) VALUES (?, ?, ?, ?)', [y.id, yearName, '2025-09-01', '2026-08-31']);
    }
    const id = randomUUID();
    await ds.query('INSERT INTO honor_titles (id, academic_year_id, code, name, locked_at) VALUES (?, ?, ?, ?, ?)', [
      id, y.id, code, `Danh hiệu ${code}`, locked ? new Date() : null,
    ]);
    return id;
  }

  it('them ho so, chuan hoa ten, chan trung MSSV (409)', async () => {
    const res = await make(cntt).expect(201);
    expect(res.body).toMatchObject({ mssv: '24211TM1001', fullName: 'Nguyễn Văn An', className: 'CD24TT1', hasPortrait: false });
    expect(res.body.faculty.id).toBe(CNTT);
    const dup = await make(admin, { mssv: '24211tm 1001' }).expect(409);
    expect(dup.body.code).toBe('HONOR_PROFILE_EXISTS');
    const [{ n }] = await ds.query("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'HONOR_PROFILE_CREATE'");
    expect(Number(n)).toBe(1);
  });

  it('MSSV phai theo Mau MSSV trong Cau hinh', async () => {
    await make(cntt, { mssv: 'ABC' }).expect(400);
    await api(admin).patch('/api/admin/settings').send({ mssv_regex: '^(24211TM\\d{4}|SV\\d{3})$' }).expect(200);
    // cache cau hinh 30s: xoa de ap dung ngay trong test
    (app.get(SettingsService) as any).cache.clear();
    await make(cntt, { mssv: 'SV123' }).expect(201);
    const chk = await api(cntt).get(`${base}/check-mssv?mssv=XYZ`).expect(400);
    expect(chk.body.code).toBe('INVALID_MSSV');
  });

  it('check-mssv: bao da co, co o khoa khac, goi y tu du lieu diem danh', async () => {
    const p = (await make(cntt).expect(201)).body;
    const mine = await api(cntt).get(`${base}/check-mssv?mssv=24211TM1001`).expect(200);
    expect(mine.body.existing.id).toBe(p.id);
    const other = await api(kt).get(`${base}/check-mssv?mssv=24211TM1001`).expect(200);
    expect(other.body).toMatchObject({ existing: null, existsElsewhere: true });
    await ds.query('INSERT INTO students (mssv, full_name_latest, faculty_unit_id, first_seen_at) VALUES (?, ?, ?, NOW())', [
      '24211TM1009', 'Trần Thị Bình', CNTT,
    ]);
    const sug = await api(cntt).get(`${base}/check-mssv?mssv=24211TM1009`).expect(200);
    expect(sug.body.suggestion).toEqual({ fullName: 'Trần Thị Bình', facultyUnitId: CNTT });
  });

  it('tim kiem theo ten, MSSV, lop, don vi; khoa chi thay khoa minh', async () => {
    await make(cntt).expect(201);
    await make(admin, { mssv: '24211TM1002', fullName: 'Lê Bình', className: 'CD24KT2', facultyUnitId: KT }).expect(201);
    expect((await api(admin).get(`${base}?q=bình`).expect(200)).body.total).toBe(1);
    expect((await api(admin).get(`${base}?q=tm1001`).expect(200)).body.items[0].mssv).toBe('24211TM1001');
    expect((await api(admin).get(`${base}?className=KT2`).expect(200)).body.items[0].mssv).toBe('24211TM1002');
    expect((await api(admin).get(`${base}?facultyUnitId=${KT}`).expect(200)).body.total).toBe(1);
    const mine = await api(cntt).get(base).expect(200);
    expect(mine.body.items.map((x: any) => x.mssv)).toEqual(['24211TM1001']);
  });

  it('sua ho so; khoa khac 404; khong chuyen sang don vi ngoai pham vi', async () => {
    const p = (await make(cntt).expect(201)).body;
    const r = await api(cntt).patch(`${base}/${p.id}`).send({ className: 'CD24TT9', fullName: 'Nguyễn Văn Ân' }).expect(200);
    expect(r.body).toMatchObject({ className: 'CD24TT9', fullName: 'Nguyễn Văn Ân' });
    await api(kt).patch(`${base}/${p.id}`).send({ className: 'X' }).expect(404);
    await api(kt).get(`${base}/${p.id}`).expect(404);
    await api(cntt).patch(`${base}/${p.id}`).send({ facultyUnitId: KT }).expect(404);
    await api(admin).patch(`${base}/${p.id}`).send({ facultyUnitId: KT }).expect(200);
    await make(admin, { mssv: '24211TM1002' }).expect(201);
    const dup = await api(admin).patch(`${base}/${p.id}`).send({ mssv: '24211TM1002' }).expect(409);
    expect(dup.body.code).toBe('HONOR_PROFILE_EXISTS');
  });

  it('anh chan dung: nhan anh that, tu choi file gia, khoa khac khong xem duoc', async () => {
    const p = (await make(cntt).expect(201)).body;
    const put = (s: Session, buf: Buffer, name = 'a.webp') =>
      request(app.getHttpServer()).put(`${base}/${p.id}/portrait`).set('Authorization', `Bearer ${s.token}`).attach('file', buf, name);
    const bad = await put(cntt, Buffer.from('not an image at all'), 'a.jpg').expect(400);
    expect(bad.body.code).toBe('FILE_NOT_IMAGE');
    const ok = await put(cntt, WEBP).expect(200);
    expect(ok.body.hasPortrait).toBe(true);
    const img = await api(cntt).get(`${base}/${p.id}/portrait`).expect(200);
    expect(img.headers['content-type']).toContain('image/webp');
    await api(kt).get(`${base}/${p.id}/portrait`).expect(404);
    // thay anh: anh cu khong con dung bi xoa
    await put(cntt, WEBP).expect(200);
    const [{ n }] = await ds.query('SELECT COUNT(*) AS n FROM honor_files');
    expect(Number(n)).toBe(1);
  });

  it('thong tin lien he: them, chuan hoa, sua, xoa; sai dinh dang 400; co ghi audit', async () => {
    const p = (await make(cntt, { phone: '+84 912.345.678', email: ' An.NV@TDC.edu.vn ' }).expect(201)).body;
    expect(p).toMatchObject({ phone: '0912345678', email: 'an.nv@tdc.edu.vn' });
    await make(cntt, { mssv: '24211TM1002', phone: '123' }).expect(400);
    await make(cntt, { mssv: '24211TM1002', email: 'abc' }).expect(400);
    const r = await api(cntt).patch(`${base}/${p.id}`).send({ phone: '0987654321' }).expect(200);
    expect(r.body).toMatchObject({ phone: '0987654321', email: 'an.nv@tdc.edu.vn' });
    const cleared = await api(cntt).patch(`${base}/${p.id}`).send({ phone: null, email: '' }).expect(200);
    expect(cleared.body).toMatchObject({ phone: null, email: null });
    const [log] = await ds.query(
      "SELECT before_json AS b, after_json AS a FROM audit_logs WHERE action = 'HONOR_PROFILE_UPDATE' ORDER BY created_at DESC LIMIT 1",
    );
    const parse = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);
    expect(parse(log.b)).toMatchObject({ phone: '0987654321' });
    expect(parse(log.a)).toMatchObject({ phone: null, email: null });
  });

  it('upload anh: qua 500 KB bi chan, MIME khai bao khong phai anh bi chan, xem tep qua /files theo pham vi', async () => {
    const p = (await make(cntt).expect(201)).body;
    const put = (s: Session, buf: Buffer, name: string, contentType?: string) =>
      request(app.getHttpServer()).put(`${base}/${p.id}/portrait`).set('Authorization', `Bearer ${s.token}`)
        .attach('file', buf, contentType ? { filename: name, contentType } : name);
    // multer chan truoc (413) hoac service chan (400): khong ghi tep nao
    const big = Buffer.concat([PNG_SIG, Buffer.alloc(512_001)]);
    const tooBig = await put(cntt, big, 'a.png');
    expect([400, 413]).toContain(tooBig.status);
    await put(cntt, WEBP, 'a.svg', 'image/svg+xml').expect(400);
    expect(Number((await ds.query('SELECT COUNT(*) AS n FROM honor_files'))[0].n)).toBe(0);
    await put(cntt, WEBP, 'a.webp', 'image/webp').expect(200);
    const [{ id: fileId, logical_path: path, size_bytes: size }] = await ds.query('SELECT id, logical_path, size_bytes FROM honor_files');
    expect(path).toBe(`profiles/24211TM1001/${fileId}.webp`);
    expect(Number(size)).toBe(WEBP.length);
    const f = await api(cntt).get(`/api/admin/honors/files/${fileId}`).expect(200);
    expect(f.headers['content-type']).toContain('image/webp');
    expect(f.headers['x-content-type-options']).toBe('nosniff');
    expect(f.headers['cache-control']).toContain('no-store');
    await api(admin).get(`/api/admin/honors/files/${fileId}`).expect(200);
    await api(kt).get(`/api/admin/honors/files/${fileId}`).expect(404);
    await api(cntt).get(`/api/admin/honors/files/${randomUUID()}`).expect(404);
    const [{ n }] = await ds.query("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'HONOR_PROFILE_PORTRAIT'");
    expect(Number(n)).toBe(1);
  });

  it('du lieu tham chieu chi doc: luot da duyet + DRL, co bat thuong; khong ghi vao students / attendances', async () => {
    const p = (await make(cntt).expect(201)).body;
    const empty = await api(cntt).get(`${base}/${p.id}/reference`).expect(200);
    expect(empty.body).toMatchObject({
      mssv: '24211TM1001', student: null,
      attendance: { total: 0, approved: 0, pending: 0, rejected: 0, approvedDrl: 0 },
      approvedAttendances: [], flags: { flaggedAttendances: 0, byCode: [] },
    });

    const w: World = { app, ds, admin, cntt, faculty: CNTT, faculty2: KT };
    const e1 = await openEvent(w, { title: 'Hiến máu' });
    const e2 = await openEvent(w, { title: 'Mùa hè xanh' });
    const e3 = await openEvent(w, { title: 'Sự kiện bị hủy lượt' });
    const a1 = (await checkinAs(w, e1.token, { mssv: '24211TM1001' })).attendance.id;
    const a2 = (await checkinAs(w, e2.token, { mssv: '24211TM1001' })).attendance.id;
    const a3 = (await checkinAs(w, e3.token, { mssv: '24211TM1001' })).attendance.id;
    await runWorker(app); // worker tao dong students + gan co tu dong; xoa co tu dong de kiem so lieu co dinh
    await ds.query("UPDATE attendances SET review_status = 'APPROVED', drl_awarded = 3 WHERE id = ?", [a1]);
    await ds.query("UPDATE attendances SET review_status = 'REJECTED' WHERE id = ?", [a2]);
    await ds.query("UPDATE attendances SET review_status = 'APPROVED', drl_awarded = 5, voided_at = NOW(3) WHERE id = ?", [a3]);
    await ds.query('DELETE FROM attendance_flags');
    await ds.query("INSERT INTO attendance_flags (attendance_id, code) VALUES (?, 'GPS_OUTSIDE'), (?, 'GPS_OUTSIDE'), (?, 'NEW_DEVICE'), (?, 'DUPLICATE_MSSV')",
      [a1, a2, a2, a3]);

    const before = await ds.query('SELECT COUNT(*) AS n FROM attendances');
    const ref = (await api(cntt).get(`${base}/${p.id}/reference`).expect(200)).body;
    expect(ref.student).toMatchObject({ fullName: expect.any(String), facultyUnitId: CNTT });
    expect(ref.attendance).toEqual({ total: 2, approved: 1, pending: 0, rejected: 1, approvedDrl: 3 });
    expect(ref.approvedAttendances).toHaveLength(1);
    expect(ref.approvedAttendances[0]).toMatchObject({ attendanceId: a1, eventTitle: 'Hiến máu', drlAwarded: 3 });
    // luot da huy (a3) khong tinh
    expect(ref.flags.flaggedAttendances).toBe(2);
    expect(ref.flags.byCode.map((x: any) => [x.code, x.count])).toEqual([['GPS_OUTSIDE', 2], ['NEW_DEVICE', 1]]);
    expect(await ds.query('SELECT COUNT(*) AS n FROM attendances')).toEqual(before);

    await api(kt).get(`${base}/${p.id}/reference`).expect(404);
  });

  it('mot sinh vien dang ky nhieu danh hieu trong cung nam hoc, moi danh hieu mot lan', async () => {
    const p = (await make(cntt).expect(201)).body;
    const t1 = await makeTitle('SV5T');
    const t2 = await makeTitle('SVTN');
    const locked = await makeTitle('OLD', '2025-2026', true);
    await api(cntt).post(`${base}/${p.id}/applications`).send({ titleId: t1 }).expect(201);
    const two = await api(cntt).post(`${base}/${p.id}/applications`).send({ titleId: t2 }).expect(201);
    expect(two.body).toHaveLength(2);
    expect(two.body[0]).toMatchObject({ status: 'DRAFT', className: 'CD24TT1', academicYear: { name: '2025-2026' } });
    const dup = await api(cntt).post(`${base}/${p.id}/applications`).send({ titleId: t1 }).expect(409);
    expect(dup.body.code).toBe('HONOR_ALREADY_REGISTERED');
    await api(cntt).post(`${base}/${p.id}/applications`).send({ titleId: locked }).expect(409);
    await api(kt).post(`${base}/${p.id}/applications`).send({ titleId: t1 }).expect(404);
    const detail = await api(cntt).get(`${base}/${p.id}`).expect(200);
    expect(detail.body.profile.applicationCount).toBe(2);
    // loc theo nam hoc
    const yearId = detail.body.applications[0].academicYear.id;
    expect((await api(cntt).get(`${base}?academicYearId=${yearId}`).expect(200)).body.total).toBe(1);
    // huy ban nhap
    const left = await api(cntt).del(`${base}/${p.id}/applications/${two.body[0].id}`).expect(200);
    expect(left.body).toHaveLength(1);
    const titles = await api(cntt).get('/api/admin/honors/titles').expect(200);
    expect(titles.body.map((t: any) => t.code).sort()).toEqual(['OLD', 'SV5T', 'SVTN']);
  });
});
