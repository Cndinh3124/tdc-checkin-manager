// Worker nen: danh gia luat gan co cho luot diem danh - dac ta 5.3; chot-backend-hieu-nang.md muc 1
// Doc hang doi attendance_jobs trong DB. Nhieu ban backend cung chay duoc vi lay viec bang SKIP LOCKED.
// Co chi them, khong tu xoa: sua thong tin co the them co moi, nguoi duyet (giai doan 4) quyet dinh bo qua hay khong.
import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Inject } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { APP_ENV } from '../config/app-config.module';
import { AppEnv } from '../config/env';
import { Event } from '../events/entities/event.entity';
import { SettingsService } from '../settings/settings.service';
import { Attendance } from './entities/attendance.entity';
import { FlagCode } from './entities/attendance-flag.entity';
import { Device } from './entities/device.entity';
import {
  findBurst, haversineM, isSimilar, levenshtein, normalizeName, OwnerCandidate, pickOwner, PhoneRow, roleOf, sharedPhoneMatch,
} from './flag-rules';
import { GPS_LOW_ACCURACY_M, SHARED_PHONE_WINDOW_MS } from './public.constants';

interface Job {
  id: string;
  attendanceId: string;
  attempts: number;
  payload: { newDevice?: boolean } | null;
}

type Raise = (attendanceId: string, code: FlagCode, detail?: Record<string, unknown>) => void;

const BATCH = 50;
const VISIBILITY_MS = 60_000; // worker sap giua chung thi sau ngan nay viec tu hien lai
const MAX_ATTEMPTS = 5;
const POLL_MS = 1000;
// moi nhip xu ly lien tiep toi da ngan nay lo (500 viec) de theo kip dot dinh 100 luot/giay; qua do thi nhip sau lam tiep
const ROUNDS_PER_TICK = 10;

@Injectable()
export class FlagWorker implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('FlagWorker');
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<unknown> = Promise.resolve();
  private stopped = false;

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Inject(APP_ENV) private readonly env: AppEnv,
    private readonly settings: SettingsService,
  ) {}

  onModuleInit(): void {
    if (!this.env.flagWorkerEnabled) return;
    this.timer = setInterval(() => {
      this.running = this.running.then(() => this.drain(ROUNDS_PER_TICK)).catch(() => undefined);
    }, POLL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  // Xu ly het viec dang cho (toi da maxRounds lan lay lo). Test goi truc tiep. Tra so viec da lam.
  async drain(maxRounds = 1000): Promise<number> {
    let total = 0;
    for (let i = 0; i < maxRounds && !this.stopped; i++) {
      const jobs = await this.claim();
      if (jobs.length === 0) break;
      for (const j of jobs) {
        await this.runJob(j);
        total++;
      }
    }
    return total;
  }

  // "Nhan" viec: day run_at ve sau; giu khoa dong chi trong luc nhan
  private async claim(): Promise<Job[]> {
    return this.ds.transaction(async (m) => {
      const now = new Date();
      const rows = await m.query(
        `SELECT id, attendance_id AS attendanceId, attempts, payload_json AS payload FROM attendance_jobs
          WHERE status = 'PENDING' AND run_at <= ? ORDER BY id LIMIT ${BATCH} FOR UPDATE SKIP LOCKED`,
        [now],
      );
      if (rows.length === 0) return [];
      const ids = rows.map((r: Job) => r.id);
      await m.query(
        `UPDATE attendance_jobs SET run_at = ?, attempts = attempts + 1 WHERE id IN (${ids.map(() => '?').join(',')})`,
        [new Date(now.getTime() + VISIBILITY_MS), ...ids],
      );
      return rows.map((r: Job) => ({
        ...r,
        attempts: Number(r.attempts) + 1,
        payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload,
      }));
    });
  }

  private async runJob(job: Job): Promise<void> {
    try {
      await this.evaluate(job);
      await this.ds.query("UPDATE attendance_jobs SET status = 'DONE' WHERE id = ?", [job.id]);
    } catch (e: any) {
      // [BM] chi ghi ma loi: thong bao cua MySQL co the chua gia tri du lieu (MSSV...)
      this.log.error(`Viec ${job.id} loi (lan ${job.attempts}): ${e?.code ?? e?.name ?? 'UNKNOWN'}`);
      const failed = job.attempts >= MAX_ATTEMPTS;
      await this.ds.query('UPDATE attendance_jobs SET status = ?, run_at = ? WHERE id = ?', [
        failed ? 'FAILED' : 'PENDING', new Date(Date.now() + job.attempts * 5000), job.id,
      ]);
    }
  }

  private async evaluate(job: Job): Promise<void> {
    const att = await this.ds.getRepository(Attendance).findOne({ where: { id: job.attendanceId } });
    if (!att || att.voidedAt) return;
    const event = await this.ds.getRepository(Event).findOneByOrFail({ id: att.eventId });
    const device = att.deviceId ? await this.ds.getRepository(Device).findOne({ where: { id: att.deviceId } }) : null;

    const flags: Array<[string, FlagCode, Record<string, unknown> | undefined]> = [];
    const raise: Raise = (id, code, detail) => flags.push([id, code, detail]);
    if (job.payload?.newDevice) raise(att.id, 'NEW_DEVICE');
    await this.geoFlags(att, event, raise);
    await this.duplicateFlags(att, raise);
    await this.deviceFlags(att, raise);
    await this.phoneFlags(att, device, raise);
    await this.historyFlags(att, raise);
    await this.burstFlags(att, device, raise);
    await this.duesFlags(att, raise);

    for (const [id, code, detail] of flags) {
      // co da co thi giu nguyen, chi cap nhat chi tiet (nguoi lien quan co the them sau khi co luot moi).
      // Khong dung ON DUPLICATE KEY UPDATE: nhieu worker cung chen co se khoa chong nhau (deadlock).
      const json = detail ? JSON.stringify(detail) : null;
      const res = await this.ds.query('INSERT IGNORE INTO attendance_flags (attendance_id, code, detail_json) VALUES (?, ?, ?)', [id, code, json]);
      if (json !== null && res?.affectedRows === 0) {
        await this.ds.query('UPDATE attendance_flags SET detail_json = ? WHERE attendance_id = ? AND code = ?', [json, id, code]);
      }
    }
    await this.upsertStudent(att);
  }

  // [NV] 5.3: GPS_*; chi xet khi su kien co toa do. [BM] detail khong chua toa do.
  private async geoFlags(att: Attendance, event: Event, raise: Raise): Promise<void> {
    if (event.latitude === null || event.longitude === null || event.radiusM === null) return;
    if (att.lat === null || att.lng === null) return raise(att.id, 'GPS_MISSING');
    const distance = haversineM(att.lat, att.lng, event.latitude, event.longitude);
    await this.ds.query('UPDATE attendances SET distance_m = ? WHERE id = ?', [distance, att.id]);
    if (att.gpsAccuracyM !== null && att.gpsAccuracyM > GPS_LOW_ACCURACY_M) {
      raise(att.id, 'GPS_LOW_ACCURACY', { accuracyM: att.gpsAccuracyM });
    }
    if (distance > event.radiusM) raise(att.id, 'GPS_OUTSIDE', { distanceM: distance, radiusM: event.radiusM });
  }

  // [NV] 5.3 DUPLICATE_MSSV: cung MSSV tu thiet bi khac trong su kien -> gan co CA HAI luot, khong tu choi nguoi den sau
  private async duplicateFlags(att: Attendance, raise: Raise): Promise<void> {
    const others = await this.ds.query(
      'SELECT id FROM attendances WHERE event_id = ? AND mssv = ? AND id <> ? AND voided_at IS NULL',
      [att.eventId, att.mssv, att.id],
    );
    if (others.length === 0) return;
    raise(att.id, 'DUPLICATE_MSSV', { count: others.length + 1 });
    for (const o of others) raise(o.id, 'DUPLICATE_MSSV', { count: others.length + 1 });
  }

  // [NV] 5.3 MSSV_MULTI_DEVICE (da gan thiet bi khac TRUOC do) va DEVICE_MULTI_MSSV (thiet bi tung gan MSSV khac).
  // Moc "truoc do" lay theo cap MSSV/thiet bi nen ket qua khong phu thuoc thu tu chay viec.
  private async deviceFlags(att: Attendance, raise: Raise): Promise<void> {
    if (!att.deviceId) return;
    const [bind] = await this.ds.query('SELECT first_seen_at AS at FROM student_devices WHERE mssv = ? AND device_id = ?', [att.mssv, att.deviceId]);
    const mine = bind ? new Date(bind.at) : att.checkinAt;
    const earlier = await this.ds.query(
      'SELECT 1 FROM student_devices WHERE mssv = ? AND device_id <> ? AND first_seen_at < ? LIMIT 1',
      [att.mssv, att.deviceId, mine],
    );
    if (earlier.length) raise(att.id, 'MSSV_MULTI_DEVICE');

    const days = await this.settings.get<number>('device_mssv_window_days');
    const since = new Date(att.checkinAt.getTime() - days * 86_400_000);
    const bound: Array<{ mssv: string }> = await this.ds.query(
      'SELECT mssv FROM student_devices WHERE device_id = ? AND mssv <> ? AND first_seen_at >= ? AND first_seen_at <= ?',
      [att.deviceId, att.mssv, since, att.checkinAt],
    );
    // lech <= 2 ky tu la go nham, khong tinh la MSSV khac han
    const others = [...new Set(bound.map((o) => o.mssv))].filter((m) => levenshtein(m, att.mssv) > 2);
    if (others.length === 0) return;

    // Gan co DOI XUNG: ca luot nay lan luot gan nhat cua moi MSSV khac tren may nay, kem vai tro de nguoi duyet biet ai la chu may
    // va ai nghi duoc diem danh ho (thu tu diem danh khong noi len dieu do).
    const group = [att.mssv, ...others];
    const rows: Array<{ id: string; mssv: string; fullName: string; eventId: string; at: Date }> = await this.ds.query(
      `SELECT id, mssv, full_name AS fullName, event_id AS eventId, checkin_at AS at FROM attendances
        WHERE device_id = ? AND voided_at IS NULL AND mssv IN (${group.map(() => '?').join(',')}) ORDER BY checkin_at DESC`,
      [att.deviceId, ...group],
    );
    const by = new Map<string, typeof rows>();
    for (const r of rows) by.set(r.mssv, [...(by.get(r.mssv) ?? []), r]);
    const candidates: OwnerCandidate[] = group.map((m) => {
      const list = by.get(m) ?? [];
      return {
        mssv: m, count: new Set(list.map((r) => r.eventId)).size,
        firstAt: list.length ? Math.min(...list.map((r) => new Date(r.at).getTime())) : Number.MAX_SAFE_INTEGER,
      };
    });
    const owner = pickOwner(candidates);
    const info = (m: string) => {
      const list = by.get(m) ?? [];
      return {
        mssv: m, fullName: list[0]?.fullName ?? null, role: roleOf(m, owner),
        events: candidates.find((c) => c.mssv === m)?.count ?? 0, lastAt: list[0] ? new Date(list[0].at).toISOString() : null,
      };
    };
    for (const m of group) {
      const target = m === att.mssv ? att.id : by.get(m)?.[0]?.id;
      if (!target) continue;
      raise(target, 'DEVICE_MULTI_MSSV', { role: roleOf(m, owner), others: group.filter((x) => x !== m).map(info) });
    }
  }

  // [NV] 5.3 SHARED_PHONE: cung mot dien thoai that nhung khac ma thiet bi (tab an danh, xoa cookie, trinh duyet nhung cua
  // Zalo/Facebook) trong cung su kien. Sinh vien dung 3G/4G nen KHONG xet IP; thay bang fingerprint + thoi gian + GPS gan nhau.
  // Cung fingerprint + cung IP da bi chan luc diem danh (checkin.service), day la phan con lai: IP di dong tuy tien doi.
  // Gan co DOI XUNG cho moi luot trong nhom, kem vai tro: chu may = nguoi da diem danh bang fingerprint nay o su kien khac.
  private async phoneFlags(att: Attendance, device: Device | null, raise: Raise): Promise<void> {
    if (!device?.fingerprintHash || !att.deviceId) return;
    const at = att.checkinAt.getTime();
    const found: Array<{ id: string; mssv: string; fullName: string; deviceId: string; at: Date; first: Date; lat: number | null; lng: number | null }> =
      await this.ds.query(
        `SELECT a.id, a.mssv, a.full_name AS fullName, a.device_id AS deviceId, a.checkin_at AS at, d.first_seen_at AS \`first\`, a.lat, a.lng
           FROM attendances a JOIN devices d ON d.id = a.device_id
          WHERE a.event_id = ? AND d.fingerprint_hash = ? AND a.id <> ? AND a.mssv <> ? AND a.device_id <> ? AND a.voided_at IS NULL
            AND a.checkin_at BETWEEN ? AND ?`,
        [att.eventId, device.fingerprintHash, att.id, att.mssv, att.deviceId,
          new Date(at - SHARED_PHONE_WINDOW_MS), new Date(at + SHARED_PHONE_WINDOW_MS)],
      );
    const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    const pivot: PhoneRow = {
      id: att.id, mssv: att.mssv, deviceId: att.deviceId, checkinAt: at, deviceFirstSeenAt: device.firstSeenAt.getTime(),
      lat: att.lat, lng: att.lng,
    };
    const members = [{ row: pivot, name: att.fullName }];
    for (const f of found) {
      const row: PhoneRow = {
        id: f.id, mssv: f.mssv, deviceId: f.deviceId, checkinAt: new Date(f.at).getTime(),
        deviceFirstSeenAt: new Date(f.first).getTime(), lat: num(f.lat), lng: num(f.lng),
      };
      if (sharedPhoneMatch(pivot, row)) members.push({ row, name: f.fullName });
    }
    if (members.length < 2) return;

    const mssvs = [...new Set(members.map((m) => m.row.mssv))];
    const hist: Array<{ mssv: string; n: string | number; first: Date }> = await this.ds.query(
      `SELECT a.mssv, COUNT(DISTINCT a.event_id) AS n, MIN(a.checkin_at) AS \`first\`
         FROM attendances a JOIN devices d ON d.id = a.device_id
        WHERE a.mssv IN (${mssvs.map(() => '?').join(',')}) AND d.fingerprint_hash = ? AND a.event_id <> ? AND a.voided_at IS NULL
        GROUP BY a.mssv`,
      [...mssvs, device.fingerprintHash, att.eventId],
    );
    const owner = pickOwner(mssvs.map((m) => {
      const h = hist.find((x) => x.mssv === m);
      return { mssv: m, count: h ? Number(h.n) : 0, firstAt: h ? new Date(h.first).getTime() : Number.MAX_SAFE_INTEGER };
    }));
    const pair = (a: PhoneRow, b: PhoneRow) => {
      const gps = a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null;
      return {
        gapSec: Math.round(Math.abs(a.checkinAt - b.checkinAt) / 1000),
        distanceM: gps ? haversineM(a.lat as number, a.lng as number, b.lat as number, b.lng as number) : null,
      };
    };
    for (const m of members) {
      raise(m.row.id, 'SHARED_PHONE', {
        role: roleOf(m.row.mssv, owner),
        others: members.filter((x) => x !== m).map((x) => ({
          mssv: x.row.mssv, fullName: x.name, role: roleOf(x.row.mssv, owner), ...pair(m.row, x.row),
        })),
      });
    }
  }

  // [NV] MSSV nam trong danh sach chua dong doan phi - hoi phi: chi gan co, nguoi duyet tu quyet dinh diem ren luyen
  private async duesFlags(att: Attendance, raise: Raise): Promise<void> {
    const rows = await this.ds.query('SELECT 1 FROM dues_unpaid WHERE mssv = ? LIMIT 1', [att.mssv]);
    if (rows.length) raise(att.id, 'DUES_UNPAID');
  }

  // [NV] 5.3 NAME_MISMATCH / FACULTY_MISMATCH: so voi luot gan nhat truoc do cua cung MSSV
  private async historyFlags(att: Attendance, raise: Raise): Promise<void> {
    const prev = await this.ds.getRepository(Attendance)
      .createQueryBuilder('a')
      .where('a.mssv = :mssv AND a.id <> :id AND a.checkinAt < :at AND a.voidedAt IS NULL', {
        mssv: att.mssv, id: att.id, at: att.checkinAt,
      })
      .orderBy('a.checkinAt', 'DESC')
      .getOne();
    if (!prev) return;
    if (!isSimilar(normalizeName(prev.fullName), normalizeName(att.fullName))) raise(att.id, 'NAME_MISMATCH');
    if (prev.facultyUnitId !== att.facultyUnitId) raise(att.id, 'FACULTY_MISMATCH');
  }

  // [NV] 5.3 BURST_SAME_FINGERPRINT: >= 3 MSSV trong 60 giay cung fingerprint + cung IP
  private async burstFlags(att: Attendance, device: Device | null, raise: Raise): Promise<void> {
    if (!device?.fingerprintHash || !att.ip) return;
    const rows: Array<{ id: string; mssv: string; at: Date }> = await this.ds.query(
      `SELECT a.id, a.mssv, a.checkin_at AS at FROM attendances a JOIN devices d ON d.id = a.device_id
        WHERE a.event_id = ? AND a.ip = ? AND d.fingerprint_hash = ? AND a.voided_at IS NULL
          AND a.checkin_at BETWEEN ? AND ?`,
      [att.eventId, att.ip, device.fingerprintHash, new Date(att.checkinAt.getTime() - 120_000), new Date(att.checkinAt.getTime() + 120_000)],
    );
    const ids = findBurst(rows.map((r) => ({ id: r.id, mssv: r.mssv, at: new Date(r.at).getTime() })), att.id);
    for (const id of ids) raise(id, 'BURST_SAME_FINGERPRINT');
  }

  private async upsertStudent(att: Attendance): Promise<void> {
    await this.ds.query(
      `INSERT INTO students (mssv, full_name_latest, faculty_unit_id, first_seen_at, merged_into) VALUES (?, ?, ?, ?, NULL)
       ON DUPLICATE KEY UPDATE
         full_name_latest = IF(\`profile_locked\`, \`full_name_latest\`, VALUES(\`full_name_latest\`)),
         faculty_unit_id = IF(\`profile_locked\`, \`faculty_unit_id\`, VALUES(\`faculty_unit_id\`))`,
      [att.mssv, att.fullName, att.facultyUnitId, att.checkinAt],
    );
  }
}
