// Ham thuan cho luat gan co va chuan hoa du lieu diem danh (khong cham DB) - dac ta 3.8, 5.3
import { BURST_MIN_MSSV, BURST_WINDOW_MS, SHARED_PHONE_RADIUS_M, SHARED_PHONE_WINDOW_MS } from './public.constants';

// [NV] 3.8: bo khoang trang, chu hoa truoc khi kiem tra va luu
export function normalizeMssv(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

// [NV] 5.3: bo dau, chu thuong, gop khoang trang
export function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// [NV] 5.3: lech <= 2 ky tu coi la khop (go nham nho)
export const isSimilar = (a: string, b: string): boolean => levenshtein(a, b) <= 2;

// khoang cach mat cau (met) giua hai toa do
export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

export interface BurstRow {
  id: string;
  mssv: string;
  at: number; // ms
}

// [NV] 5.3: >= 3 MSSV khac nhau trong 60 giay (cung IP + fingerprint, da loc o SQL).
// Tra id cac luot nam trong mot cua so nhu the va co chua luot `pivotId`.
export function findBurst(rows: BurstRow[], pivotId: string): string[] {
  const sorted = [...rows].sort((a, b) => a.at - b.at);
  const hit = new Set<string>();
  for (let i = 0; i < sorted.length; i++) {
    const win = sorted.filter((r) => r.at >= sorted[i].at && r.at - sorted[i].at <= BURST_WINDOW_MS);
    if (new Set(win.map((r) => r.mssv)).size >= BURST_MIN_MSSV && win.some((r) => r.id === pivotId)) {
      win.forEach((r) => hit.add(r.id));
    }
  }
  return [...hit];
}

// ---------- Dung chung dien thoai (diem danh ho) ----------

export type DeviceRole = 'OWNER' | 'SUSPECT' | 'UNKNOWN';

export interface OwnerCandidate {
  mssv: string;
  count: number; // so su kien khac nhau MSSV nay da diem danh tren thiet bi / fingerprint dang xet
  firstAt: number; // ms, lan dau
}

// Chu may = MSSV gan voi may nay nhieu nhat (hoa thi lay nguoi gan som hon). Khong co lich su hoac chua ro -> null.
// Nguoi nho diem danh ho thuong la nguoi lan dau xuat hien tren may, nen nguoi con lai la "nghi diem danh ho".
export function pickOwner(candidates: OwnerCandidate[]): string | null {
  const sorted = [...candidates].sort((a, b) => b.count - a.count || a.firstAt - b.firstAt);
  const [top, next] = sorted;
  if (!top || top.count === 0) return null;
  if (!next) return null;
  if (top.count > next.count) return top.mssv;
  return top.count === next.count && top.firstAt < next.firstAt ? top.mssv : null;
}

export function roleOf(mssv: string, owner: string | null): DeviceRole {
  if (owner === null) return 'UNKNOWN';
  return mssv === owner ? 'OWNER' : 'SUSPECT';
}

export interface PhoneRow {
  id: string;
  mssv: string;
  deviceId: string;
  checkinAt: number; // ms
  deviceFirstSeenAt: number; // ms
  lat: number | null;
  lng: number | null;
}

// thiet bi (cookie) duoc cap NGAY luot nay: tab an danh, xoa cookie, hoac trinh duyet nhung (Zalo/Facebook).
// first_seen_at va checkin_at cua luot dau tien cung ghi tu mot gia tri `now` nen bang nhau tuyet doi.
const isNewAtCheckin = (r: PhoneRow): boolean => r.deviceFirstSeenAt >= r.checkinAt;

// [NV] 5.3 SHARED_PHONE: cung su kien + cung fingerprint (da loc o SQL), khac MSSV, khac ma thiet bi, cach nhau <= 2 phut,
// it nhat mot ben la thiet bi moi (hai nguoi co hai may that deu da co cookie tu truoc), va CA HAI co GPS, cach nhau <= 10 m.
// Thieu GPS thi khong ket luan (fingerprint + thoi gian dung mot minh se gan co nham hang loat o gio cao diem).
// Tra khoang cach (m) giua hai luot; tra undefined khi khong khop.
export function sharedPhoneMatch(a: PhoneRow, b: PhoneRow): { distanceM: number } | undefined {
  if (a.mssv === b.mssv || a.deviceId === b.deviceId) return undefined;
  if (Math.abs(a.checkinAt - b.checkinAt) > SHARED_PHONE_WINDOW_MS) return undefined;
  if (!isNewAtCheckin(a) && !isNewAtCheckin(b)) return undefined;
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return undefined;
  const distanceM = haversineM(a.lat, a.lng, b.lat, b.lng);
  return distanceM <= SHARED_PHONE_RADIUS_M ? { distanceM } : undefined;
}
