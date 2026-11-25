// Muc kiem soat "Ma 4 so" (CODE) = diem danh vao + ma 4 so do BTC doc tai cho nhap ngay luc vao; khong ep diem danh ra, khong ep GPS - dac ta 5.2
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Attendance } from '../src/public/entities/attendance.entity';
import { as, at, checkinBody, createTestApp, deviceCookie, H, openEvent, postCheckin, setupWorld, World } from './public-helpers';

describe('Muc kiem soat Ma 4 so (vao + ma 4 so)', () => {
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

  const code = (o: Record<string, unknown> = {}) => openEvent(w, { controlLevel: 'CODE', ...o });
  const wrongCode = (real: string) => (real === '0000' ? '1111' : '0000');
  const rows = (eventId: string) => w.ds.getRepository(Attendance).count({ where: { eventId } });
  const info = async (token: string) => (await request(app.getHttpServer()).get(`/api/public/events/by-token/${token}`).expect(200)).body;

  it('tao duoc khong can toa do, KHONG ep diem danh ra, tra ma 4 so mot lan', async () => {
    const res = await as(app, w.admin)
      .post('/api/admin/events')
      .send({ title: 'Sự kiện thử', hasDrl: true, drlPoints: 3, startAt: at(H), endAt: at(3 * H), controlLevel: 'CODE' })
      .expect(201);
    expect(res.body.controlLevel).toBe('CODE');
    expect(res.body.requireCheckout).toBe(false);
    expect(res.body.verifyCode).toMatch(/^\d{4}$/);
  });

  it('trang diem danh bao can nhap ma o QR vao; khong co QR ra', async () => {
    const ev = await code();
    expect(ev.outToken).toBeNull();
    expect((await info(ev.token)).verifyCodeRequired).toBe(true);
  });

  it('TU CHOI: thieu ma -> 400 VERIFY_CODE_REQUIRED; ma sai -> 400 VERIFY_CODE_INVALID; khong ghi luot', async () => {
    const ev = await code();
    const cookie = await deviceCookie(app, ev.token);
    const none = await postCheckin(app, cookie, checkinBody(w, ev.token)).expect(400);
    expect(none.body.code).toBe('VERIFY_CODE_REQUIRED');
    const bad = await postCheckin(app, cookie, checkinBody(w, ev.token, { verifyCode: wrongCode(ev.verifyCode!) })).expect(400);
    expect(bad.body.code).toBe('VERIFY_CODE_INVALID');
    expect(await rows(ev.id)).toBe(0);
  });

  it('ma dung -> diem danh vao thanh cong', async () => {
    const ev = await code();
    const cookie = await deviceCookie(app, ev.token);
    await postCheckin(app, cookie, checkinBody(w, ev.token, { verifyCode: ev.verifyCode })).expect(201);
    expect(await rows(ev.id)).toBe(1);
  });

  it('doi sang Thuong thi bo ma 4 so: sinh vien khong can nhap nua', async () => {
    const ev = await code();
    await as(app, w.admin).patch(`/api/admin/events/${ev.id}`).send({ controlLevel: 'NORMAL', reason: 'Đổi hình thức điểm danh' }).expect(200);
    expect((await info(ev.token)).verifyCodeRequired).toBe(false);
    const cookie = await deviceCookie(app, ev.token);
    await postCheckin(app, cookie, checkinBody(w, ev.token)).expect(201);
  });
});
