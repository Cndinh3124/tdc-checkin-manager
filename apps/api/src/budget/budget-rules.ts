// Quy tac thuan cua Doan - Hoi phi: phan loai chi ngoai ke hoach + doc so tien bang chu (dung cho file Word).
import { OutOfPlan } from './budget.entities';

// [NV] canh bao: khong co du tru, hoac cong don cac lenh DA DUYET + lenh nay vuot so tien du tru
export function classifyExpense(plan: { amount: number } | null, approvedSoFar: number, amount: number): OutOfPlan | null {
  if (!plan) return 'NO_PLAN';
  return approvedSoFar + amount > plan.amount ? 'OVER_AMOUNT' : null;
}

export const MAX_MONEY = 100_000_000_000; // 100 ty dong, du cho moi khoan chi cua mot truong

const DIGIT = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

// doc 0..999; full = phia truoc da co nhom khac nen phai doc "khong tram", "le"
function readThree(n: number, full: boolean): string {
  const h = Math.floor(n / 100);
  const t = Math.floor(n / 10) % 10;
  const u = n % 10;
  const out: string[] = [];
  if (h > 0 || full) out.push(DIGIT[h], 'trăm');
  if (t > 1) {
    out.push(DIGIT[t], 'mươi');
    if (u === 1) out.push('mốt');
    else if (u === 5) out.push('lăm');
    else if (u > 0) out.push(DIGIT[u]);
  } else if (t === 1) {
    out.push('mười');
    if (u === 5) out.push('lăm');
    else if (u > 0) out.push(DIGIT[u]);
  } else if (u > 0) {
    if (h > 0 || full) out.push('lẻ');
    out.push(DIGIT[u]);
  }
  return out.join(' ');
}

// doc 0 < n < 1 ty
function readBelowBillion(n: number, started: boolean): string {
  const groups: Array<[number, string]> = [[Math.floor(n / 1_000_000) % 1000, 'triệu'], [Math.floor(n / 1000) % 1000, 'nghìn'], [n % 1000, '']];
  const out: string[] = [];
  let seen = started;
  for (const [v, unit] of groups) {
    if (v === 0) continue;
    out.push(readThree(v, seen));
    if (unit) out.push(unit);
    seen = true;
  }
  return out.join(' ');
}

// 1500000 -> "Một triệu năm trăm nghìn đồng"
export function moneyToWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999_999) throw new RangeError('Số tiền ngoài phạm vi đọc.');
  if (n === 0) return 'Không đồng';
  const billions = Math.floor(n / 1_000_000_000);
  const rest = n % 1_000_000_000;
  const parts: string[] = [];
  if (billions > 0) parts.push(readBelowBillion(billions, false), 'tỷ');
  if (rest > 0) parts.push(readBelowBillion(rest, billions > 0));
  const s = parts.join(' ') + ' đồng';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// 1500000 -> "1.500.000"
export const formatVnd = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
