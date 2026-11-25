// Hinh thuc to chuc chon nhieu + hai ma SAM do Doan truong nhap khi duyet ke hoach - dac ta quan-ly-hoat-dong 3, 4
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { as, createTestApp, login, makeUser, Session } from './helpers';
import { setupWorld, World } from './public-helpers';

const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const at = (ms: number) => new Date(Date.now() + ms).toISOString();

describe('Hinh thuc to chuc + ma SAM', () => {
  let app: INestApplication;
  let ds: DataSource;
  let w: World;
  let admin: Session;
  let cntt: Session;
  let kt: Session;
  let yearId: string;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    w = await setupWorld(app);
    ds = w.ds;
    admin = w.admin;
    cntt = w.cntt;
    await makeUser(ds, { email: 'kt@tdc.edu.vn', unit: 'KT' });
    kt = await login(app, 'kt@tdc.edu.vn');
    yearId = (await as(app, admin).post('/api/admin/academic-years')
      .send({ name: '2026–2027', startDate: ymd(Date.now() - 90 * DAY), endDate: ymd(Date.now() + 270 * DAY) }).expect(201)).body.id;
  });

  const body = (o: Record<string, unknown> = {}) => ({
    academicYearId: yearId, name: 'Ngày hội việc làm', startAt: at(5 * DAY), endAt: at(5 * DAY + 3_600_000), planUrl: 'https://docs.google.com/document/d/abc', ...o,
  });
  const create = async (s: Session, o: Record<string, unknown> = {}, status = 201) =>
    (await as(app, s).post('/api/admin/activities').send(body(o)).expect(status)).body;
  const get = async (s: Session, id: string) => (await as(app, s).get(`/api/admin/activities/${id}`).expect(200)).body;
  const act = (s: Session, id: string, action: string, b: object = {}, status = 200) =>
    as(app, s).post(`/api/admin/activities/${id}/${action}`).send(b).expect(status);
  // ho so cho duyet ke hoach (khoa CNTT nop)
  async function pending(o: Record<string, unknown> = {}) {
    const a = await create(cntt, o);
    await act(cntt, a.id, 'submit');
    return a;
  }
  // ho so da nop DAY DU (ke hoach duoc duyet + link ket qua): dang "Cho danh gia" - luc nay Doan truong moi cap ma SAM
  async function ready(o: Record<string, unknown> = {}) {
    const a = await pending(o);
    await act(admin, a.id, 'approve');
    const links = [{ group: 'RESULT', type: 'OTHER', url: 'https://docs.google.com/document/d/ketqua' }];
    await as(app, cntt).patch(`/api/admin/activities/${a.id}`).send({ links }).expect(200);
    await act(cntt, a.id, 'submit-result');
    return a;
  }
  // ma tham gia + diem mac dinh de cac ca khong ban ve diem van danh gia duoc; ca nao can thieu thi dat null
  const PTS = { samAttendCode: 'TG-1', samAttendPoints: 5, samSupportPoints: 2 };
  const evaluate = (id: string, b: object, status = 200) => act(admin, id, 'evaluate', { result: 'COMPLETED', ...PTS, ...b }, status);
  const sam = (s: Session, id: string, b: object, status = 200) => as(app, s).patch(`/api/admin/activities/${id}/sam-codes`).send(b).expect(status);

  describe('hinh thuc to chuc (chon nhieu)', () => {
    it('chon nhieu: luu theo thu tu co dinh, bo trung; cot mode cu suy ra HYBRID khi co ca truc tiep lan online', async () => {
      const a = await create(cntt, { participation: ['COOP_ATTEND', 'ONLINE_ATTEND', 'ONSITE_SUPPORT'] });
      expect(a.participation).toEqual(['ONSITE_SUPPORT', 'ONLINE_ATTEND', 'COOP_ATTEND']);
      expect(a.mode).toBe('HYBRID');
      expect((await get(cntt, a.id)).participation).toEqual(['ONSITE_SUPPORT', 'ONLINE_ATTEND', 'COOP_ATTEND']);
    });

    it('mac dinh khi khong gui gi: truc tiep, co sinh vien tham gia', async () => {
      const a = await create(cntt);
      expect(a.participation).toEqual(['ONSITE_ATTEND']);
      expect(a.mode).toBe('ONSITE');
    });

    it('mode cu van dung duoc (client cu): quy doi sang hinh thuc co sinh vien tham gia', async () => {
      expect((await create(cntt, { mode: 'ONLINE' })).participation).toEqual(['ONLINE_ATTEND']);
      expect((await create(cntt, { mode: 'HYBRID' })).participation).toEqual(['ONSITE_ATTEND', 'ONLINE_ATTEND']);
      // gui ca hai: participation thang
      const both = await create(cntt, { mode: 'ONLINE', participation: ['ONSITE_SUPPORT'] });
      expect(both.participation).toEqual(['ONSITE_SUPPORT']);
      expect(both.mode).toBe('ONSITE');
    });

    it('chi Online -> mode ONLINE; chi Phoi hop -> mode ONSITE', async () => {
      expect((await create(cntt, { participation: ['ONLINE_SUPPORT', 'ONLINE_ATTEND'] })).mode).toBe('ONLINE');
      expect((await create(cntt, { participation: ['COOP_ATTEND'] })).mode).toBe('ONSITE');
    });

    it('sua: doi hinh thuc ghi vao lich su thay doi; khong gui thi giu nguyen', async () => {
      const a = await create(cntt, { participation: ['ONSITE_ATTEND'] });
      const r = await as(app, cntt).patch(`/api/admin/activities/${a.id}`).send({ participation: ['ONSITE_SUPPORT', 'ONLINE_ATTEND'] }).expect(200);
      expect(r.body.participation).toEqual(['ONSITE_SUPPORT', 'ONLINE_ATTEND']);
      expect(r.body.mode).toBe('HYBRID');
      const keep = await as(app, cntt).patch(`/api/admin/activities/${a.id}`).send({ name: 'Ngày hội việc làm 2026' }).expect(200);
      expect(keep.body.participation).toEqual(['ONSITE_SUPPORT', 'ONLINE_ATTEND']);
      const [v] = await ds.query("SELECT diff_json AS d FROM activity_versions WHERE activity_id = ? AND action = 'UPDATE' ORDER BY version LIMIT 1", [a.id]);
      expect(JSON.stringify(v.d)).toContain('participation');
    });

    it('TU CHOI: rong, gia tri la, trung lap, khong phai mang -> 400, ho so khong doi', async () => {
      await create(cntt, { participation: [] }, 400);
      await create(cntt, { participation: ['FOO'] }, 400);
      await create(cntt, { participation: ['ONSITE_ATTEND', 'ONSITE_ATTEND'] }, 400);
      await create(cntt, { participation: 'ONSITE_ATTEND' }, 400);
      const a = await create(cntt, { participation: ['ONLINE_ATTEND'] });
      for (const bad of [[], ['FOO'], 'ONSITE_ATTEND']) {
        await as(app, cntt).patch(`/api/admin/activities/${a.id}`).send({ participation: bad }).expect(400);
      }
      expect((await get(cntt, a.id)).participation).toEqual(['ONLINE_ATTEND']);
    });

    it('khoa khac khong sua duoc hinh thuc cua ho so khong thuoc don vi minh (404)', async () => {
      const a = await create(cntt);
      await as(app, kt).patch(`/api/admin/activities/${a.id}`).send({ participation: ['ONLINE_ATTEND'] }).expect(404);
      expect((await get(cntt, a.id)).participation).toEqual(['ONSITE_ATTEND']);
    });
  });

  describe('ma SAM: chi cap khi ho so da du noi dung, nhap tay luc danh gia bao cao', () => {
    it('duyet KE HOACH khong can ma SAM (ho so chua co minh chung / bao cao); ma chua cap', async () => {
      const a = await pending();
      const r = await act(admin, a.id, 'approve');
      expect(r.body.status).toBe('IN_PROGRESS');
      expect(r.body.samActivityCode).toBeNull();
      expect(r.body.samSupportCode).toBeNull();
    });

    it('danh gia Hoan thanh kem hai ma: luu lai, khoa nhin thay (chi doc), ghi lich su', async () => {
      const a = await ready();
      const r = await evaluate(a.id, { samActivityCode: '252-01-301A-004', samSupportCode: '252-01-301A-001' });
      expect(r.body.status).toBe('EVALUATED');
      expect(r.body.samActivityCode).toBe('252-01-301A-004');
      expect(r.body.samSupportCode).toBe('252-01-301A-001');
      const seen = await get(cntt, a.id);
      expect([seen.samActivityCode, seen.samSupportCode]).toEqual(['252-01-301A-004', '252-01-301A-001']);
      const [v] = await ds.query("SELECT diff_json AS d FROM activity_versions WHERE activity_id = ? AND action = 'EVALUATE'", [a.id]);
      expect(JSON.stringify(v.d)).toContain('samActivityCode');
    });

    it('BAT BUOC: danh gia Hoan thanh thieu Ma hoat dong SAM (rong / khoang trang / null / chi co ma ho tro) -> 400, ho so van cho danh gia', async () => {
      const a = await ready();
      for (const b of [{}, { samActivityCode: '   ' }, { samActivityCode: null }, { samSupportCode: 'HT-1' }]) {
        expect((await evaluate(a.id, b, 400)).body.code).toBe('SAM_CODE_REQUIRED');
      }
      const still = await get(admin, a.id);
      expect(still.status).toBe('PENDING_EVAL');
      expect(still.evaluation).toBeNull();
      expect(still.samSupportCode).toBeNull(); // lan loi khong luu nua chung
    });

    it('co sinh vien ho tro (truc tiep hoac online): bat buoc them Ma ho tro to chuc SAM; khong co thi khong can', async () => {
      for (const part of [['ONSITE_SUPPORT'], ['ONLINE_SUPPORT', 'ONSITE_ATTEND'], ['ONSITE_SUPPORT', 'COOP_ATTEND']]) {
        const a = await ready({ participation: part });
        expect((await evaluate(a.id, { samActivityCode: '252-01-301A-001' }, 400)).body.code).toBe('SAM_SUPPORT_CODE_REQUIRED');
        expect((await get(admin, a.id)).status).toBe('PENDING_EVAL');
        expect((await evaluate(a.id, { samActivityCode: '252-01-301A-001', samSupportCode: '252-01-301A-002' })).body.status).toBe('EVALUATED');
      }
      const b = await ready({ participation: ['ONSITE_ATTEND', 'ONLINE_ATTEND', 'COOP_ATTEND'] });
      expect((await evaluate(b.id, { samActivityCode: '252-01-301A-003' })).body.samSupportCode).toBeNull();
    });

    it('"Chua hoan thanh" khong cap ma: khong can ma, ma gui kem bi bo qua', async () => {
      const a = await ready();
      const r = await act(admin, a.id, 'evaluate', { result: 'NOT_COMPLETED', note: 'Thiếu minh chứng', samActivityCode: 'KHONG-CAP' });
      expect(r.body.evaluation).toBe('NOT_COMPLETED');
      expect(r.body.samActivityCode).toBeNull();
    });

    it('ma nhap truoc luc "Cho danh gia" duoc tinh khi danh gia; danh gia hang loat chi duoc voi ho so da co ma', async () => {
      const a = await ready();
      const b = await ready();
      await sam(admin, a.id, { samActivityCode: '252-02-102-001', ...PTS });
      expect((await get(admin, a.id)).status).toBe('PENDING_EVAL'); // nhap truoc khong danh gia
      const r = await as(app, admin).post('/api/admin/activities/bulk/evaluate').send({ ids: [a.id, b.id], result: 'COMPLETED' }).expect(200);
      expect(r.body.done).toEqual([a.id]);
      expect(r.body.failed).toEqual([{ id: b.id, message: 'Cần nhập Mã hoạt động SAM.' }]);
      expect((await get(admin, a.id)).samActivityCode).toBe('252-02-102-001');
      expect((await get(admin, b.id)).status).toBe('PENDING_EVAL');
    });

    it('khong rang buoc cu phap: ma bat ky nhan duoc, xuong dong bi gop, dung 40 ky tu van duoc', async () => {
      const a = await ready();
      const r = await evaluate(a.id, { samActivityCode: '  A\nB  ', samSupportCode: '   ' });
      expect(r.body.samActivityCode).toBe('A B');
      expect(r.body.samSupportCode).toBeNull();
      const b = await ready();
      expect((await evaluate(b.id, { samActivityCode: '401.1' })).body.samActivityCode).toBe('401.1');
      const c = await ready();
      expect((await evaluate(c.id, { samActivityCode: 'x'.repeat(40) })).body.samActivityCode).toHaveLength(40);
    });

    it('TU CHOI: ma qua 40 ky tu / sai kieu -> 400, ho so van cho danh gia', async () => {
      const a = await ready();
      await evaluate(a.id, { samActivityCode: 'x'.repeat(41) }, 400);
      await evaluate(a.id, { samActivityCode: 'ok', samSupportCode: 'x'.repeat(41) }, 400);
      await evaluate(a.id, { samActivityCode: 123 }, 400);
      await evaluate(a.id, { samActivityCode: ['a'] }, 400);
      expect((await get(admin, a.id)).status).toBe('PENDING_EVAL');
    });

    it('TU CHOI: khoa khong danh gia / khong nhap ma duoc (403), khong tu dat ma khi tao hoac sua ho so (400)', async () => {
      const a = await ready();
      await act(cntt, a.id, 'evaluate', { result: 'COMPLETED', samActivityCode: 'TU-DAT' }, 403);
      expect((await get(admin, a.id)).samActivityCode).toBeNull();
      await create(cntt, { samActivityCode: 'TU-DAT' }, 400);
      const d = await create(cntt);
      await as(app, cntt).patch(`/api/admin/activities/${d.id}`).send({ samActivityCode: 'TU-DAT' }).expect(400);
      await as(app, cntt).patch(`/api/admin/activities/${d.id}`).send({ samSupportCode: 'TU-DAT' }).expect(400);
      expect((await get(admin, d.id)).samActivityCode).toBeNull();
    });

    it('xuat Excel: co cot Hinh thuc to chuc, Ma hoat dong SAM, Ma tham gia, Diem tham gia, Ma ho tro, Diem ho tro; chan formula injection', async () => {
      const a = await ready({ participation: ['ONSITE_SUPPORT', 'COOP_ATTEND'] });
      await evaluate(a.id, { samActivityCode: '252-01-301A-004', samSupportCode: '=cmd|calc' });
      const res = await as(app, admin).get('/api/admin/activity-stats/export.xlsx').buffer(true).parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      }).expect(200);
      const ExcelJS = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(res.body as Buffer);
      const ws = wb.getWorksheet('Hoạt động')!;
      expect(['Q', 'R', 'S', 'T', 'U', 'V'].map((c) => ws.getCell(`${c}1`).value))
        .toEqual(['Hình thức tổ chức', 'Mã hoạt động SAM', 'Mã tham gia', 'Điểm tham gia', 'Mã hỗ trợ tổ chức SAM', 'Điểm hỗ trợ']);
      const row = ws.getRow(2);
      expect(String(row.getCell('Q').value)).toBe('Trực tiếp - có sinh viên hỗ trợ; Phối hợp - chỉ có sinh viên tham gia');
      expect(String(row.getCell('R').value)).toBe('252-01-301A-004');
      expect([row.getCell('S').value, row.getCell('T').value, row.getCell('V').value]).toEqual(['TG-1', 5, 2]);
      expect(String(row.getCell('U').value)).toBe("'=cmd|calc");
    });
  });

  describe('ma + diem cap cho sinh vien (tham gia, ho tro) - khac ma SAM cua hoat dong', () => {
    it('co sinh vien tham gia: bat buoc Ma tham gia va Diem tham gia; thieu -> 400, ho so van cho danh gia', async () => {
      const a = await ready();
      expect((await evaluate(a.id, { samActivityCode: 'M-1', samAttendCode: null }, 400)).body.code).toBe('SAM_ATTEND_CODE_REQUIRED');
      for (const b of [{ samAttendPoints: null }, { samAttendPoints: undefined }]) {
        expect((await evaluate(a.id, { samActivityCode: 'M-1', ...b }, 400)).body.code).toBe('SAM_POINTS_REQUIRED');
      }
      expect((await get(admin, a.id)).status).toBe('PENDING_EVAL');
      const r = (await evaluate(a.id, { samActivityCode: '2026-200', samAttendCode: 'TG-9', samAttendPoints: 4 })).body;
      expect([r.samActivityCode, r.samAttendCode, r.samAttendPoints]).toEqual(['2026-200', 'TG-9', 4]);
    });

    it('chi co sinh vien ho tro (khong co tham gia): khong can ma / diem tham gia nhung can ma + diem ho tro', async () => {
      const a = await ready({ participation: ['ONSITE_SUPPORT'] });
      const need = { samActivityCode: 'M-1', samAttendCode: null, samAttendPoints: null };
      expect((await evaluate(a.id, { ...need, samSupportCode: 'HT-1', samSupportPoints: null }, 400)).body.code).toBe('SAM_SUPPORT_POINTS_REQUIRED');
      expect((await get(admin, a.id)).status).toBe('PENDING_EVAL');
      const ok = (await evaluate(a.id, { ...need, samSupportCode: 'HT-1', samSupportPoints: 3 })).body;
      expect([ok.samAttendCode, ok.samAttendPoints, ok.samSupportCode, ok.samSupportPoints]).toEqual([null, null, 'HT-1', 3]);
    });

    it('vua tham gia vua ho tro: can ca hai cap; khong co ho tro thi diem ho tro khong can', async () => {
      const a = await ready({ participation: ['ONLINE_SUPPORT', 'ONLINE_ATTEND'] });
      expect((await evaluate(a.id, { samActivityCode: 'M-1', samSupportCode: 'HT-1', samSupportPoints: null }, 400)).body.code).toBe('SAM_SUPPORT_POINTS_REQUIRED');
      const ok = (await evaluate(a.id, { samActivityCode: 'M-1', samSupportCode: 'HT-1', samSupportPoints: 3 })).body;
      expect([ok.samAttendPoints, ok.samSupportPoints]).toEqual([5, 3]);
      const b = await ready({ participation: ['ONSITE_ATTEND'] });
      expect((await evaluate(b.id, { samActivityCode: 'M-2', samSupportPoints: null })).body.samSupportPoints).toBeNull();
    });

    it('diem hop le: 0, toi da 2 chu so thap phan, toi da 1000; sai kieu / am / qua lon / 3 chu so thap phan -> 400', async () => {
      const a = await ready();
      for (const bad of [-1, 1000.01, 1.234, '5', 'abc', [1], true]) {
        await evaluate(a.id, { samActivityCode: 'M-1', samAttendPoints: bad }, 400);
      }
      expect((await get(admin, a.id)).status).toBe('PENDING_EVAL');
      for (const [pts, want] of [[0, 0], [1000, 1000], [2.25, 2.25]] as const) {
        const x = await ready();
        expect((await evaluate(x.id, { samActivityCode: 'M-1', samAttendPoints: pts })).body.samAttendPoints).toBe(want);
      }
      await evaluate((await ready()).id, { samActivityCode: 'M-1', samAttendCode: 'x'.repeat(41) }, 400);
    });

    it('PATCH /sam-codes: gui rieng diem / ma tham gia cung duoc; xoa diem bat buoc khi da Hoan thanh -> 400; ghi nhat ky + lich su', async () => {
      const a = await ready();
      await evaluate(a.id, { samActivityCode: 'M-1' });
      const r = await sam(admin, a.id, { samAttendPoints: 9, samAttendCode: 'TG-2' });
      expect([r.body.samActivityCode, r.body.samAttendCode, r.body.samAttendPoints]).toEqual(['M-1', 'TG-2', 9]);
      expect((await sam(admin, a.id, { samAttendPoints: null }, 400)).body.code).toBe('SAM_POINTS_REQUIRED');
      expect((await sam(admin, a.id, { samAttendCode: '  ' }, 400)).body.code).toBe('SAM_ATTEND_CODE_REQUIRED');
      expect((await get(admin, a.id)).samAttendPoints).toBe(9);
      const logs = (await as(app, admin).get('/api/admin/audit-logs?action=ACTIVITY_SAM_CODES').expect(200)).body;
      expect(logs.total).toBe(1);
      expect(JSON.stringify(logs)).toContain('samAttendPoints');
      const [v] = await ds.query("SELECT COUNT(*) AS n FROM activity_versions WHERE activity_id = ? AND action = 'SAM_CODES'", [a.id]);
      expect(Number(v.n)).toBe(1);
    });

    it('nhap truoc ma + diem luc "Cho danh gia" duoc tinh khi danh gia hang loat; thieu -> bao loi tung ho so', async () => {
      const a = await ready();
      const b = await ready();
      await sam(admin, a.id, { samActivityCode: 'M-A', samAttendCode: 'TG-A', samAttendPoints: 4 });
      await sam(admin, b.id, { samActivityCode: 'M-B', samAttendCode: 'TG-B' }); // co ma nhung thieu diem
      const r = await as(app, admin).post('/api/admin/activities/bulk/evaluate').send({ ids: [a.id, b.id], result: 'COMPLETED' }).expect(200);
      expect(r.body.done).toEqual([a.id]);
      expect(r.body.failed).toEqual([{ id: b.id, message: 'Hoạt động có sinh viên tham gia: cần nhập Điểm tham gia.' }]);
      expect((await get(admin, a.id)).samAttendPoints).toBe(4);
    });

    it('khoa khong tu dat duoc ma / diem (tao / sua -> 400, danh gia -> 403); "Chua hoan thanh" khong cap ma, diem', async () => {
      await create(cntt, { samAttendPoints: 5 }, 400);
      await create(cntt, { samAttendCode: 'TG' }, 400);
      const a = await ready();
      await act(cntt, a.id, 'evaluate', { result: 'COMPLETED', samActivityCode: 'T', ...PTS }, 403);
      await as(app, cntt).patch(`/api/admin/activities/${a.id}`).send({ samSupportPoints: 5 }).expect(400);
      const r = await act(admin, a.id, 'evaluate', { result: 'NOT_COMPLETED', note: 'Thiếu minh chứng', ...PTS });
      expect([r.body.samAttendCode, r.body.samAttendPoints, r.body.samSupportPoints]).toEqual([null, null, null]);
    });
  });

  describe('nhap truoc / sua ma SAM (PATCH /sam-codes)', () => {
    it('chi nhap duoc khi ho so da nop day du: Nhap / Cho duyet ke hoach / Dang trien khai -> 409 SAM_NOT_READY', async () => {
      const d = await create(cntt);
      expect((await sam(admin, d.id, { samActivityCode: 'A' }, 409)).body.code).toBe('SAM_NOT_READY');
      await act(cntt, d.id, 'submit');
      expect((await sam(admin, d.id, { samActivityCode: 'A' }, 409)).body.code).toBe('SAM_NOT_READY');
      await act(admin, d.id, 'approve');
      expect((await sam(admin, d.id, { samActivityCode: 'A' }, 409)).body.code).toBe('SAM_NOT_READY'); // dang trien khai, chua co bao cao ket qua
      expect((await get(admin, d.id)).samActivityCode).toBeNull();
    });

    it('sau khi danh gia: sua tung ma (ma khong gui giu nguyen), xoa ma khong bat buoc; ghi nhat ky + lich su', async () => {
      const a = await ready();
      await evaluate(a.id, { samActivityCode: 'SAI-MA', samSupportCode: 'HT-1' });
      const r1 = await sam(admin, a.id, { samActivityCode: '252-01-301A-004' });
      expect([r1.body.samActivityCode, r1.body.samSupportCode]).toEqual(['252-01-301A-004', 'HT-1']);
      const r2 = await sam(admin, a.id, { samSupportCode: null }); // mac dinh "chi co sinh vien tham gia": ma ho tro khong bat buoc
      expect([r2.body.samActivityCode, r2.body.samSupportCode]).toEqual(['252-01-301A-004', null]);
      expect((await as(app, admin).get('/api/admin/audit-logs?action=ACTIVITY_SAM_CODES').expect(200)).body.total).toBe(2);
      const [v] = await ds.query("SELECT COUNT(*) AS n FROM activity_versions WHERE activity_id = ? AND action = 'SAM_CODES'", [a.id]);
      expect(Number(v.n)).toBe(2);
    });

    it('TU CHOI: da danh gia Hoan thanh thi khong xoa duoc ma bat buoc; ma ho tro cung vay khi co sinh vien ho tro; loi khong ghi nhat ky', async () => {
      const a = await ready();
      await evaluate(a.id, { samActivityCode: 'MA-GOC' });
      for (const bad of [null, '', '   ']) {
        expect((await sam(admin, a.id, { samActivityCode: bad }, 400)).body.code).toBe('SAM_CODE_REQUIRED');
      }
      expect((await get(admin, a.id)).samActivityCode).toBe('MA-GOC');
      const h = await ready({ participation: ['ONSITE_SUPPORT'] });
      await evaluate(h.id, { samActivityCode: 'MA-H', samSupportCode: 'HT-H' });
      expect((await sam(admin, h.id, { samSupportCode: null }, 400)).body.code).toBe('SAM_SUPPORT_CODE_REQUIRED');
      expect((await get(admin, h.id)).samSupportCode).toBe('HT-H');
      expect(Number((await ds.query("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'ACTIVITY_SAM_CODES'"))[0].n)).toBe(0);
    });

    it('dang cho danh gia: nhap truoc tung phan, chua bat buoc du', async () => {
      const a = await ready({ participation: ['ONSITE_SUPPORT'] });
      expect((await sam(admin, a.id, { samSupportCode: 'HT-1' })).body.samSupportCode).toBe('HT-1');
      expect((await sam(admin, a.id, { samSupportCode: null })).body.samSupportCode).toBeNull();
    });

    it('TU CHOI: khoa (403, ca khoa chu ho so), khong gui ma nao (400), ma qua dai / truong la (400), id la (404), chua dang nhap (401)', async () => {
      const a = await ready();
      await evaluate(a.id, { samActivityCode: 'MA-GOC' });
      await sam(cntt, a.id, { samActivityCode: 'DOI' }, 403);
      await sam(kt, a.id, { samActivityCode: 'DOI' }, 403);
      expect((await sam(admin, a.id, {}, 400)).body.code).toBe('NOTHING_TO_UPDATE');
      await sam(admin, a.id, { samActivityCode: 'x'.repeat(41) }, 400);
      await sam(admin, a.id, { samActivityCode: 'a', status: 'LOCKED' }, 400);
      await sam(admin, '3f0c1b6e-8a4d-4c9e-9b1a-2d7e5f6a7b8c', { samActivityCode: 'a' }, 404);
      await sam(admin, 'khong-phai-uuid', { samActivityCode: 'a' }, 400);
      const request = (await import('supertest')).default;
      await request(app.getHttpServer()).patch(`/api/admin/activities/${a.id}/sam-codes`).send({ samActivityCode: 'a' }).expect(401);
      expect((await get(admin, a.id)).samActivityCode).toBe('MA-GOC');
    });

    it('TU CHOI: ho so da chot -> 409 NOT_EDITABLE (phai mo lai); nam hoc da khoa -> 409 YEAR_LOCKED', async () => {
      const a = await ready();
      await evaluate(a.id, { samActivityCode: 'MA-GOC' });
      await act(admin, a.id, 'reward', { result: 'APPROVED' });
      expect((await sam(admin, a.id, { samActivityCode: 'DOI' }, 409)).body.code).toBe('NOT_EDITABLE');
      await act(admin, a.id, 'reopen', { reason: 'Sửa mã SAM' });
      expect((await sam(admin, a.id, { samActivityCode: 'DOI' })).body.samActivityCode).toBe('DOI');
      await as(app, admin).post(`/api/admin/academic-years/${yearId}/lock`).send({ reason: 'Khóa sổ' }).then((r) => expect([200, 201]).toContain(r.status));
      expect((await sam(admin, a.id, { samActivityCode: 'DOI-NUA' }, 409)).body.code).toBe('YEAR_LOCKED');
    });
  });
});
