// Chinh sach mat khau - dac ta 8.1 (>= 12 ky tu, chan mat khau pho bien / chi gom so / chua ten email)
import { Err } from './errors';

const COMMON = new Set([
  'password12', 'password123', 'password1234', '1234567890', '12345678910', 'qwertyuiop',
  'qwerty12345', 'admin12345', 'administrator', 'letmein1234', 'welcome1234', 'iloveyou123',
  'tdc1234567', 'tdc@123456', 'doanhoi1234', 'thuduc12345',
]);

const MIN_LENGTH = 12;
const MAX_LENGTH = 128; // argon2 hash tren chuoi dai ton tai nguyen; chan som

export function assertStrongPassword(pw: string, email?: string): void {
  if (pw.length < MIN_LENGTH) {
    throw Err.bad('WEAK_PASSWORD', `Mật khẩu phải có ít nhất ${MIN_LENGTH} ký tự.`);
  }
  if (pw.length > MAX_LENGTH) throw Err.bad('WEAK_PASSWORD', `Mật khẩu tối đa ${MAX_LENGTH} ký tự.`);
  const lower = pw.toLowerCase();
  // [BM] chi gom chu so / chi gom mot loai ky tu lap lai de doan bang tu dien
  if (COMMON.has(lower) || /^(.)\1+$/.test(pw) || /^\d+$/.test(pw)) {
    throw Err.bad('WEAK_PASSWORD', 'Mật khẩu quá phổ biến, vui lòng chọn mật khẩu khác.');
  }
  // khong cho dung phan truoc @ cua email lam mat khau, hoac chua nguyen phan do (>= 4 ky tu)
  const local = email ? email.split('@')[0].toLowerCase() : '';
  if (local && (lower === local || (local.length >= 4 && lower.includes(local)))) {
    throw Err.bad('WEAK_PASSWORD', 'Mật khẩu không được trùng hoặc chứa tên email.');
  }
}
