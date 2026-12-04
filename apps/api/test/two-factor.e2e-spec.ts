// Xac thuc 2 buoc (TOTP) cho tai khoan quan tri - thiet lap, dang nhap 2 buoc, ma khoi phuc, tat, reset, bat buoc theo vai tro
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { codeAt, stepOf } from '../src/auth/totp';
import { as, createTestApp, login, makeUser, PW, resetDb, Session } from './helpers';

const LOGIN = '/api/admin/auth/login';
const LOGIN2 = '/api/admin/auth/login/2fa';

// tao app voi bien moi truong rieng (loadEnv doc luc khoi tao) roi khoi phuc
async function appWith(vars: Record<string, string>): Promise<INestApplication> {
  const old: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    old[k] = process.env[k];
    process.env[k] = vars[k];
  }
  try {
    return await createTestApp();
  } finally {
    for (const k of Object.keys(vars)) {
      if (old[k] === undefined) delete process.env[k];
      else process.env[k] = old[k];
    }
  }
}

describe('Xac thuc 2 buoc (2FA)', () => {
  let app: INestApplication;
  let ds: DataSource;
  const http = () => request(app.getHttpServer());

  const cookieOf = (res: request.Response) => ([] as string[]).concat((res.headers['set-cookie'] as unknown as string[]) ?? []).map((c) => c.split(';')[0]);
  // dua buoc "ma da dung" ve trang de test lap lai duoc trong cung mot cua so 30 giay, roi lay ma hien tai
  const fresh = async (secret: string, email: string) => {
    await ds.query('UPDATE admin_users SET totp_last_step = NULL WHERE email = ?', [email]);
    return codeAt(secret, stepOf(Date.now()));
  };
  // thiet lap day du cho mot TK da dang nhap: tra secret + ma khoi phuc
  async function enable(s: Session, email: string): Promise<{ secret: string; recovery: string[] }> {
    const setup = await as(app, s).post('/api/admin/auth/2fa/setup').expect(200);
    const secret: string = setup.body.secret;
    const res = await as(app, s).post('/api/admin/auth/2fa/enable').send({ code: await fresh(secret, email) }).expect(200);
    return { secret, recovery: res.body.recoveryCodes };
  }
  // dang nhap day du hai buoc, tra phien
  async function login2(email: string, secret: string): Promise<Session> {
    const a = await http().post(LOGIN).send({ email, password: PW }).expect(200);
    const b = await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, code: await fresh(secret, email) }).expect(200);
    return { token: b.body.accessToken, cookie: cookieOf(b)[0], id: b.body.user.id };
  }

  beforeAll(async () => {
    app = await createTestApp();
    ds = await resetDb(app);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    ds = await resetDb(app);
    await makeUser(ds, { email: 'admin@tdc.edu.vn', role: 'SCHOOL_ADMIN' });
    await makeUser(ds, { email: 'cntt@tdc.edu.vn', unit: 'CNTT' });
  });

  describe('thiet lap', () => {
    it('setup tra secret + QR; secret luu DB duoc ma hoa; ma sai khong bat duoc, ma dung bat duoc va tra 10 ma khoi phuc', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      expect((await as(app, s).get('/api/admin/auth/2fa').expect(200)).body).toEqual({ enabled: false, required: false, recoveryCodesLeft: 0 });
      const setup = await as(app, s).post('/api/admin/auth/2fa/setup').expect(200);
      expect(setup.body.secret).toMatch(/^[A-Z2-7]{32}$/);
      expect(setup.body.otpauthUrl).toContain(`secret=${setup.body.secret}`);
      expect(setup.body.otpauthUrl).toContain('algorithm=SHA1');
      expect(setup.body.qrDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(setup.headers['cache-control']).toBe('no-store');

      // [BM] DB khong chua secret ro
      const [row] = await ds.query('SELECT totp_secret_enc AS enc, totp_enabled_at AS at FROM admin_users WHERE email = ?', ['admin@tdc.edu.vn']);
      expect(row.enc).toMatch(/^v1\./);
      expect(row.enc).not.toContain(setup.body.secret);
      expect(row.at).toBeNull(); // chua xac nhan: chua co hieu luc

      // chua xac nhan thi dang nhap van binh thuong
      await login(app, 'admin@tdc.edu.vn');

      const bad = await as(app, s).post('/api/admin/auth/2fa/enable').send({ code: '000000' }).expect(400);
      expect(bad.body.code).toBe('INVALID_TWO_FACTOR_CODE');
      const ok = await as(app, s).post('/api/admin/auth/2fa/enable').send({ code: codeAt(setup.body.secret, stepOf(Date.now())) }).expect(200);
      expect(ok.body.recoveryCodes).toHaveLength(10);
      expect(ok.body.recoveryCodes[0]).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
      // [BM] ma khoi phuc chi luu hash
      const dump = JSON.stringify(await ds.query('SELECT * FROM admin_recovery_codes'));
      expect(dump).not.toContain(ok.body.recoveryCodes[0]);
      expect((await as(app, s).get('/api/admin/auth/2fa').expect(200)).body).toMatchObject({ enabled: true, recoveryCodesLeft: 10 });
      const me = await as(app, s).get('/api/admin/auth/me').expect(200);
      expect(me.body.twoFactorEnabled).toBe(true);
      expect(JSON.stringify(me.body)).not.toMatch(/totp_|totpSecret|secret/i);
    });

    it('TU CHOI: bat lai khi da bat (409); nhat ky ghi TWO_FACTOR_ENABLE khong chua secret / ma', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { secret, recovery } = await enable(s, 'admin@tdc.edu.vn');
      expect((await as(app, s).post('/api/admin/auth/2fa/setup').expect(409)).body.code).toBe('TWO_FACTOR_ALREADY_ENABLED');
      const logs = JSON.stringify(await ds.query("SELECT * FROM audit_logs WHERE action = 'TWO_FACTOR_ENABLE'"));
      expect(logs).toContain('TWO_FACTOR_ENABLE');
      expect(logs).not.toContain(secret);
      expect(logs).not.toContain(recovery[0]);
    });
  });

  describe('dang nhap 2 buoc', () => {
    it('buoc 1 chi tra token tam (khong phien, khong cookie); token tam KHONG dung duoc nhu access token', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      await enable(s, 'admin@tdc.edu.vn');
      const a = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      expect(a.body).toEqual({ twoFactorRequired: true, challengeToken: expect.any(String) });
      expect(cookieOf(a)).toHaveLength(0);
      expect(a.body.accessToken).toBeUndefined();
      await http().get('/api/admin/auth/me').set('Authorization', `Bearer ${a.body.challengeToken}`).expect(401);
      // sai mat khau van nhu cu (khong lo la TK co bat 2FA)
      await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: 'sai-mat-khau-12' }).expect(401);
    });

    it('buoc 2 ma dung -> cap phien (access + cookie refresh); access token goi duoc API', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { secret } = await enable(s, 'admin@tdc.edu.vn');
      const s2 = await login2('admin@tdc.edu.vn', secret);
      expect(s2.cookie).toMatch(/^tdc_rt=/);
      await as(app, s2).get('/api/admin/units').expect(200);
    });

    it('TU CHOI: ma sai (401), token tam gia / sai khoa / het han, thieu ma', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { secret } = await enable(s, 'admin@tdc.edu.vn');
      const a = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      const wrong = (await fresh(secret, 'admin@tdc.edu.vn')) === '000000' ? '111111' : '000000';
      expect((await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, code: wrong }).expect(401)).body.code).toBe('INVALID_TWO_FACTOR_CODE');
      expect((await http().post(LOGIN2).send({ challengeToken: 'khong.phai.token', code: wrong }).expect(401)).body.code).toBe('CHALLENGE_EXPIRED');
      // access token that khong duoc dung lam token buoc 2
      await http().post(LOGIN2).send({ challengeToken: s.token, code: await fresh(secret, 'admin@tdc.edu.vn') }).expect(401);
      await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken }).expect(400);
      expect(await ds.query("SELECT 1 FROM audit_logs WHERE action = 'LOGIN_2FA_FAILED'")).not.toHaveLength(0);
    });

    it('[BM] mot ma khong dung duoc hai lan (chong lap lai)', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { secret } = await enable(s, 'admin@tdc.edu.vn');
      const a = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      const code = await fresh(secret, 'admin@tdc.edu.vn');
      await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, code }).expect(200);
      const b = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      expect((await http().post(LOGIN2).send({ challengeToken: b.body.challengeToken, code }).expect(401)).body.code).toBe('INVALID_TWO_FACTOR_CODE');
    });

    it('[BM] sai 5 lan -> khoa 15 phut, ca ma dung cung bi 429; gui SONG SONG cung khong vuot 5 lan thu', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { secret } = await enable(s, 'admin@tdc.edu.vn');
      const a = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      const good = await fresh(secret, 'admin@tdc.edu.vn');
      const bad = good === '123456' ? '654321' : '123456';
      const res = await Promise.all(Array.from({ length: 30 }, () => http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, code: bad })));
      expect(res.filter((r) => r.status === 401)).toHaveLength(5);
      expect(res.filter((r) => r.status === 429)).toHaveLength(25);
      const locked = await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, code: good }).expect(429);
      expect(locked.body.code).toBe('TWO_FACTOR_LOCKED');
    });
  });

  describe('ma khoi phuc', () => {
    it('dang nhap bang ma khoi phuc duoc MOT lan; viet thuong / bo dau gach van nhan; nhat ky ghi rieng', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { recovery } = await enable(s, 'admin@tdc.edu.vn');
      const a = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      const r = await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, recoveryCode: recovery[0].toLowerCase().replace('-', '') }).expect(200);
      expect(r.body.accessToken).toEqual(expect.any(String));
      const b = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      await http().post(LOGIN2).send({ challengeToken: b.body.challengeToken, recoveryCode: recovery[0] }).expect(401);
      await http().post(LOGIN2).send({ challengeToken: b.body.challengeToken, recoveryCode: recovery[1] }).expect(200);
      expect(await ds.query("SELECT 1 FROM audit_logs WHERE action = 'LOGIN_RECOVERY_CODE'")).toHaveLength(2);
      expect((await as(app, { token: r.body.accessToken, cookie: '', id: '' }).get('/api/admin/auth/2fa').expect(200)).body.recoveryCodesLeft).toBe(8);
    });

    it('tao lai ma khoi phuc: can mat khau + ma; ma cu het hieu luc', async () => {
      const s = await login(app, 'admin@tdc.edu.vn');
      const { secret, recovery } = await enable(s, 'admin@tdc.edu.vn');
      await as(app, s).post('/api/admin/auth/2fa/recovery-codes').send({ password: 'sai-mat-khau-12', code: await fresh(secret, 'admin@tdc.edu.vn') }).expect(400);
      const res = await as(app, s).post('/api/admin/auth/2fa/recovery-codes').send({ password: PW, code: await fresh(secret, 'admin@tdc.edu.vn') }).expect(200);
      expect(res.body.recoveryCodes).toHaveLength(10);
      const a = await http().post(LOGIN).send({ email: 'admin@tdc.edu.vn', password: PW }).expect(200);
      await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, recoveryCode: recovery[0] }).expect(401);
      await http().post(LOGIN2).send({ challengeToken: a.body.challengeToken, recoveryCode: res.body.recoveryCodes[0] }).expect(200);
    });
  });

  describe('tat 2FA', () => {
    it('can dung mat khau + ma; thanh cong thi dang nhap lai mot buoc nhu cu', async () => {
      const s = await login(app, 'cntt@tdc.edu.vn');
      const { secret } = await enable(s, 'cntt@tdc.edu.vn');
      await as(app, s).post('/api/admin/auth/2fa/disable').send({ password: 'sai-mat-khau-12', code: await fresh(secret, 'cntt@tdc.edu.vn') }).expect(400);
      await as(app, s).post('/api/admin/auth/2fa/disable').send({ password: PW }).expect(400); // thieu ma
      await as(app, s).post('/api/admin/auth/2fa/disable').send({ password: PW, code: await fresh(secret, 'cntt@tdc.edu.vn') }).expect(204);
      await login(app, 'cntt@tdc.edu.vn');
      const [row] = await ds.query('SELECT totp_secret_enc AS e FROM admin_users WHERE email = ?', ['cntt@tdc.edu.vn']);
      expect(row.e).toBeNull();
      expect(await ds.query('SELECT 1 FROM admin_recovery_codes')).toHaveLength(0);
    });
  });

  describe('Doan truong dat lai 2FA cho nguoi khac', () => {
    it('reset: xoa 2FA, dang xuat moi phien cua TK do, ghi nhat ky kem ly do; TK do dang nhap mot buoc', async () => {
      const u = await login(app, 'cntt@tdc.edu.vn');
      const { secret } = await enable(u, 'cntt@tdc.edu.vn');
      const sess = await login2('cntt@tdc.edu.vn', secret);
      const admin = await login(app, 'admin@tdc.edu.vn');
      await as(app, admin).post(`/api/admin/users/${u.id}/reset-2fa`).send({ reason: 'Mất điện thoại' }).expect(204);
      await login(app, 'cntt@tdc.edu.vn');
      await http().post('/api/admin/auth/refresh').set('Cookie', sess.cookie).expect(401); // phien cu bi thu hoi
      const [log] = await ds.query("SELECT reason FROM audit_logs WHERE action = 'TWO_FACTOR_RESET'");
      expect(log.reason).toBe('Mất điện thoại');
    });

    it('TU CHOI: quan ly khoa goi reset (403); tu reset chinh minh (400)', async () => {
      const m = await login(app, 'cntt@tdc.edu.vn');
      const admin = await login(app, 'admin@tdc.edu.vn');
      await as(app, m).post(`/api/admin/users/${admin.id}/reset-2fa`).send({ reason: 'Thử nghiệm' }).expect(403);
      expect((await as(app, admin).post(`/api/admin/users/${admin.id}/reset-2fa`).send({ reason: 'Thử nghiệm' }).expect(400)).body.code).toBe('SELF_ACTION');
    });
  });

  describe('bat buoc theo vai tro (REQUIRE_2FA=school_admin)', () => {
    let req: INestApplication;
    beforeAll(async () => {
      req = await appWith({ REQUIRE_2FA: 'school_admin' });
    });
    afterAll(async () => {
      await req.close();
    });

    it('QTV Doan truong chua bat 2FA: dang nhap duoc nhung chi goi duoc API thiet lap; bat xong thi dung API binh thuong; khong tat duoc', async () => {
      await resetDb(req);
      const db = req.get(DataSource);
      await makeUser(db, { email: 'admin@tdc.edu.vn', role: 'SCHOOL_ADMIN' });
      await makeUser(db, { email: 'cntt@tdc.edu.vn', unit: 'CNTT' });
      const s = await login(req, 'admin@tdc.edu.vn');
      const me = await as(req, s).get('/api/admin/auth/me').expect(200);
      expect(me.body).toMatchObject({ twoFactorRequired: true, twoFactorEnabled: false });
      const blocked = await as(req, s).get('/api/admin/events').expect(403);
      expect(blocked.body.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
      await as(req, s).get('/api/admin/users').expect(403);

      const setup = await as(req, s).post('/api/admin/auth/2fa/setup').expect(200);
      await as(req, s).post('/api/admin/auth/2fa/enable').send({ code: codeAt(setup.body.secret, stepOf(Date.now())) }).expect(200);
      await as(req, s).get('/api/admin/events').expect(200);

      const secret = setup.body.secret as string;
      await db.query('UPDATE admin_users SET totp_last_step = NULL');
      const off = await as(req, s).post('/api/admin/auth/2fa/disable').send({ password: PW, code: codeAt(secret, stepOf(Date.now())) }).expect(403);
      expect(off.body.code).toBe('TWO_FACTOR_REQUIRED');

      // vai tro khac khong bi anh huong
      const m = await login(req, 'cntt@tdc.edu.vn');
      await as(req, m).get('/api/admin/events').expect(200);
      expect((await as(req, m).get('/api/admin/auth/me').expect(200)).body.twoFactorRequired).toBe(false);
    });
  });

  it('REQUIRE_2FA sai gia tri -> ung dung khong khoi dong', async () => {
    await expect(appWith({ REQUIRE_2FA: 'moi-nguoi' })).rejects.toThrow('REQUIRE_2FA');
  });
});
