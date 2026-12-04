// Dien giai co "dung chung thiet bi" (DEVICE_MULTI_MSSV, SHARED_PHONE) thanh chu de nguoi duyet doc duoc trong Excel.
// Chi tiet do flag.worker.ts ghi: { role, others: [{ mssv, fullName, role, ... }] }. Co cu (khong co chi tiet) van doc duoc.
import { AttendanceFlag } from '../public/entities/attendance-flag.entity';

export const SHARING_FLAGS = ['SHARED_PHONE', 'DEVICE_MULTI_MSSV'] as const;

export const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Chủ máy', SUSPECT: 'Nghi điểm danh hộ', UNKNOWN: 'Chưa xác định',
};

interface Other {
  mssv?: string; fullName?: string | null; role?: string; events?: number; gapSec?: number; distanceM?: number | null;
}
interface Detail { role?: string; others?: Other[] }

const detailOf = (f: AttendanceFlag): Detail => (f.detailJson ?? {}) as Detail;

export function sharingFlag(flags: AttendanceFlag[]): AttendanceFlag | undefined {
  // SHARED_PHONE (cung mot dien thoai that) la tin hieu manh hon DEVICE_MULTI_MSSV (cung ma thiet bi o su kien khac)
  return SHARING_FLAGS.map((c) => flags.find((f) => f.code === c)).find(Boolean);
}

export const roleText = (f: AttendanceFlag | undefined): string => (f?.detailJson ? ROLE_LABEL[detailOf(f).role ?? ''] ?? '' : '');

// "2112345 - Nguyen A (Nghi diem danh ho)"
export function relatedText(f: AttendanceFlag | undefined): string {
  if (!f) return '';
  return (detailOf(f).others ?? [])
    .map((o) => `${o.mssv ?? ''}${o.fullName ? ` - ${o.fullName}` : ''}${o.role ? ` (${ROLE_LABEL[o.role] ?? o.role})` : ''}`)
    .join('; ');
}

// khoang cach / chenh gio giua luot nay va luot lien quan dau tien (SHARED_PHONE)
export function pairText(f: AttendanceFlag | undefined): string {
  const o = f ? detailOf(f).others?.[0] : undefined;
  if (!o) return '';
  const parts: string[] = [];
  if (typeof o.distanceM === 'number') parts.push(`cách ${o.distanceM} m`);
  if (typeof o.gapSec === 'number') parts.push(`lệch ${o.gapSec} giây`);
  return parts.join(', ');
}

// khoa nhom de loc / sap xep: cac MSSV cung dung mot may, sap xep de moi thanh vien cua nhom co cung khoa
export function groupKey(mssv: string, f: AttendanceFlag | undefined): string {
  if (!f) return '';
  return [...new Set([mssv, ...(detailOf(f).others ?? []).map((o) => o.mssv ?? '')])].filter(Boolean).sort().join(' + ');
}
