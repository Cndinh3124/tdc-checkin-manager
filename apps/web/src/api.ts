// @author    Cndinh3124 (Dinh Cong Nguyen)
// @project   TDC-QR-Events
// @copyright (c) 2026 Cndinh3124. All rights reserved.

// Client goi API quan tri. [BM] access token chi giu trong bo nho (khong localStorage);
// refresh token la cookie httpOnly nen tai lai trang thi goi /refresh de lay lai phien.

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'SCHOOL_ADMIN' | 'FACULTY_MANAGER';
  unitId: string;
  mustChangePassword: boolean;
  twoFactorEnabled: boolean;
  // vai tro cua TK bat buoc dung 2FA; chua bat thi chi duoc vao trang thiet lap
  twoFactorRequired?: boolean;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'CHECKIN_OPEN' | 'CHECKIN_CLOSED' | 'REVIEWING' | 'FINALIZED' | 'CANCELLED';

export type FacultyViewMode = 'NONE' | 'ALL' | 'SELECTED';
export type CheckinState = 'NOT_AVAILABLE' | 'NOT_YET' | 'OPEN' | 'CLOSED';

export interface EventItem {
  id: string;
  unit: { id: string; name: string; code: string; type: 'SCHOOL' | 'FACULTY' } | null;
  title: string;
  description: string | null;
  locationName: string | null;
  latitude: number | null;
  longitude: number | null;
  radiusM: number | null;
  startAt: string;
  endAt: string;
  checkinOpenAt: string;
  checkinCloseAt: string;
  hasDrl: boolean;
  drlPoints: number | null;
  samCode?: string | null;
  samName?: string | null;
  controlLevel: 'NORMAL' | 'CODE' | 'TIGHT' | 'STRONG';
  requireCheckout: boolean;
  graceMinutes: number;
  hasVerifyCode: boolean;
  facultyViewMode: FacultyViewMode;
  // cac khoa duoc chon (che do SELECTED); null khi dang o danh sach hoac khong co quyen xem
  facultyViewUnitIds: string[] | null;
  canManage: boolean;
  status: EventStatus;
  checkinState: CheckinState;
  cancelReason: string | null;
  archivedAt: string | null;
}

export interface Unit {
  id: string;
  name: string;
  code: string;
  type: 'SCHOOL' | 'FACULTY';
  isActive?: boolean;
}

export interface QrInfo {
  purpose: 'CHECKIN' | 'CHECKOUT';
  token: string;
  url: string;
  createdAt: string;
}

export interface Counters {
  checkinCount: number;
  checkoutCount: number;
  onTimeCount: number;
  lateCount: number;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

let accessToken: string | null = null;
let onSessionLost: () => void = () => {};
let refreshing: Promise<boolean> | null = null;

export function setSessionLostHandler(fn: () => void) {
  onSessionLost = fn;
}

async function toError(res: Response): Promise<ApiError> {
  const body = await res.json().catch(() => null);
  return new ApiError(res.status, body?.code ?? 'ERROR', body?.message ?? 'Có lỗi xảy ra, vui lòng thử lại.');
}

// gop nhieu request cung luc het han thanh mot lan refresh (token xoay vong, goi 2 lan se that bai)
function refresh(): Promise<boolean> {
  refreshing ??= fetch('/api/admin/auth/refresh', { method: 'POST' })
    .then(async (res) => {
      if (!res.ok) return false;
      accessToken = (await res.json()).accessToken;
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function send(path: string, init: RequestInit, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`/api${path}`, { ...init, headers });
  if (res.status === 401 && retry && (await refresh())) return send(path, init, false);
  if (res.status === 401) onSessionLost();
  return res;
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw await toError(res);
  return res.status === 204 ? (undefined as T) : res.json();
}

// anh QR can header Authorization nen tai ve dang blob roi tao object URL
export async function fetchBlobUrl(path: string): Promise<string> {
  const res = await send(path, {});
  if (!res.ok) throw await toError(res);
  return URL.createObjectURL(await res.blob());
}

// Dang nhap buoc 1. TK bat 2FA: chua co phien, tra token tam de nop ma 6 so o buoc 2 (loginTwoFactor).
export type LoginResult = { user: User } | { challengeToken: string };

export async function login(email: string, password: string): Promise<LoginResult> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw await toError(res);
  const data = await res.json();
  if (data.twoFactorRequired) return { challengeToken: data.challengeToken };
  accessToken = data.accessToken;
  return { user: data.user };
}

export async function loginTwoFactor(challengeToken: string, proof: { code?: string; recoveryCode?: string }): Promise<User> {
  const res = await fetch('/api/admin/auth/login/2fa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeToken, ...proof }),
  });
  if (!res.ok) throw await toError(res);
  const data = await res.json();
  accessToken = data.accessToken;
  return data.user;
}

// ---------- 2FA (TOTP) ----------

export interface TwoFactorStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesLeft: number;
}

export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
  qrDataUrl: string;
}

export async function restoreSession(): Promise<User | null> {
  if (!(await refresh())) return null;
  return api<User>('GET', '/admin/auth/me');
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<User> {
  const data = await api<{ accessToken: string; user: User }>('PATCH', '/admin/auth/password', { currentPassword, newPassword });
  accessToken = data.accessToken;
  return data.user;
}

export async function logout(): Promise<void> {
  await fetch('/api/admin/auth/logout', { method: 'POST' }).catch(() => {});
  accessToken = null;
}

// ---------- giai doan 4: duyet, khieu nai, sinh vien, bao cao ----------

export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface AttendanceRow {
  id: string;
  mssv: string;
  fullName: string;
  email: string | null;
  faculty: { id: string; name: string } | null;
  checkinAt: string;
  checkoutAt: string | null;
  timeliness: 'ON_TIME' | 'LATE';
  source: 'SELF' | 'MANUAL';
  reviewStatus: ReviewStatus;
  reviewNote: string | null;
  drlAwarded: number | null;
  confirmCode: string | null;
  editCount: number;
  distanceM: number | null;
  deviceRef: string | null;
  client: string | null; // "Chrome 126 · Android 14"
  voidedAt: string | null;
  voidReason: string | null;
  flags: Array<{ code: string; detail: Record<string, unknown> | null }>;
}

// [NV] A07: ngan keo chi tiet mot luot
export interface AttendanceDetail {
  attendance: AttendanceRow;
  edits: Array<{
    at: string;
    actorType: 'STUDENT' | 'ADMIN';
    actorName: string | null;
    reason: string | null;
    changes: Array<{ field: string; from: string | null; to: string | null }>;
  }>;
  otherAttendances: Array<{
    attendanceId: string;
    eventId: string;
    eventTitle: string;
    eventStartAt: string;
    checkinAt: string;
    mssv: string;
    reviewStatus: ReviewStatus;
    voided: boolean;
    drlAwarded: number | null;
  }>;
}

export interface AttendanceSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  voided: number;
  flagged: number;
  cleanPending: number;
  noCheckout: number;
}

export type AppealType = 'WRONG_INFO' | 'NO_CHECKIN' | 'PROXY_CHECKIN' | 'DUPLICATE_MSSV';
export type AppealStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface AppealItem {
  id: string;
  event: { id: string; title: string };
  attendanceId: string | null;
  mssv: string;
  fullName: string | null;
  contactEmail: string | null;
  type: AppealType;
  content: string;
  status: AppealStatus;
  deadlineAt: string;
  handledAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

export interface StudentItem {
  mssv: string;
  fullName: string;
  faculty: { id: string; name: string } | null;
  firstSeenAt: string;
  mergedInto: string | null;
  attendanceCount: number;
  totalDrl: number;
}

export interface StudentHistoryItem {
  attendanceId: string;
  eventId: string;
  eventTitle: string;
  eventStartAt: string;
  checkinAt: string;
  reviewStatus: ReviewStatus;
  drlAwarded: number | null;
  voided: boolean;
}

export interface DrlReport {
  by: 'student' | 'faculty';
  items: Array<Record<string, string | number>>;
  total: number;
  page: number;
  limit: number;
  totalDrl: number;
}

// tai tep ve may (vd. Excel) qua fetch co token, roi kich hoat tai xuong
export async function download(path: string, filename: string): Promise<void> {
  const url = await fetchBlobUrl(path);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const qs = (o: Record<string, string | number | undefined | null>): string => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ---------- giai doan 5: tong quan, nhac viec, quan tri he thong ----------

export interface Compared {
  value: number;
  previous: number;
}

export interface Overview {
  range: { from: string; to: string; days: number };
  kpis: {
    attendance: Compared;
    onTimeRate: { value: number | null; previous: number | null };
    students: Compared;
    drl: Compared;
    pendingReview: number;
    openAppeals: number;
  };
  daily: Array<{ date: string; attendance: number; onTime: number }>;
  byFaculty: Array<{ facultyId: string; faculty: string; attendance: number; drl: number }>;
  live: Array<{
    id: string; title: string; unitName: string | null; startAt: string; endAt: string;
    checkinCount: number; checkoutCount: number; onTimeCount: number; lateCount: number;
  }>;
  recent: Array<{ id: string; title: string; unitName: string | null; startAt: string; status: EventStatus; attendanceCount: number }>;
}

export interface Reminders {
  pendingReview: Array<{ eventId: string; title: string; endAt: string; status: EventStatus; pendingCount: number }>;
  appealsDue: Array<{
    appealId: string; eventId: string; eventTitle: string; mssv: string; fullName: string | null; deadlineAt: string; overdue: boolean;
  }>;
}

export interface UserItem {
  id: string;
  email: string;
  fullName: string;
  role: User['role'];
  unitId: string;
  isActive: boolean;
  mustChangePassword: boolean;
  twoFactorEnabled: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditItem {
  id: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  beforeJson: unknown;
  afterJson: unknown;
  reason: string | null;
  ip: string | null;
  createdAt: string;
}

// ---------- giai doan 6: quan ly hoat dong ----------

export type ActivityStatus = 'DRAFT' | 'PENDING_PLAN' | 'IN_PROGRESS' | 'PENDING_EVAL' | 'EVALUATED' | 'LOCKED';
export type Evaluation = 'COMPLETED' | 'NOT_COMPLETED';
export type Reward = 'APPROVED' | 'REJECTED';
export type LinkGroup = 'MEDIA' | 'PUBLICATION' | 'RESULT';
export type LinkType = 'FACEBOOK' | 'VIDEO' | 'PHOTO' | 'INFOGRAPHIC' | 'NEWS' | 'OTHER';

export interface ActivityLink {
  id: string;
  group: LinkGroup;
  type: LinkType;
  url: string;
  publishedOn: string | null;
  needsReview: boolean;
}

export interface Activity {
  id: string;
  code: string;
  academicYear: { id: string; name: string } | null;
  unit: { id: string; name: string; code: string } | null;
  category: { id: string; name: string } | null;
  level: 'SCHOOL' | 'FACULTY' | 'CLASS';
  name: string;
  startAt: string;
  endAt: string;
  location: string | null;
  mode: 'ONSITE' | 'ONLINE' | 'HYBRID';
  participation: string[];
  samActivityCode: string | null;
  samSupportCode: string | null;
  samAttendCode: string | null;
  samAttendPoints: number | null;
  samSupportPoints: number | null;
  targetAudience: string | null;
  expectedCount: number | null;
  actualCount: number | null;
  actualSource: 'ATTENDANCE' | 'MANUAL' | null;
  manualCount: number | null;
  budgetPlanned: number | null;
  budgetActual: number | null;
  ownerName: string | null;
  ownerPhone: string | null;
  planUrl: string | null;
  note: string | null;
  status: ActivityStatus;
  returnNote: string | null;
  returnedAt: string | null;
  submittedAt: string | null;
  evaluation: Evaluation | null;
  evaluationNote: string | null;
  evaluatedAt: string | null;
  reward: Reward | null;
  rewardNote: string | null;
  lockedAt: string | null;
  counts: { media: number; publication: number; result: number };
  coUnits: Array<{ id: string; name: string }>;
  links?: ActivityLink[];
  events?: Array<{ id: string; title: string; startAt: string; attendanceCount: number }>;
  canEdit: boolean;
  canSubmit: boolean;
  canReview: boolean;
}

export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  planDeadline: string | null;
  reportDeadline: string | null;
  locked: boolean;
  lockedAt: string | null;
}

export interface ActivityCategory {
  id: string;
  name: string;
  position: number;
  isActive: boolean;
}

export interface TimelineItem {
  kind: 'WORKFLOW' | 'VERSION';
  at: string;
  actor: string | null;
  action: string;
  note: string | null;
  version: number | null;
  diff: Record<string, { from: unknown; to: unknown }> | null;
}

export interface ChecklistCriterion {
  key: string;
  label: string;
  auto: boolean;
  passed: boolean | null;
}

export interface ActivityComment {
  id: string;
  author: string | null;
  content: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  read: boolean;
  createdAt: string;
}

export interface BulkResult {
  done: string[];
  failed: Array<{ id: string; message: string }>;
}

export interface ActivityGroup {
  key: string;
  label: string;
  total: number;
  completed: number;
  notCompleted: number;
  withMedia: number;
  participants: number;
}

export interface ActivityStats {
  year: { id: string; name: string };
  kpi: {
    total: number; evaluated: number; completed: number; notCompleted: number; completionRate: number | null; rewarded: number;
    participants: number; withMedia: number; missingMedia: number; mediaLinks: number; publicationLinks: number;
    budgetPlanned: number; budgetActual: number;
  };
  byStatus: Record<string, number>;
  byUnit: ActivityGroup[];
  byCategory: ActivityGroup[];
  byMonth: ActivityGroup[];
}

// ---- Doan - Hoi phi: du tru kinh phi, de nghi chi, tong ket ----
export type OutOfPlan = 'NO_PLAN' | 'OVER_AMOUNT';
export type ExpenseStatus = 'PENDING' | 'APPROVED' | 'CANCELLED';

export interface BudgetPlan {
  id: string;
  academicYearId: string;
  unit: { id: string; name: string };
  content: string;
  amount: number;
  approvedAmount: number;
  pendingAmount: number;
  remaining: number;
}

export interface Expense {
  id: string;
  code: string;
  academicYearId: string;
  unit: { id: string; name: string };
  plan: { id: string; content: string; amount: number } | null;
  content: string;
  amount: number;
  requesterName: string;
  status: ExpenseStatus;
  outOfPlan: OutOfPlan | null;
  warning: OutOfPlan | null;
  approvedAt: string | null;
  approvedByName: string | null;
  cancelReason: string | null;
  createdAt: string;
  // nguoi ky in tren phieu (chot luc duyet); null = chua chon, in theo danh muc hien tai
  signers: Signer[] | null;
}

export interface Signer {
  title: string; // co the 2 dong (xuong dong bang \n)
  name: string;
}

export interface SignerRow extends Signer {
  id: string;
  sortOrder: number;
}

export interface BudgetSummary {
  academicYearId: string;
  total: number;
  spent: number;
  remaining: number;
  percentSpent: number | null;
  spentInPlan: number;
  outOfPlan: { count: number; total: number };
  pending: { count: number; total: number };
  byUnit: Array<{ unitId: string; unitName: string; total: number; spent: number }>;
}
