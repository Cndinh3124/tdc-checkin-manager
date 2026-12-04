// TOTP (RFC 6238) cho Google Authenticator / Microsoft Authenticator / Authy... - 2FA quan tri
// [BM] tham so ma moi app deu ho tro: HMAC-SHA1, 6 chu so, chu ky 30 giay. Khong dung SHA-256 / 8 so (nhieu ban app bo qua).
// Secret luu DB duoc ma hoa AES-256-GCM (TwoFactorService), khong bao gio tra ra ngoai sau luc thiet lap.
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

export const TOTP_STEP_S = 30;
export const TOTP_DIGITS = 6;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newSecret(): string {
  return base32(randomBytes(20)); // 160-bit theo khuyen nghi RFC 4226
}

export function base32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function fromBase32(s: string): Buffer {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of s.toUpperCase().replace(/=+$/, '')) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error('base32 khong hop le');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const stepOf = (nowMs: number): number => Math.floor(nowMs / 1000 / TOTP_STEP_S);

export function codeAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', fromBase32(secret)).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

// Tra buoc thoi gian khop (de luu "da dung") hoac null. Cho lech +-1 buoc (30 giay) vi dien thoai lech gio nhe.
// [BM] chi chap nhan buoc > lastStep: mot ma khong dung duoc hai lan (chong nghe len / lap lai).
export function verifyCode(secret: string, code: string, nowMs: number, lastStep: number | null): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const cur = stepOf(nowMs);
  let hit: number | null = null;
  for (const step of [cur - 1, cur, cur + 1]) {
    const a = Buffer.from(codeAt(secret, step));
    const b = Buffer.from(code);
    // duyet du 3 buoc, so sanh thoi gian khong doi
    if (timingSafeEqual(a, b) && (lastStep === null || step > lastStep)) hit = step;
  }
  return hit;
}

export function otpauthUrl(secret: string, email: string, issuer = 'TDC-QR-Events'): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email)}`;
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_S}`;
}
