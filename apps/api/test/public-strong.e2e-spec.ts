// Muc kiem soat "Manh" = Chat + ma QR dinh vi (bat buoc toa do GPS) + ma 4 so ngay luc diem danh vao - dac ta 5.2
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { Attendance } from '../src/public/entities/attendance.entity';
import { as, at, checkinBody, createTestApp, deviceCookie, H, openEvent, postCheckin, setupWorld, World } from './public-helpers';

const GEO = { latitude: 10.85, longitude: 106.77, radiusM: 100 };
const HERE = { lat: 10.85, lng: 106.77, accuracyM: 10 };
const FAR = { lat: 10.95, lng: 106.77, accuracyM: 10 };

describe('Muc kiem soat Manh', () => {
  let app: INestApplication;
  let w: World;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    w = await setupWorld(app);
  });

  const strong = () => openEvent(w, { drlPoints: 8, controlLevel: 'STRONG', ...GEO });
  const wrongCode = (real: string) => (real === '0000' ? '1111' : '0000');
  const rows = (eventId: string) => w.ds.getRepository(Attendance).count({ where: { eventId } });
  const create = (o: Record<string, unknown>) =>
    as(app, w.admin).post('/api/admin/events').send({ title: 'Sự kiện thử', hasDrl: true, drlPoints: 3, startAt: at(H), endAt: at(3 * H), ...o });
  const out = (cookie: string, body: object) => request(app.getHttpServer()).post('/api/public/checkout').set('Cookie', cookie).send(body);

  describe('tao / sua su kien (quan tri)', () => {
    it('muc Manh co toa do: tao duoc, tu bat diem danh ra, tra ma 4 so mot lan', async () => {
      const res = await create({ controlLevel: 'STRONG', ...GEO }).expect(201);
      expect(res.body.controlLevel).toBe('STRONG');
      expect(res.body.requireCheckout).toBe(true);
      expect(res.body.verifyCode).toMatch(/^\d{4}$/);
    });

    it('TU CHOI: muc Manh thieu toa do -> 400 STRONG_REQUIRES_GEO, khong tao su kien', async () => {
      const res = await create({ controlLevel: 'STRONG' }).expect(400);
      expect(res.body.code).toBe('STRONG_REQUIRES_GEO');
      const list = await as(app, w.admin).get('/api/admin/events').expect(200);
      expect(list.body.items).toHaveLength(0);
    });

    it('TU CHOI: doi su kien Thuong khong co toa do len Manh, hoac xoa toa do cua su kien Manh -> 400', async () => {
      const plain = (await create({}).expect(201)).body;
      const r1 = await as(app, w.admin).patch(`/api/admin/events/${plain.id}`).send({ controlLevel: 'STRONG' }).expect(400);
      expect(r1.body.code).toBe('STRONG_REQUIRES_GEO');

      const ev = (await create({ controlLevel: 'STRONG', ...GEO }).expect(201)).body;
      const r2 = await as(app, w.admin).patch(`/api/admin/events/${ev.id}`).send({ latitude: null, longitude: null, radiusM: null }).expect(400);
      expect(r2.body.code).toBe('STRONG_REQUIRES_GEO');
      const still = await as(app, w.admin).get(`/api/admin/events/${ev.id}`).expect(200);
      expect(still.body.latitude).toBe(GEO.latitude); // khong bi xoa
    });

    it('doi Thuong sang Manh khi gui kem toa do: duoc; tu bat diem danh ra va sinh ma 4 so', async () => {
      const plain = (await create({}).expect(201)).body;
      expect(plain.verifyCode).toBeNull();
      const res = await as(app, w.admin).patch(`/api/admin/events/${plain.id}`).send({ controlLevel: 'STRONG', ...GEO }).expect(200);
      expect(res.body.requireCheckout).toBe(true);
      expect(res.body.verifyCode).toMatch(/^\d{4}$/);
    });

    it('TU CHOI: muc kiem soat la / tat diem danh ra o muc Manh -> 400', async () => {
      await create({ controlLevel: 'EXTREME', ...GEO }).expect(400);
      const res = await create({ controlLevel: 'STRONG', requireCheckout: false, ...GEO }).expect(400);
      expect(res.body.code).toBe('TIGHT_REQUIRES_CHECKOUT');
    });

    it('doi ma 4 so duoc o muc Manh; muc Thuong van bi tu choi (409 NOT_TIGHT)', async () => {
      const ev = await strong();
      const res = await as(app, w.admin).post(`/api/admin/events/${ev.id}/verify-code/rotate`).send({ reason: 'Lộ mã' }).expect(200);
      expect(res.body.verifyCode).toMatch(/^\d{4}$/);
      const plain = await openEvent(w);
      const r2 = await as(app, w.admin).post(`/api/admin/events/${plain.id}/verify-code/rotate`).send({ reason: 'Thử' }).expect(409);
      expect(r2.body.code).toBe('NOT_TIGHT');
    });
  });

  describe('diem danh vao (sinh vien)', () => {
    const info = async (token: string) => (await request(app.getHttpServer()).get(`/api/public/events/by-token/${token}`).expect(200)).body;

    it('trang diem danh bao can nhap ma o QR vao (Manh), QR ra (Chat / Manh); muc Thuong khong can', async () => {
      const s = await strong();
      expect((await info(s.token)).verifyCodeRequired).toBe(true);
      expect((await info(s.outToken!)).verifyCodeRequired).toBe(true);
      const t = await openEvent(w, { drlPoints: 8, controlLevel: 'TIGHT' });
      expect((await info(t.token)).verifyCodeRequired).toBe(false);
      expect((await info(t.outToken!)).verifyCodeRequired).toBe(true);
      expect((await info((await openEvent(w)).token)).verifyCodeRequired).toBe(false);
    });

    it('TU CHOI: thieu ma -> 400 VERIFY_CODE_REQUIRED, khong ghi luot', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      const res = await postCheckin(app, cookie, checkinBody(w, ev.token, HERE)).expect(400);
      expect(res.body.code).toBe('VERIFY_CODE_REQUIRED');
      expect(await rows(ev.id)).toBe(0);
    });

    it('TU CHOI: ma sai -> 400 VERIFY_CODE_INVALID kem so lan con lai; ma khong dung dinh dang -> 400', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      const res = await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: wrongCode(ev.verifyCode!) })).expect(400);
      expect(res.body.code).toBe('VERIFY_CODE_INVALID');
      expect(res.body.attemptsLeft).toBe(4);
      await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: '12a4' })).expect(400);
      expect(await rows(ev.id)).toBe(0);
    });

    it('dung ma + dung vi tri: diem danh duoc, ma sai truoc do khong anh huong', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: wrongCode(ev.verifyCode!) })).expect(400);
      const ok = await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: ev.verifyCode })).expect(201);
      expect(ok.body.attendance.mssv).toMatch(/^24211TM/);
      expect(await rows(ev.id)).toBe(1);
    });

    it('TU CHOI: dung ma nhung ngoai ban kinh / khong gui GPS -> 400 (ma QR + ma bi mat deu phai du)', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      const far = await postCheckin(app, cookie, checkinBody(w, ev.token, { ...FAR, verifyCode: ev.verifyCode })).expect(400);
      expect(far.body.code).toBe('GPS_OUTSIDE');
      const none = await postCheckin(app, cookie, checkinBody(w, ev.token, { verifyCode: ev.verifyCode })).expect(400);
      expect(none.body.code).toBe('GPS_REQUIRED');
      expect(await rows(ev.id)).toBe(0);
    });

    it('TU CHOI: sai 5 lan -> khoa thiet bi, ca ma dung cung bi 429 CODE_LOCKED; thiet bi khac van diem danh duoc', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      const bad = wrongCode(ev.verifyCode!);
      for (let i = 0; i < 5; i++) {
        const r = await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: bad })).expect(400);
        expect(r.body.attemptsLeft).toBe(4 - i);
      }
      const locked = await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: ev.verifyCode })).expect(429);
      expect(locked.body.code).toBe('CODE_LOCKED');
      expect(await rows(ev.id)).toBe(0);
      const other = await deviceCookie(app, ev.token);
      await postCheckin(app, other, checkinBody(w, ev.token, { ...HERE, verifyCode: ev.verifyCode })).expect(201);
    });

    it('TU CHOI: su kien bi tam dung nhap ma (qua nhieu lan sai toan su kien) -> 429 CODE_ENTRY_PAUSED ke ca ma dung', async () => {
      const ev = await strong();
      await w.ds.query('INSERT INTO event_code_failures (event_id, window_started_at, fail_count) VALUES (?, ?, 500)', [ev.id, new Date()]);
      const cookie = await deviceCookie(app, ev.token);
      const res = await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: ev.verifyCode })).expect(429);
      expect(res.body.code).toBe('CODE_ENTRY_PAUSED');
      expect(await rows(ev.id)).toBe(0);
    });

    it('[BM] mot IP sai qua 30 lan: bi chan 429 CODE_LOCKED ke ca ma dung, doi cookie khong giup; chi cong 30 vao tran chung', async () => {
      const ev = await strong();
      const bad = wrongCode(ev.verifyCode!);
      // 6 thiet bi moi x 5 lan sai (moi thiet bi toi da 5 lan) = 30 lan tu cung mot IP
      for (let d = 0; d < 6; d++) {
        const cookie = await deviceCookie(app, ev.token);
        for (let i = 0; i < 5; i++) await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: bad })).expect(400);
      }
      const fresh = await deviceCookie(app, ev.token);
      const res = await postCheckin(app, fresh, checkinBody(w, ev.token, { ...HERE, verifyCode: ev.verifyCode })).expect(429);
      expect(res.body.code).toBe('CODE_LOCKED');
      expect(await rows(ev.id)).toBe(0);
      const [row] = await w.ds.query('SELECT fail_count AS n FROM event_code_failures WHERE event_id = ?', [ev.id]);
      expect(Number(row.n)).toBe(30); // bi chan thi khong cong them vao tran chung
    });

    it('ma sai duoc tinh vao tran chung cua su kien (bang event_code_failures tang)', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: wrongCode(ev.verifyCode!) })).expect(400);
      const [row] = await w.ds.query('SELECT fail_count AS n FROM event_code_failures WHERE event_id = ?', [ev.id]);
      expect(Number(row.n)).toBe(1);
    });

    it('muc Thuong va Chat khong bi doi: diem danh vao khong can ma', async () => {
      for (const level of ['NORMAL', 'TIGHT']) {
        const ev = await openEvent(w, { drlPoints: level === 'TIGHT' ? 8 : 3, controlLevel: level });
        const cookie = await deviceCookie(app, ev.token);
        await postCheckin(app, cookie, checkinBody(w, ev.token)).expect(201);
      }
    });
  });

  describe('diem danh ra (sinh vien)', () => {
    it('muc Manh: diem danh ra can ma 4 so + vi tri; thieu / sai -> 400, dung -> 201', async () => {
      const ev = await strong();
      const cookie = await deviceCookie(app, ev.token);
      await postCheckin(app, cookie, checkinBody(w, ev.token, { ...HERE, verifyCode: ev.verifyCode })).expect(201);

      const missing = await out(cookie, { token: ev.outToken, idempotencyKey: randomUUID(), ...HERE }).expect(400);
      expect(missing.body.code).toBe('VERIFY_CODE_REQUIRED');
      const wrong = await out(cookie, { token: ev.outToken, idempotencyKey: randomUUID(), ...HERE, verifyCode: wrongCode(ev.verifyCode!) }).expect(400);
      expect(wrong.body.code).toBe('VERIFY_CODE_INVALID');
      const far = await out(cookie, { token: ev.outToken, idempotencyKey: randomUUID(), ...FAR, verifyCode: ev.verifyCode }).expect(400);
      expect(far.body.code).toBe('GPS_OUTSIDE');
      const ok = await out(cookie, { token: ev.outToken, idempotencyKey: randomUUID(), ...HERE, verifyCode: ev.verifyCode }).expect(201);
      expect(ok.body.attendance.checkoutAt).not.toBeNull();
    });
  });
});
