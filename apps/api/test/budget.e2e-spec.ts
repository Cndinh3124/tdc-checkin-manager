// Test Doan - Hoi phi: du tru, de nghi chi, duyet, chi ngoai ke hoach, tong ket, xuat Word. Trong tam: quyen, pham vi, tu choi.
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { formatVnd, moneyToWords } from '../src/budget/budget-rules';
import { as, createTestApp, login, makeUser, Session } from './helpers';
import { setupWorld, World } from './public-helpers';

const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const API = '/api/admin/budget';

describe('Doan - Hoi phi', () => {
  let app: INestApplication;
  let ds: DataSource;
  let w: World;
  let admin: Session;
  let cntt: Session;
  let kt: Session;
  let yearId: string;
  const BIG = '00000000-0000-4000-8000-000000000000';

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

  const plan = async (o: Record<string, unknown> = {}, s: Session = admin, status = 201) =>
    (await as(app, s).post(`${API}/plans`).send({ academicYearId: yearId, unitId: w.faculty, content: 'Hội thao sinh viên', amount: 5_000_000, ...o }).expect(status)).body;
  const expense = async (o: Record<string, unknown> = {}, s: Session = cntt, status = 201) =>
    (await as(app, s).post(`${API}/expenses`).send({ academicYearId: yearId, content: 'Mua nước uống', amount: 1_000_000, requesterName: 'Nguyễn Văn A', ...o }).expect(status)).body;
  const approve = async (id: string, s: Session = admin, status = 200) => (await as(app, s).post(`${API}/expenses/${id}/approve`).send({}).expect(status)).body;
  const summary = async (s: Session = admin, q = '') => (await as(app, s).get(`${API}/summary?academicYearId=${yearId}${q}`).expect(200)).body;

  describe('doc so tien bang chu (dung cho file Word)', () => {
    it.each([
      [0, 'Không đồng'], [1, 'Một đồng'], [15, 'Mười lăm đồng'], [21, 'Hai mươi mốt đồng'], [105, 'Một trăm lẻ năm đồng'],
      [1_500_000, 'Một triệu năm trăm nghìn đồng'], [2_050_000, 'Hai triệu không trăm năm mươi nghìn đồng'],
      [1_000_005, 'Một triệu không trăm lẻ năm đồng'], [1_000_000_000, 'Một tỷ đồng'], [3_250_400_000, 'Ba tỷ hai trăm năm mươi triệu bốn trăm nghìn đồng'],
    ])('%i -> %s', (n, s) => {
      expect(moneyToWords(n)).toBe(s);
    });
    it('tu choi so am, so le, qua lon', () => {
      expect(() => moneyToWords(-1)).toThrow();
      expect(() => moneyToWords(1.5)).toThrow();
      expect(() => moneyToWords(1e12)).toThrow();
    });
    it('dinh dang dau cham ngan cach', () => expect(formatVnd(1_234_567)).toBe('1.234.567'));
  });

  describe('du tru kinh phi', () => {
    it('Doan truong nhap du tru cho cap truong va khoa; khoa chi thay du tru cua minh', async () => {
      const dtn = (await ds.query("SELECT id FROM units WHERE code = 'DTN'"))[0].id;
      const p1 = await plan();
      await plan({ unitId: dtn, content: 'Văn nghệ chào năm học mới', amount: 8_000_000 });
      await plan({ unitId: w.faculty2, content: 'Giải bóng đá khoa KT', amount: 3_000_000 });
      expect(p1).toMatchObject({ content: 'Hội thao sinh viên', amount: 5_000_000, approvedAmount: 0, remaining: 5_000_000, unit: { name: expect.any(String) } });
      const all = (await as(app, admin).get(`${API}/plans?academicYearId=${yearId}`).expect(200)).body;
      expect(all.total).toBe(3);
      const mine = (await as(app, cntt).get(`${API}/plans?academicYearId=${yearId}`).expect(200)).body;
      expect(mine.items.map((i: any) => i.content)).toEqual(['Hội thao sinh viên']);
    });

    it('sua va huy du tru; ghi nhat ky', async () => {
      const p = await plan();
      const u = (await as(app, admin).patch(`${API}/plans/${p.id}`).send({ amount: 6_000_000 }).expect(200)).body;
      expect(u.amount).toBe(6_000_000);
      await as(app, admin).post(`${API}/plans/${p.id}/void`).send({ reason: 'Nhập nhầm' }).expect(200);
      expect((await as(app, admin).get(`${API}/plans?academicYearId=${yearId}`).expect(200)).body.total).toBe(0);
      const actions = (await ds.query("SELECT action FROM audit_logs WHERE entity = 'budget_plan' ORDER BY id")).map((r: any) => r.action);
      expect(actions).toEqual(['BUDGET_PLAN_CREATE', 'BUDGET_PLAN_UPDATE', 'BUDGET_PLAN_VOID']);
    });

    it('TU CHOI: quan ly khoa khong nhap / sua / huy du tru (403)', async () => {
      const p = await plan();
      await plan({}, cntt, 403);
      await as(app, cntt).patch(`${API}/plans/${p.id}`).send({ amount: 1 }).expect(403);
      await as(app, cntt).post(`${API}/plans/${p.id}/void`).send({ reason: 'thử xóa' }).expect(403);
    });

    it('TU CHOI: du lieu xau (so tien, noi dung, truong la, don vi / nam hoc khong ton tai)', async () => {
      await plan({ amount: 0 }, admin, 400);
      await plan({ amount: -5 }, admin, 400);
      await plan({ amount: 1.5 }, admin, 400);
      await plan({ amount: '5000' }, admin, 400);
      await plan({ amount: 1e12 }, admin, 400);
      await plan({ content: 'ab' }, admin, 400);
      await plan({ extra: 'x' }, admin, 400);
      await plan({ unitId: BIG }, admin, 404);
      await plan({ academicYearId: BIG }, admin, 404);
      await as(app, admin).patch(`${API}/plans/${(await plan()).id}`).send({}).expect(400);
    });

    it('TU CHOI: khoa xem du tru khoa khac -> 404; khong co nam hoc -> 400', async () => {
      const p = await plan({ unitId: w.faculty2 });
      await as(app, cntt).get(`${API}/plans?academicYearId=${yearId}&unitId=${w.faculty2}`).expect(404);
      await as(app, kt).get(`${API}/plans?academicYearId=${yearId}&unitId=${w.faculty2}`).expect(200);
      expect(p.id).toBeTruthy();
      await as(app, admin).get(`${API}/plans`).expect(400);
    });

    it('TU CHOI: huy du tru dang co de nghi chi -> 409; nam hoc khoa so -> 409', async () => {
      const p = await plan();
      const e = await expense({ planId: p.id });
      await as(app, admin).post(`${API}/plans/${p.id}/void`).send({ reason: 'thử hủy' }).expect(409);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'không chi nữa' }).expect(200);
      await as(app, admin).post(`${API}/plans/${p.id}/void`).send({ reason: 'đã hủy lệnh chi' }).expect(200);
      await as(app, admin).post(`/api/admin/academic-years/${yearId}/lock`).send({ reason: 'khóa sổ cuối năm' }).expect(200);
      await plan({}, admin, 409);
    });
  });

  describe('de nghi chi va duyet', () => {
    it('lap de nghi lien ket du tru, duyet, tien da chi cua dong du tru tang', async () => {
      const p = await plan();
      const e = await expense({ planId: p.id });
      expect(e).toMatchObject({ status: 'PENDING', warning: null, code: expect.stringMatching(/^ĐNC-\d{4}$/), requesterName: 'Nguyễn Văn A' });
      const ok = await approve(e.id);
      expect(ok).toMatchObject({ status: 'APPROVED', outOfPlan: null, warning: null, approvedByName: expect.any(String) });
      const plans = (await as(app, admin).get(`${API}/plans?academicYearId=${yearId}`).expect(200)).body.items;
      expect(plans[0]).toMatchObject({ approvedAmount: 1_000_000, remaining: 4_000_000 });
    });

    it('CANH BAO: lenh chi khong co du tru -> Chi ngoai ke hoach (ghi toan bo so tien)', async () => {
      const e = await expense({ amount: 2_000_000 });
      expect(e.warning).toBe('NO_PLAN');
      const ok = await approve(e.id);
      expect(ok).toMatchObject({ status: 'APPROVED', outOfPlan: 'NO_PLAN' });
      const list = (await as(app, admin).get(`${API}/expenses?academicYearId=${yearId}&outOfPlan=true`).expect(200)).body;
      expect(list.total).toBe(1);
      expect(list.totalAmount).toBe(2_000_000);
      expect(list.items[0].id).toBe(e.id);
    });

    it('CANH BAO: lenh chi vuot so tien du tru (cong don) -> Chi ngoai ke hoach, ghi ca lenh', async () => {
      const p = await plan({ amount: 5_000_000 });
      const a = await expense({ planId: p.id, amount: 3_000_000 });
      const b = await expense({ planId: p.id, amount: 3_000_000 });
      expect(a.warning).toBeNull();
      expect(b.warning).toBeNull(); // chua co lenh nao duoc duyet nen chua vuot
      expect((await approve(a.id)).outOfPlan).toBeNull();
      const bNow = (await as(app, admin).get(`${API}/expenses/${b.id}`).expect(200)).body;
      expect(bNow.warning).toBe('OVER_AMOUNT'); // 3tr da duyet + 3tr > 5tr
      expect(await approve(b.id)).toMatchObject({ outOfPlan: 'OVER_AMOUNT' });
      const list = (await as(app, admin).get(`${API}/expenses?academicYearId=${yearId}&outOfPlan=true`).expect(200)).body;
      expect(list.items.map((i: any) => i.id)).toEqual([b.id]);
      expect(list.totalAmount).toBe(3_000_000); // ca lenh, khong chi phan vuot
    });

    it('so tien dung bang du tru thi khong bi canh bao', async () => {
      const p = await plan({ amount: 5_000_000 });
      const e = await expense({ planId: p.id, amount: 5_000_000 });
      expect((await approve(e.id)).outOfPlan).toBeNull();
    });

    it('duyet hai lenh cung luc: chi mot lenh khong bi canh bao (khoa dong du tru)', async () => {
      const p = await plan({ amount: 5_000_000 });
      const [a, b] = [await expense({ planId: p.id, amount: 3_000_000 }), await expense({ planId: p.id, amount: 3_000_000 })];
      await Promise.all([approve(a.id), approve(b.id)]);
      const flags: Array<string | null> = (await ds.query('SELECT out_of_plan o FROM expense_requests')).map((r: any) => r.o);
      expect(flags.filter((f) => f === null)).toHaveLength(1);
      expect(flags.filter((f) => f === 'OVER_AMOUNT')).toHaveLength(1);
    });

    it('sua de nghi khi cho duyet, doi / bo lien ket du tru', async () => {
      const p = await plan();
      const e = await expense();
      expect(e.warning).toBe('NO_PLAN');
      const linked = (await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ planId: p.id, amount: 1_500_000 }).expect(200)).body;
      expect(linked).toMatchObject({ amount: 1_500_000, warning: null, plan: { id: p.id } });
      const unlinked = (await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ planId: null }).expect(200)).body;
      expect(unlinked).toMatchObject({ plan: null, warning: 'NO_PLAN' });
    });

    it('TU CHOI: quan ly khoa khong duoc duyet (403); duyet hai lan -> 409', async () => {
      const e = await expense();
      await approve(e.id, cntt, 403);
      await approve(e.id);
      await approve(e.id, admin, 409);
    });

    it('TU CHOI: khoa chi lap de nghi cho don vi trong pham vi; khoa khac thay 404', async () => {
      await expense({ unitId: w.faculty2 }, cntt, 404);
      const e = await expense({ unitId: w.faculty2 }, admin);
      await as(app, cntt).get(`${API}/expenses/${e.id}`).expect(404);
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ amount: 5 }).expect(404);
      await as(app, cntt).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'khoa khac huy' }).expect(404);
      await as(app, cntt).get(`${API}/expenses/${e.id}/export.docx`).expect(404);
      await as(app, kt).get(`${API}/expenses/${e.id}`).expect(200);
      const mine = (await as(app, cntt).get(`${API}/expenses?academicYearId=${yearId}`).expect(200)).body;
      expect(mine.total).toBe(0);
      await as(app, cntt).get(`${API}/expenses?academicYearId=${yearId}&unitId=${w.faculty2}`).expect(404);
    });

    it('TU CHOI: du lieu xau khi lap / sua de nghi', async () => {
      const p2 = await plan({ unitId: w.faculty2 });
      await expense({ amount: 0 }, cntt, 400);
      await expense({ amount: 10.5 }, cntt, 400);
      await expense({ amount: 1e12 }, cntt, 400);
      await expense({ content: '' }, cntt, 400);
      await expense({ requesterName: 'A' }, cntt, 400);
      await expense({ status: 'APPROVED' }, cntt, 400);       // truong la
      await expense({ outOfPlan: 'NO_PLAN' }, cntt, 400);     // khong tu dat co
      await expense({ academicYearId: BIG }, cntt, 404);
      await expense({ planId: BIG }, cntt, 400);              // du tru khong ton tai
      await expense({ planId: p2.id }, cntt, 400);            // du tru cua khoa khac
      const other = await plan({ content: 'Dự trù nằm ở năm học khác' });
      const y2 = (await as(app, admin).post('/api/admin/academic-years').send({ name: '2027–2028', startDate: ymd(Date.now() + 300 * DAY), endDate: ymd(Date.now() + 600 * DAY) }).expect(201)).body.id;
      await as(app, cntt).post(`${API}/expenses`).send({ academicYearId: y2, planId: other.id, content: 'Chi nhầm năm', amount: 1000, requesterName: 'Nguyễn Văn A' }).expect(400);
      const e = await expense();
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({}).expect(400);
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ planId: p2.id }).expect(400);
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ status: 'APPROVED' }).expect(400);
      await as(app, cntt).get(`${API}/expenses/khong-phai-uuid`).expect(400);
    });

    it('TU CHOI: de nghi da duyet khong sua; huy can ly do; khoa khong huy lenh da duyet', async () => {
      const e = await expense();
      await approve(e.id);
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ amount: 5 }).expect(409);
      await as(app, cntt).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'xin hủy' }).expect(403);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({}).expect(400);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'lập sai' }).expect(200);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'hủy lần hai' }).expect(409);
      await approve(e.id, admin, 409);
    });

    it('TU CHOI: nam hoc khoa so thi khong lap / sua / duyet / huy', async () => {
      const e = await expense();
      await as(app, admin).post(`/api/admin/academic-years/${yearId}/lock`).send({ reason: 'khóa sổ cuối năm' }).expect(200);
      await expense({}, cntt, 409);
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ amount: 5 }).expect(409);
      await approve(e.id, admin, 409);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'thử hủy' }).expect(409);
    });

    it('lenh da huy khong tinh vao tong da chi', async () => {
      const e = await expense();
      await approve(e.id);
      expect((await summary()).spent).toBe(1_000_000);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'lập nhầm' }).expect(200);
      expect((await summary()).spent).toBe(0);
    });

    it('ghi nhat ky: lap, sua, duyet, huy', async () => {
      const e = await expense();
      await as(app, cntt).patch(`${API}/expenses/${e.id}`).send({ amount: 2_000_000 }).expect(200);
      await approve(e.id);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'lập nhầm' }).expect(200);
      const rows = await ds.query("SELECT action, reason FROM audit_logs WHERE entity = 'expense_request' ORDER BY id");
      expect(rows.map((r: any) => r.action)).toEqual(['EXPENSE_CREATE', 'EXPENSE_UPDATE', 'EXPENSE_APPROVE', 'EXPENSE_CANCEL']);
      expect(rows[3].reason).toBe('lập nhầm');
    });
  });

  describe('tong ket (trang chu DOAN - HOI PHI)', () => {
    it('tong du tru, da chi, con lai, ty le, chi ngoai ke hoach, theo don vi', async () => {
      expect(await summary()).toMatchObject({ total: 0, spent: 0, remaining: 0, percentSpent: null });
      const p = await plan({ amount: 10_000_000 });
      await plan({ unitId: w.faculty2, content: 'Giải bóng đá khoa KT', amount: 5_000_000 });
      const a = await expense({ planId: p.id, amount: 4_000_000 });
      const b = await expense({ amount: 1_000_000 });             // khong co du tru
      await expense({ planId: p.id, amount: 500_000 });           // dang cho duyet
      await approve(a.id);
      await approve(b.id);
      const s = await summary();
      expect(s).toMatchObject({
        total: 15_000_000, spent: 5_000_000, remaining: 10_000_000, spentInPlan: 4_000_000,
        outOfPlan: { count: 1, total: 1_000_000 }, pending: { count: 1, total: 500_000 },
      });
      expect(s.percentSpent).toBeCloseTo(1 / 3);
      expect(s.byUnit).toHaveLength(2);
      expect(s.byUnit.find((u: any) => u.unitId === w.faculty)).toMatchObject({ total: 10_000_000, spent: 5_000_000 });
    });

    it('chi vuot tong du tru thi con lai am, ty le > 1', async () => {
      await plan({ amount: 1_000_000 });
      await approve((await expense({ amount: 1_500_000 })).id);
      const s = await summary();
      expect(s.remaining).toBe(-500_000);
      expect(s.percentSpent).toBeCloseTo(1.5);
    });

    it('quan ly khoa chi thay so lieu don vi minh; loc theo don vi', async () => {
      await plan({ amount: 10_000_000 });
      await plan({ unitId: w.faculty2, content: 'Giải bóng đá khoa KT', amount: 5_000_000 });
      await approve((await expense({ unitId: w.faculty2, amount: 2_000_000 }, admin)).id);
      const mine = await summary(cntt);
      expect(mine).toMatchObject({ total: 10_000_000, spent: 0 });
      expect(mine.byUnit.map((u: any) => u.unitId)).toEqual([w.faculty]);
      expect(await summary(admin, `&unitId=${w.faculty2}`)).toMatchObject({ total: 5_000_000, spent: 2_000_000 });
      await as(app, cntt).get(`${API}/summary?academicYearId=${yearId}&unitId=${w.faculty2}`).expect(404);
    });

    it('TU CHOI: nam hoc khong ton tai 404; thieu tham so 400; chua dang nhap 401', async () => {
      await as(app, admin).get(`${API}/summary?academicYearId=${BIG}`).expect(404);
      await as(app, admin).get(`${API}/summary`).expect(400);
      await request(app.getHttpServer()).get(`${API}/summary?academicYearId=${yearId}`).expect(401);
    });
  });

  describe('xuat file Word', () => {
    it('xuat duoc file .docx hop le sau khi duyet', async () => {
      const p = await plan();
      const e = await expense({ planId: p.id, amount: 1_500_000, content: 'Mua nước uống Hội thao' });
      await approve(e.id);
      const res = await as(app, cntt).get(`${API}/expenses/${e.id}/export.docx`)
        .buffer(true).parse((r, cb) => { const c: Buffer[] = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
      expect(res.headers['content-type']).toContain('wordprocessingml.document');
      expect(res.headers['content-disposition']).toBe('attachment; filename="giay-de-nghi-chi.docx"');
      const buf = res.body as Buffer;
      expect(buf.subarray(0, 2).toString()).toBe('PK'); // docx la file zip
      // noi dung nam trong word/document.xml (nen deflate): doc lai bang unzip
      const xml = await unzipEntry(buf, 'word/document.xml');
      expect(xml).toContain('PHIẾU ĐỀ NGHỊ CHI');
      expect(xml).toContain('Ban Thường vụ Đoàn trường Cao đẳng Công nghệ Thủ Đức');
      expect(xml).toContain('1.500.000Đ');
      expect(xml).toContain('Một triệu năm trăm nghìn đồng chẵn./.');
      expect(xml).toContain('Tôi tên là: Nguyễn Văn A');
      expect(xml).toContain('Lí do chi: Mua nước uống Hội thao');
      expect(xml).toContain('vanphongdoanhoi@tdc.edu.vn');
      for (const t of ['TM. BTV ĐOÀN TRƯỜNG', 'Phụ trách tài chính', 'Người đề nghị']) expect(xml).toContain(t);
    });

    it('TU CHOI: de nghi chua duyet hoac da huy -> 409; chua dang nhap -> 401; id la -> 404', async () => {
      const e = await expense();
      await as(app, admin).get(`${API}/expenses/${e.id}/export.docx`).expect(409);
      await approve(e.id);
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'lập nhầm' }).expect(200);
      await as(app, admin).get(`${API}/expenses/${e.id}/export.docx`).expect(409);
      await request(app.getHttpServer()).get(`${API}/expenses/${e.id}/export.docx`).expect(401);
      await as(app, admin).get(`${API}/expenses/${BIG}/export.docx`).expect(404);
    });
  });

  describe('nguoi ky tren phieu', () => {
    const docxOf = async (id: string, s: Session = admin) => {
      const res = await as(app, s).get(`${API}/expenses/${id}/export.docx`)
        .buffer(true).parse((r, cb) => { const c: Buffer[] = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
      return unzipEntry(res.body as Buffer, 'word/document.xml');
    };
    const signers = async () => (await as(app, admin).get(`${API}/signers`).expect(200)).body.items as Array<{ id: string; title: string; name: string }>;
    const addSigner = async (o: Record<string, unknown> = {}, status = 201) =>
      (await as(app, admin).post(`${API}/signers`).send({ title: 'Phó Bí thư', name: 'Trần Văn Bình', ...o }).expect(status)).body;

    it('co san hai nguoi ky theo mau; Doan truong them, sua, ngung dung; chuc danh nhieu dong duoc chuan hoa', async () => {
      const first = await signers();
      expect(first.map((s) => s.name)).toEqual(['Tô Thanh My', 'Lê Thị Kim Thanh']);
      expect(first[0].title).toBe('TM. BTV ĐOÀN TRƯỜNG\nBÍ THƯ');
      const s = await addSigner({ title: '  Phó   Bí thư \n\n  Đoàn trường  ', name: ' Trần  Văn Bình ' });
      expect(s).toMatchObject({ title: 'Phó Bí thư\nĐoàn trường', name: 'Trần Văn Bình' });
      expect((await signers()).map((x) => x.name)).toEqual(['Tô Thanh My', 'Lê Thị Kim Thanh', 'Trần Văn Bình']); // them vao cuoi
      const u = (await as(app, admin).patch(`${API}/signers/${s.id}`).send({ name: 'Trần Văn Bảo' }).expect(200)).body;
      expect(u).toMatchObject({ name: 'Trần Văn Bảo', title: 'Phó Bí thư\nĐoàn trường' });
      await as(app, admin).post(`${API}/signers/${s.id}/deactivate`).expect(200);
      expect((await signers()).map((x) => x.name)).toEqual(['Tô Thanh My', 'Lê Thị Kim Thanh']);
      await as(app, admin).patch(`${API}/signers/${s.id}`).send({ name: 'Ai đó' }).expect(404); // da ngung dung
      const log = await ds.query("SELECT action FROM audit_logs WHERE action LIKE 'EXPENSE_SIGNER_%' ORDER BY created_at");
      expect(log.map((l: any) => l.action)).toEqual(expect.arrayContaining(['EXPENSE_SIGNER_CREATE', 'EXPENSE_SIGNER_UPDATE', 'EXPENSE_SIGNER_DEACTIVATE']));
    });

    it('TU CHOI: khoa khong xem / them / sua / ngung dung; chua dang nhap 401; du lieu xau 400; id la 404', async () => {
      const s = await addSigner();
      await as(app, cntt).get(`${API}/signers`).expect(403);
      await as(app, cntt).post(`${API}/signers`).send({ title: 'Kế toán', name: 'Nguyễn Thị Kế' }).expect(403);
      await as(app, cntt).patch(`${API}/signers/${s.id}`).send({ name: 'Người khác' }).expect(403);
      await as(app, cntt).post(`${API}/signers/${s.id}/deactivate`).expect(403);
      await request(app.getHttpServer()).get(`${API}/signers`).expect(401);
      await addSigner({ name: 'A' }, 400);
      await addSigner({ title: 'x' }, 400);
      await addSigner({ title: 123 }, 400);
      await addSigner({ active: false }, 400); // truong la bi tu choi
      await as(app, admin).patch(`${API}/signers/${s.id}`).send({}).expect(400);
      await as(app, admin).patch(`${API}/signers/${BIG}`).send({ name: 'Ai đó' }).expect(404);
      await as(app, admin).post(`${API}/signers/${BIG}/deactivate`).expect(404);
      expect((await signers()).map((x) => x.id)).toContain(s.id); // khong bi doi
    });

    it('duyet khong chon thi chot danh muc hien tai; sau do doi danh muc khong lam doi phieu da duyet', async () => {
      const e = await expense();
      const a = await approve(e.id);
      expect(a.signers).toEqual([
        { title: 'TM. BTV ĐOÀN TRƯỜNG\nBÍ THƯ', name: 'Tô Thanh My' },
        { title: 'Phụ trách tài chính', name: 'Lê Thị Kim Thanh' },
      ]);
      // nguoi ky dau tien nghi viec: ngung dung va thay nguoi moi
      const [first] = await signers();
      await as(app, admin).post(`${API}/signers/${first.id}/deactivate`).expect(200);
      await addSigner({ title: 'TM. BTV ĐOÀN TRƯỜNG\nBÍ THƯ', name: 'Phạm Văn Mới' });
      const xml = await docxOf(e.id);
      expect(xml).toContain('Tô Thanh My'); // phieu cu giu nguoi ky luc duyet
      expect(xml).not.toContain('Phạm Văn Mới');
      // phieu duyet sau thi lay nguoi moi
      const e2 = await expense();
      await approve(e2.id);
      const xml2 = await docxOf(e2.id);
      expect(xml2).toContain('Phạm Văn Mới');
      expect(xml2).not.toContain('Tô Thanh My');
    });

    it('chon nguoi ky rieng luc duyet; xuat Word co du cac cot, cot Nguoi de nghi o cuoi', async () => {
      const e = await expense();
      const a = await approve(e.id, admin, 200);
      expect(a.signers).toHaveLength(2);
      const e2 = await expense({ requesterName: 'Lê Văn Cuối' });
      const res = await as(app, admin).post(`${API}/expenses/${e2.id}/approve`).send({
        signers: [{ title: 'Phó Bí thư', name: 'Trần Văn Bình' }, { title: 'Kế toán', name: 'Võ Thị Kế' }, { title: 'Trưởng ban kiểm tra', name: 'Đỗ Văn Soát' }],
      }).expect(200);
      expect(res.body.signers.map((s: any) => s.name)).toEqual(['Trần Văn Bình', 'Võ Thị Kế', 'Đỗ Văn Soát']);
      const xml = await docxOf(e2.id);
      for (const t of ['Trần Văn Bình', 'Võ Thị Kế', 'Đỗ Văn Soát', 'Phó Bí thư', 'Kế toán', 'Người đề nghị']) expect(xml).toContain(t);
      expect(xml).not.toContain('Tô Thanh My');
      // thu tu cot: nguoi de nghi (ten nguoi lap) dung sau nguoi ky cuoi
      expect(xml.lastIndexOf('Lê Văn Cuối')).toBeGreaterThan(xml.indexOf('Đỗ Văn Soát'));
    });

    it('doi nguoi ky cua phieu da duyet de in lai; ca khi dang cho duyet', async () => {
      const e = await expense();
      const put = (id: string, body: unknown, s: Session = admin, status = 200) => as(app, s).put(`${API}/expenses/${id}/signers`).send(body as object).expect(status);
      const pending = (await put(e.id, { signers: [{ title: 'Phó Bí thư', name: 'Trần Văn Bình' }] })).body;
      expect(pending.signers).toEqual([{ title: 'Phó Bí thư', name: 'Trần Văn Bình' }]);
      expect(pending.status).toBe('PENDING');
      await approve(e.id); // da chon tu truoc... duyet khong gui nguoi ky thi lay danh muc
      const after = (await as(app, admin).get(`${API}/expenses/${e.id}`).expect(200)).body;
      expect(after.status).toBe('APPROVED');
      const redo = (await put(e.id, { signers: [{ title: 'Quyền Bí thư', name: 'Ngô Quyền' }, { title: 'Phụ trách tài chính', name: 'Hà Thị Mới' }] })).body;
      expect(redo.signers.map((s: any) => s.name)).toEqual(['Ngô Quyền', 'Hà Thị Mới']);
      const xml = await docxOf(e.id);
      expect(xml).toContain('Ngô Quyền');
      expect(xml).not.toContain('Tô Thanh My');
      const log = await ds.query("SELECT action FROM audit_logs WHERE action = 'EXPENSE_SIGNERS_SET'");
      expect(log).toHaveLength(2);
    });

    it('TU CHOI: khoa khong doi nguoi ky; 0 hoac qua nhieu nguoi; thieu ten; phieu da huy; truong la; id la', async () => {
      const e = await expense();
      await approve(e.id);
      const ok = { signers: [{ title: 'Phó Bí thư', name: 'Trần Văn Bình' }] };
      const put = (id: string, body: unknown, s: Session, status: number) => as(app, s).put(`${API}/expenses/${id}/signers`).send(body as object).expect(status);
      await put(e.id, ok, cntt, 403);
      await request(app.getHttpServer()).put(`${API}/expenses/${e.id}/signers`).send(ok).expect(401);
      await put(e.id, { signers: [] }, admin, 400);
      await put(e.id, {}, admin, 400);
      const many = Array.from({ length: 6 }, (_, i) => ({ title: 'Chức danh', name: `Người số ${i}` }));
      await put(e.id, { signers: many }, admin, 400);
      await put(e.id, { signers: [{ title: 'Phó Bí thư', name: '' }] }, admin, 400);
      await put(e.id, { signers: [{ title: 'Phó Bí thư', name: 'Trần Văn Bình', role: 'admin' }] }, admin, 400);
      await put(BIG, ok, admin, 404);
      // duyet voi danh sach xau cung bi tu choi, phieu van cho duyet
      const e2 = await expense();
      await as(app, admin).post(`${API}/expenses/${e2.id}/approve`).send({ signers: [] }).expect(400);
      await as(app, admin).post(`${API}/expenses/${e2.id}/approve`).send({ signers: many }).expect(400);
      expect((await as(app, admin).get(`${API}/expenses/${e2.id}`).expect(200)).body.status).toBe('PENDING');
      await as(app, admin).post(`${API}/expenses/${e.id}/cancel`).send({ reason: 'lập nhầm' }).expect(200);
      await put(e.id, ok, admin, 409);
      // phieu giu nguyen sau cac lan bi tu choi
      expect((await ds.query('SELECT signers FROM expense_requests WHERE id = ?', [e.id]))[0].signers).toHaveLength(2);
    });

    it('khoa khong the doi nguoi ky de qua mat cua Doan truong: phieu cua khoa khac van 404/403', async () => {
      const e = await expense();
      await as(app, kt).put(`${API}/expenses/${e.id}/signers`).send({ signers: [{ title: 'Giả', name: 'Người Giả' }] }).expect(403);
    });
  });
});

// doc mot muc trong file zip (docx) - chi can inflate, khong them thu vien
async function unzipEntry(zip: Buffer, name: string): Promise<string> {
  const { inflateRawSync } = await import('zlib');
  let off = 0;
  while (off < zip.length - 30 && zip.readUInt32LE(off) === 0x04034b50) {
    const method = zip.readUInt16LE(off + 8);
    const csize = zip.readUInt32LE(off + 18);
    const nlen = zip.readUInt16LE(off + 26);
    const xlen = zip.readUInt16LE(off + 28);
    const fname = zip.subarray(off + 30, off + 30 + nlen).toString();
    const start = off + 30 + nlen + xlen;
    if (fname === name) {
      const data = zip.subarray(start, start + csize);
      return (method === 0 ? data : inflateRawSync(data)).toString('utf8');
    }
    off = start + csize;
  }
  throw new Error(`khong thay ${name} trong docx`);
}
