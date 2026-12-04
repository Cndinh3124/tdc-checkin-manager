// Gan co dung chung dien thoai (diem danh ho): DEVICE_MULTI_MSSV doi xung + vai tro, SHARED_PHONE (khong dung IP), xuat Excel
import { INestApplication } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import ExcelJS from 'exceljs';
import { pickOwner, PhoneRow, roleOf, sharedPhoneMatch } from '../src/public/flag-rules';
import { as, checkinAs, checkinBody, createTestApp, deviceCookie, flagsOf, openEvent, postCheckin, runWorker, setupWorld, World } from './public-helpers';

describe('Dung chung dien thoai', () => {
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

  const GEO = { latitude: 10.85, longitude: 106.77, radiusM: 500 };
  const HERE = { lat: 10.85, lng: 106.77, accuracyM: 10 };
  const ownFp = () => ({ fingerprint: `fp-rieng-${randomUUID()}` });
  // diem danh that bi chan khi cung fingerprint + IP (SHARED_PHONE o checkin.service), nen test dua fingerprint chung vao DB
  const shareFingerprint = (raw: string, ids: string[]) =>
    w.ds.query(
      `UPDATE devices SET fingerprint_hash = ? WHERE id IN (SELECT device_id FROM attendances WHERE id IN (${ids.map(() => '?').join(',')}))`,
      [createHash('sha256').update(raw).digest('hex'), ...ids],
    );
  const flagRow = async (attendanceId: string, code: string) =>
    (await w.ds.query('SELECT detail_json AS j FROM attendance_flags WHERE attendance_id = ? AND code = ?', [attendanceId, code]))[0]?.j;
  const flags = (id: string) => flagsOf(w.ds, id);
  const rerun = async () => {
    await w.ds.query("UPDATE attendance_jobs SET status = 'PENDING', run_at = NOW(3)");
    await runWorker(app);
  };

  describe('ham thuan', () => {
    const row = (o: Partial<PhoneRow>): PhoneRow => ({
      id: 'x', mssv: 'A', deviceId: 'd1', checkinAt: 1_000_000, deviceFirstSeenAt: 1_000_000, lat: 10.85, lng: 106.77, ...o,
    });

    it('pickOwner: nhieu su kien nhat; hoa thi nguoi som hon; khong ai co lich su hoac khong co doi thu -> null', () => {
      expect(pickOwner([{ mssv: 'A', count: 3, firstAt: 5 }, { mssv: 'B', count: 1, firstAt: 1 }])).toBe('A');
      expect(pickOwner([{ mssv: 'A', count: 1, firstAt: 9 }, { mssv: 'B', count: 1, firstAt: 2 }])).toBe('B');
      expect(pickOwner([{ mssv: 'A', count: 1, firstAt: 2 }, { mssv: 'B', count: 1, firstAt: 2 }])).toBeNull();
      expect(pickOwner([{ mssv: 'A', count: 0, firstAt: 2 }, { mssv: 'B', count: 0, firstAt: 1 }])).toBeNull();
      expect(pickOwner([{ mssv: 'A', count: 4, firstAt: 2 }])).toBeNull();
      expect(roleOf('A', 'A')).toBe('OWNER');
      expect(roleOf('B', 'A')).toBe('SUSPECT');
      expect(roleOf('B', null)).toBe('UNKNOWN');
    });

    it('sharedPhoneMatch: gan + sat gio + co thiet bi moi thi khop; thieu GPS, xa, lech gio, hai may cu thi khong', () => {
      const a = row({ id: 'a', mssv: 'A', deviceId: 'd1' });
      const b = row({ id: 'b', mssv: 'B', deviceId: 'd2', checkinAt: 1_030_000, deviceFirstSeenAt: 1_030_000 });
      expect(sharedPhoneMatch(a, b)?.distanceM).toBe(0);
      expect(sharedPhoneMatch(a, { ...b, lat: null })).toBeUndefined();
      expect(sharedPhoneMatch(a, { ...b, lat: 10.851 })).toBeUndefined(); // ~110 m
      expect(sharedPhoneMatch(a, { ...b, checkinAt: 1_000_000 + 121_000, deviceFirstSeenAt: 1_000_000 + 121_000 })).toBeUndefined();
      expect(sharedPhoneMatch({ ...a, deviceFirstSeenAt: 1 }, { ...b, deviceFirstSeenAt: 1 })).toBeUndefined();
      expect(sharedPhoneMatch(a, { ...b, mssv: 'A' })).toBeUndefined();
      expect(sharedPhoneMatch(a, { ...b, deviceId: 'd1' })).toBeUndefined();
    });
  });

  describe('DEVICE_MULTI_MSSV doi xung (cung ma thiet bi, khac su kien)', () => {
    it('gan co CA HAI ben kem vai tro: chu may (nhieu su kien nhat) va nguoi nghi duoc diem danh ho', async () => {
      const e1 = await openEvent(w);
      const e2 = await openEvent(w);
      const e3 = await openEvent(w);
      const cookie = await deviceCookie(app, e1.token);
      const own1 = (await postCheckin(app, cookie, checkinBody(w, e1.token, { mssv: '24211TM1001', fullName: 'Nguyễn Chủ Máy' })).expect(201)).body.attendance;
      const own2 = (await postCheckin(app, cookie, checkinBody(w, e2.token, { mssv: '24211TM1001', fullName: 'Nguyễn Chủ Máy' })).expect(201)).body.attendance;
      const proxied = (await postCheckin(app, cookie, checkinBody(w, e3.token, { mssv: '24211TM9876', fullName: 'Lê Vắng Mặt' })).expect(201)).body.attendance;
      await runWorker(app);

      const suspect = await flagRow(proxied.id, 'DEVICE_MULTI_MSSV');
      expect(suspect.role).toBe('SUSPECT');
      expect(suspect.others).toEqual([expect.objectContaining({ mssv: '24211TM1001', fullName: 'Nguyễn Chủ Máy', role: 'OWNER', events: 2 })]);
      // luot gan nhat cua chu may cung bi gan co, kem chi tiet nguoc lai
      expect(await flags(own2.id)).toContain('DEVICE_MULTI_MSSV');
      expect(await flags(own1.id)).not.toContain('DEVICE_MULTI_MSSV');
      const owner = await flagRow(own2.id, 'DEVICE_MULTI_MSSV');
      expect(owner.role).toBe('OWNER');
      expect(owner.others).toEqual([expect.objectContaining({ mssv: '24211TM9876', role: 'SUSPECT' })]);
    });

    it('khong ro chu may (moi ben mot su kien, cung gio) -> UNKNOWN, khong doan bua', async () => {
      const e1 = await openEvent(w);
      const e2 = await openEvent(w);
      const cookie = await deviceCookie(app, e1.token);
      const a = (await postCheckin(app, cookie, checkinBody(w, e1.token, { mssv: '24211TM2001' })).expect(201)).body.attendance;
      const b = (await postCheckin(app, cookie, checkinBody(w, e2.token, { mssv: '24211TM2999' })).expect(201)).body.attendance;
      // dua hai luot ve cung thoi diem de hoa hoan toan
      await w.ds.query('UPDATE attendances SET checkin_at = ?', [new Date('2026-03-01T01:00:00Z')]);
      await w.ds.query('UPDATE student_devices SET first_seen_at = ?', [new Date('2026-03-01T01:00:00Z')]);
      await rerun();
      expect((await flagRow(a.id, 'DEVICE_MULTI_MSSV')).role).toBe('UNKNOWN');
      expect((await flagRow(b.id, 'DEVICE_MULTI_MSSV')).role).toBe('UNKNOWN');
    });
  });

  describe('SHARED_PHONE (cung dien thoai, khac cookie, khong dung IP)', () => {
    // A diem danh tren may chinh, B dung tab an danh cua cung dien thoai -> cookie khac, fingerprint giong
    async function pair(opts: { bGps?: object | null; aGps?: object; gapSec?: number } = {}) {
      const ev = await openEvent(w, GEO);
      const a = await checkinAs(w, ev.token, { mssv: '24211TM3001', fullName: 'Chủ Máy A', ...(opts.aGps ?? HERE), ...ownFp() });
      const bGps = opts.bGps === null ? {} : opts.bGps ?? HERE;
      const b = await checkinAs(w, ev.token, { mssv: '24211TM3002', fullName: 'Nghi Ngờ B', ...bGps, ...ownFp() });
      await shareFingerprint('fp-cung-mot-dien-thoai', [a.attendance.id, b.attendance.id]);
      if (opts.gapSec) await w.ds.query('UPDATE attendances SET checkin_at = checkin_at - INTERVAL ? SECOND WHERE id = ?', [opts.gapSec, a.attendance.id]);
      return { ev, a, b };
    }

    it('gan co ca hai luot kem chi tiet; chua co lich su thi vai tro UNKNOWN', async () => {
      const { a, b } = await pair();
      await runWorker(app);
      for (const [x, y] of [[a, b], [b, a]] as const) {
        expect(await flags(x.attendance.id)).toContain('SHARED_PHONE');
        const d = await flagRow(x.attendance.id, 'SHARED_PHONE');
        expect(d.role).toBe('UNKNOWN');
        expect(d.others).toEqual([expect.objectContaining({ mssv: y.attendance.mssv, distanceM: 0 })]);
      }
      // [BM] khong ghi toa do vao chi tiet co
      const all = JSON.stringify(await w.ds.query("SELECT detail_json FROM attendance_flags WHERE code = 'SHARED_PHONE'"));
      expect(all).not.toContain('10.85');
      expect(all).not.toContain('106.77');
    });

    it('chu may = nguoi da diem danh bang fingerprint nay o su kien khac; nguoi con lai la nghi diem danh ho', async () => {
      const old = await openEvent(w);
      const cookieA = await deviceCookie(app, old.token);
      const hist = (await postCheckin(app, cookieA, checkinBody(w, old.token, { mssv: '24211TM3001', ...ownFp() })).expect(201)).body.attendance;
      const ev = await openEvent(w, GEO);
      const a = (await postCheckin(app, cookieA, checkinBody(w, ev.token, { mssv: '24211TM3001', ...HERE, ...ownFp() })).expect(201)).body.attendance;
      const b = await checkinAs(w, ev.token, { mssv: '24211TM3002', ...HERE, ...ownFp() }); // tab an danh: cookie moi
      await shareFingerprint('fp-may-cua-A', [hist.id, a.id, b.attendance.id]);
      await runWorker(app);
      expect((await flagRow(a.id, 'SHARED_PHONE')).role).toBe('OWNER');
      expect((await flagRow(b.attendance.id, 'SHARED_PHONE')).role).toBe('SUSPECT');
    });

    it('KHONG gan co khi: thieu GPS, xa nhau, cach nhau hon 2 phut, hoac ca hai deu la may cu', async () => {
      // su kien co toa do da chan cung thieu GPS (GPS_REQUIRED), nen truong hop thieu GPS chi xay ra o su kien khong co toa do
      const open = await openEvent(w);
      const a1 = await checkinAs(w, open.token, { mssv: '24211TM3101', ...ownFp() });
      const b1 = await checkinAs(w, open.token, { mssv: '24211TM3102', ...ownFp() });
      await shareFingerprint('fp-khong-gps', [a1.attendance.id, b1.attendance.id]);
      await runWorker(app);
      expect(await flags(a1.attendance.id)).not.toContain('SHARED_PHONE');

      const far = await pair({ bGps: { lat: 10.852, lng: 106.77, accuracyM: 10 } }); // ~220 m
      await runWorker(app);
      expect(await flags(far.a.attendance.id)).not.toContain('SHARED_PHONE');

      const slow = await pair({ gapSec: 300 });
      await runWorker(app);
      expect(await flags(slow.a.attendance.id)).not.toContain('SHARED_PHONE');
      expect(await flags(slow.b.attendance.id)).not.toContain('SHARED_PHONE');
    });

    it('hai may cu (da co cookie tu truoc) o cung cho khong bi gan co', async () => {
      const old = await openEvent(w);
      const ca = await deviceCookie(app, old.token);
      const cb = await deviceCookie(app, old.token);
      await postCheckin(app, ca, checkinBody(w, old.token, { mssv: '24211TM3201', ...ownFp() })).expect(201);
      await postCheckin(app, cb, checkinBody(w, old.token, { mssv: '24211TM3202', ...ownFp() })).expect(201);
      const ev = await openEvent(w, GEO);
      const a = (await postCheckin(app, ca, checkinBody(w, ev.token, { mssv: '24211TM3201', ...HERE, ...ownFp() })).expect(201)).body.attendance;
      const b = (await postCheckin(app, cb, checkinBody(w, ev.token, { mssv: '24211TM3202', ...HERE, ...ownFp() })).expect(201)).body.attendance;
      await shareFingerprint('fp-hai-may-cu', [a.id, b.id]);
      await runWorker(app);
      expect(await flags(a.id)).not.toContain('SHARED_PHONE');
      expect(await flags(b.id)).not.toContain('SHARED_PHONE');
    });

    it('bo IP: hai luot khac IP van bi gan co (IP 3G/4G tuy y doi)', async () => {
      const { a, b } = await pair();
      await w.ds.query("UPDATE attendances SET ip = '10.1.1.1' WHERE id = ?", [a.attendance.id]);
      await w.ds.query("UPDATE attendances SET ip = '172.16.9.9' WHERE id = ?", [b.attendance.id]);
      await runWorker(app);
      expect(await flags(a.attendance.id)).toContain('SHARED_PHONE');
      expect(await flags(b.attendance.id)).toContain('SHARED_PHONE');
    });

    it('chay lai khong nhan doi co; ba nguoi cung may thi chi tiet cap nhat du ca hai nguoi con lai', async () => {
      const ev = await openEvent(w, GEO);
      const people = [] as Array<{ attendance: { id: string; mssv: string } }>;
      for (const m of ['24211TM3301', '24211TM3302', '24211TM3303']) people.push(await checkinAs(w, ev.token, { mssv: m, ...HERE, ...ownFp() }));
      await shareFingerprint('fp-ba-nguoi', people.map((p) => p.attendance.id));
      await runWorker(app);
      await rerun();
      for (const p of people) {
        expect(Number((await w.ds.query("SELECT COUNT(*) AS n FROM attendance_flags WHERE attendance_id = ? AND code = 'SHARED_PHONE'", [p.attendance.id]))[0].n)).toBe(1);
        expect((await flagRow(p.attendance.id, 'SHARED_PHONE')).others).toHaveLength(2);
      }
    });
  });

  describe('xuat Excel', () => {
    it('co Ma may, Vai tro may, MSSV lien quan, Nhom, Chi tiet co + sheet "Nghi diem danh ho" (chu may dung truoc)', async () => {
      const ev = await openEvent(w, GEO);
      const a = await checkinAs(w, ev.token, { mssv: '24211TM4001', fullName: 'Chủ Máy A', ...HERE, ...ownFp() });
      const b = await checkinAs(w, ev.token, { mssv: '24211TM4002', fullName: 'Nghi Ngờ B', ...HERE, ...ownFp() });
      const c = await checkinAs(w, ev.token, { mssv: '24211TM4003', fullName: 'Người Khác', ...HERE, ...ownFp() });
      await shareFingerprint('fp-xuat-excel', [a.attendance.id, b.attendance.id]);
      // A tung diem danh bang may nay o su kien truoc -> chu may
      const old = await openEvent(w);
      const hist = (await postCheckin(app, a.cookie, checkinBody(w, old.token, { mssv: '24211TM4001', ...ownFp() })).expect(201)).body.attendance;
      await shareFingerprint('fp-xuat-excel', [hist.id]);
      await runWorker(app);

      const res = await as(app, w.admin).get(`/api/admin/events/${ev.id}/attendances.xlsx`).buffer(true).parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (x: Buffer) => chunks.push(x));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      }).expect(200);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(res.body);

      const ws = wb.getWorksheet('Điểm danh')!;
      const col = (name: string) => {
        for (let i = 1; i <= ws.getRow(1).cellCount; i++) if (ws.getRow(1).getCell(i).value === name) return i;
        throw new Error(`khong co cot ${name}`);
      };
      const rowOf = (mssv: string) => Array.from({ length: ws.rowCount - 1 }, (_, i) => i + 2).find((r) => ws.getRow(r).getCell(col('MSSV')).value === mssv)!;
      const get = (mssv: string, name: string) => ws.getRow(rowOf(mssv)).getCell(col(name)).value;

      expect(get('24211TM4001', 'Vai trò máy')).toBe('Chủ máy');
      expect(get('24211TM4002', 'Vai trò máy')).toBe('Nghi điểm danh hộ');
      expect(get('24211TM4002', 'MSSV liên quan')).toBe('24211TM4001 - Chủ Máy A (Chủ máy)');
      expect(get('24211TM4002', 'Nhóm dùng chung máy')).toBe('24211TM4001 + 24211TM4002');
      expect(get('24211TM4002', 'Chi tiết cờ')).toMatch(/cách 0 m, lệch \d+ giây/);
      expect(String(get('24211TM4002', 'Cờ nghi vấn'))).toContain('Dùng chung điện thoại');
      expect(String(get('24211TM4002', 'Mã máy'))).toHaveLength(8);
      expect(get('24211TM4003', 'Vai trò máy')).toBe('');
      expect(get('24211TM4003', 'Nhóm dùng chung máy')).toBe('');
      // cot cu giu nguyen vi tri (de nhap SAM khong lech)
      expect(ws.getRow(1).getCell(16).value).toBe('Vĩ độ');

      const sheet = wb.getWorksheet('Nghi điểm danh hộ')!;
      const rows = Array.from({ length: sheet.rowCount - 1 }, (_, i) => [sheet.getRow(i + 2).getCell(1).value, sheet.getRow(i + 2).getCell(3).value, sheet.getRow(i + 2).getCell(4).value]);
      expect(rows).toEqual([
        ['24211TM4001 + 24211TM4002', 'Chủ máy', '24211TM4001'],
        ['24211TM4001 + 24211TM4002', 'Nghi điểm danh hộ', '24211TM4002'],
      ]);
    });
  });
});
