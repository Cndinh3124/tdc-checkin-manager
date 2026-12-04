// Xac thuc 2 buoc (TOTP) cho tai khoan quan tri
// [BM] - secret luu DB ma hoa AES-256-GCM bang TOTP_ENC_KEY; ma khoi phuc chi luu hash sha256.
//      - mot ma TOTP khong dung duoc hai lan (totp_last_step, cap nhat nguyen tu trong DB).
//      - nhap sai bi gioi han theo tai khoan (5 lan / 15 phut) vi ma chi co 6 chu so.
//      - phien dang nhap dang do "buoc 2" chi la token ngan han ky bang khoa rieng, KHONG dung duoc nhu access token.
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt } from 'crypto';
import QRCode from 'qrcode';
import { DataSource, IsNull, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/current-user';
import { appError, Err } from '../common/errors';
import { APP_ENV } from '../config/app-config.module';
import { AppEnv } from '../config/env';
import { RateLimitService } from '../public/rate-limit.service';
import { AdminUser } from '../users/entities/admin-user.entity';
import { RecoveryCode } from './entities/recovery-code.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { newSecret, otpauthUrl, verifyCode } from './totp';
import { requiresTwoFactor } from './two-factor-policy';

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const CHALLENGE_TTL = '5m';
const RECOVERY_COUNT = 10;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // bo ky tu de nham

export interface Proof {
  code?: string;
  recoveryCode?: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesLeft: number;
}

const hashRecovery = (c: string) => createHash('sha256').update(c.replace(/[\s-]/g, '').toUpperCase()).digest('hex');

function newRecoveryCode(): string {
  const s = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join('');
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

@Injectable()
export class TwoFactorService {
  private readonly key: Buffer;
  private readonly challengeSecret: string;
  private readonly attempts = new RateLimitService();

  constructor(
    @Inject(APP_ENV) private readonly env: AppEnv,
    private readonly jwt: JwtService,
    @InjectRepository(AdminUser) private readonly users: Repository<AdminUser>,
    @InjectRepository(RecoveryCode) private readonly codes: Repository<RecoveryCode>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {
    this.key = createHash('sha256').update(`totp-enc:${env.totpEncKey}`).digest();
    // khoa rieng cho token buoc 2: JwtAuthGuard (khoa JWT chinh) tu choi token nay
    this.challengeSecret = createHmac('sha256', env.jwtAccessSecret).update('two-factor-challenge').digest('hex');
  }

  onModuleDestroy(): void {
    this.attempts.onModuleDestroy();
  }

  required(role: AdminUser['role']): boolean {
    return requiresTwoFactor(this.env, role);
  }

  // ---------- token buoc 2 luc dang nhap ----------

  challenge(userId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId, typ: '2fa' }, { secret: this.challengeSecret, expiresIn: CHALLENGE_TTL, algorithm: 'HS256' });
  }

  async readChallenge(token: string): Promise<string> {
    try {
      const p = await this.jwt.verifyAsync<{ sub: string; typ: string }>(token, { secret: this.challengeSecret, algorithms: ['HS256'] });
      if (p.typ === '2fa' && p.sub) return p.sub;
    } catch {
      /* roi xuong loi chung */
    }
    throw appError(401, 'CHALLENGE_EXPIRED', 'Phiên xác thực đã hết hạn, vui lòng đăng nhập lại.');
  }

  // ---------- kiem tra ma (luc dang nhap, tat 2FA, tao lai ma khoi phuc) ----------

  // Nem 401 INVALID_TWO_FACTOR_CODE neu sai. Tra 'totp' | 'recovery'.
  async verify(userId: string, proof: Proof): Promise<'totp' | 'recovery'> {
    const key = `totp:${userId}`;
    // [BM] "lay phieu" truoc khi so sanh (dem dong bo): gui song song cung khong vuot MAX_FAILS lan thu; dung thi tra lai phieu
    if (this.attempts.hit(key, MAX_FAILS, LOCK_MS) !== null) {
      throw appError(429, 'TWO_FACTOR_LOCKED', 'Bạn đã nhập sai mã quá nhiều lần, vui lòng thử lại sau 15 phút.');
    }
    const user = await this.withSecret(userId);
    if (!user || !user.totpEnabledAt || !user.totpSecretEnc) throw Err.unauthorized();

    let ok: 'totp' | 'recovery' | null = null;
    if (proof.code) {
      const step = verifyCode(this.decrypt(user.totpSecretEnc), proof.code, Date.now(), user.totpLastStep);
      // [BM] cap nhat nguyen tu: hai request cung ma cung luc, chi mot cai thang
      if (step !== null && (await this.claimStep(userId, step))) ok = 'totp';
    } else if (proof.recoveryCode) {
      const res = await this.ds.query(
        'UPDATE admin_recovery_codes SET used_at = ? WHERE user_id = ? AND code_hash = ? AND used_at IS NULL',
        [new Date(), userId, hashRecovery(proof.recoveryCode)],
      );
      if (Number(res?.affectedRows ?? 0) === 1) ok = 'recovery';
    }
    if (!ok) {
      throw appError(401, 'INVALID_TWO_FACTOR_CODE', 'Mã xác thực không đúng hoặc đã dùng.');
    }
    this.attempts.delete(key);
    return ok;
  }

  private async claimStep(userId: string, step: number): Promise<boolean> {
    const res = await this.ds.query(
      'UPDATE admin_users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)',
      [step, userId, step],
    );
    return Number(res?.affectedRows ?? 0) === 1;
  }

  // ---------- thiet lap ----------

  async status(actor: CurrentUser): Promise<TwoFactorStatus> {
    const u = await this.users.findOneByOrFail({ id: actor.id });
    const left = u.totpEnabledAt ? await this.codes.count({ where: { userId: u.id, usedAt: IsNull() } }) : 0;
    return { enabled: !!u.totpEnabledAt, required: this.required(u.role), recoveryCodesLeft: left };
  }

  // Tao secret moi (chua co hieu luc cho toi khi xac nhan bang ma dau tien). Goi lai thi doi secret chua xac nhan.
  async beginSetup(actor: CurrentUser): Promise<{ secret: string; otpauthUrl: string; qrDataUrl: string }> {
    const u = await this.users.findOneByOrFail({ id: actor.id });
    if (u.totpEnabledAt) throw Err.conflict('TWO_FACTOR_ALREADY_ENABLED', 'Tài khoản đã bật xác thực 2 bước.');
    const secret = newSecret();
    await this.ds.query('UPDATE admin_users SET totp_secret_enc = ?, totp_last_step = NULL WHERE id = ?', [this.encrypt(secret), u.id]);
    const url = otpauthUrl(secret, u.email);
    return { secret, otpauthUrl: url, qrDataUrl: await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 240 }) };
  }

  async enable(actor: CurrentUser, code: string): Promise<{ recoveryCodes: string[] }> {
    const key = `totpsetup:${actor.id}`;
    if (this.attempts.hit(key, MAX_FAILS * 2, LOCK_MS) !== null) {
      throw appError(429, 'TWO_FACTOR_LOCKED', 'Bạn đã nhập sai mã quá nhiều lần, vui lòng thử lại sau 15 phút.');
    }
    const u = await this.withSecret(actor.id);
    if (!u) throw Err.unauthorized();
    if (u.totpEnabledAt) throw Err.conflict('TWO_FACTOR_ALREADY_ENABLED', 'Tài khoản đã bật xác thực 2 bước.');
    if (!u.totpSecretEnc) throw Err.bad('TWO_FACTOR_NOT_STARTED', 'Hãy bắt đầu thiết lập và quét mã QR trước.');
    const step = verifyCode(this.decrypt(u.totpSecretEnc), code, Date.now(), null);
    if (step === null) {
      throw appError(400, 'INVALID_TWO_FACTOR_CODE', 'Mã xác thực không đúng, hãy kiểm tra giờ điện thoại rồi thử lại.');
    }
    this.attempts.delete(key);
    const recoveryCodes = await this.ds.transaction(async (m) => {
      await m.query('UPDATE admin_users SET totp_enabled_at = ?, totp_last_step = ? WHERE id = ?', [new Date(), step, u.id]);
      return this.replaceRecoveryCodes(m, u.id);
    });
    await this.audit.log(actor, 'TWO_FACTOR_ENABLE', 'user', u.id);
    return { recoveryCodes };
  }

  async disable(actor: CurrentUser, password: string, proof: Proof): Promise<void> {
    const u = await this.users.findOneByOrFail({ id: actor.id });
    if (!u.totpEnabledAt) return;
    // [BM] vai tro bat buoc 2FA khong tu tat duoc (chi Doan truong reset khi mat dien thoai)
    if (this.required(u.role)) throw appError(403, 'TWO_FACTOR_REQUIRED', 'Vai trò của bạn bắt buộc dùng xác thực 2 bước, không thể tắt.');
    await this.confirm(u, password, proof);
    await this.clear(u.id);
    await this.audit.log(actor, 'TWO_FACTOR_DISABLE', 'user', u.id);
  }

  async regenerate(actor: CurrentUser, password: string, proof: Proof): Promise<{ recoveryCodes: string[] }> {
    const u = await this.users.findOneByOrFail({ id: actor.id });
    if (!u.totpEnabledAt) throw Err.conflict('TWO_FACTOR_NOT_ENABLED', 'Chưa bật xác thực 2 bước.');
    await this.confirm(u, password, proof);
    const recoveryCodes = await this.ds.transaction((m) => this.replaceRecoveryCodes(m, u.id));
    await this.audit.log(actor, 'TWO_FACTOR_RECOVERY_REGENERATE', 'user', u.id);
    return { recoveryCodes };
  }

  // Doan truong dat lai 2FA cho nguoi khac (mat dien thoai): xoa secret + ma khoi phuc, dang xuat moi phien
  async reset(actor: CurrentUser, targetId: string, reason: string): Promise<void> {
    if (actor.role !== 'SCHOOL_ADMIN') throw Err.forbidden();
    if (targetId === actor.id) throw Err.bad('SELF_ACTION', 'Hãy tự tắt xác thực 2 bước trong trang tài khoản của bạn.');
    const u = await this.users.findOne({ where: { id: targetId } });
    if (!u) throw Err.notFound('tài khoản');
    await this.clear(targetId);
    await this.ds.getRepository(RefreshToken).update({ userId: targetId, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.audit.log(actor, 'TWO_FACTOR_RESET', 'user', targetId, { reason });
  }

  // ---------- noi bo ----------

  // mat khau + ma (TOTP hoac ma khoi phuc) deu phai dung
  private async confirm(u: AdminUser, password: string, proof: Proof): Promise<void> {
    if (!(await argon2.verify(u.passwordHash, password).catch(() => false))) {
      throw Err.bad('WRONG_CURRENT_PASSWORD', 'Mật khẩu hiện tại không đúng.');
    }
    if (!proof.code && !proof.recoveryCode) throw Err.bad('INVALID_TWO_FACTOR_CODE', 'Cần nhập mã xác thực.');
    await this.verify(u.id, proof);
  }

  private async clear(userId: string): Promise<void> {
    await this.ds.transaction(async (m) => {
      await m.query('UPDATE admin_users SET totp_secret_enc = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?', [userId]);
      await m.query('DELETE FROM admin_recovery_codes WHERE user_id = ?', [userId]);
    });
    this.attempts.delete(`totp:${userId}`);
  }

  private async replaceRecoveryCodes(m: DataSource['manager'], userId: string): Promise<string[]> {
    await m.query('DELETE FROM admin_recovery_codes WHERE user_id = ?', [userId]);
    const plain = Array.from({ length: RECOVERY_COUNT }, newRecoveryCode);
    for (const c of plain) {
      await m.query('INSERT INTO admin_recovery_codes (id, user_id, code_hash) VALUES (UUID(), ?, ?)', [userId, hashRecovery(c)]);
    }
    return plain;
  }

  private withSecret(userId: string): Promise<AdminUser | null> {
    return this.users.createQueryBuilder('u').addSelect(['u.totpSecretEnc', 'u.totpLastStep']).where('u.id = :id', { id: userId }).getOne();
  }

  // AES-256-GCM: v1.iv.tag.ciphertext (base64url)
  private encrypt(plain: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.key, iv);
    const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
  }

  private decrypt(blob: string): string {
    const [v, iv, tag, ct] = blob.split('.');
    if (v !== 'v1' || !iv || !tag || !ct) throw new Error('secret 2FA hong');
    const d = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
  }
}
