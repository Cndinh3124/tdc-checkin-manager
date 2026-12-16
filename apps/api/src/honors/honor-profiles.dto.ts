// DTO ho so sinh vien xet danh hieu (CN 1): them, sua, tim kiem, dang ky danh hieu
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import { PaginationQuery } from '../common/dto/pagination.dto';
import { line } from '../common/dto/transforms';
import { HONOR_FILE_MAX_BYTES } from './honor-files.service';

// MSSV: bo khoang trang, viet hoa; dinh dang chi tiet kiem tra o service theo cau hinh "Mau MSSV" (mssv_regex)
const mssv = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, '').toUpperCase() : value);
const name = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim() : value;
const MSSV_SHAPE = /^[A-Z0-9]{1,20}$/;
const MSSV_MSG = 'MSSV chỉ gồm chữ và số, tối đa 20 ký tự.';

// lien he (tuy chon): chuoi rong -> null de xoa; SDT bo khoang trang / dau cham / gach, +84 -> 0
const phone = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.replace(/[\s.\-()]/g, '');
  if (v === '') return null;
  return v.startsWith('+84') ? '0' + v.slice(3) : v;
};
const email = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim().toLowerCase();
  return v === '' ? null : v;
};
const PHONE_SHAPE = /^0\d{9,10}$/;
const PHONE_MSG = 'Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0 (hoặc +84).';
const EMAIL_MSG = 'Email không hợp lệ.';
const set = (_o: unknown, v: unknown) => v !== undefined && v !== null;

export class HonorProfileListQuery extends PaginationQuery {
  // tim theo ho ten hoac MSSV
  @IsOptional() @Transform(line) @IsString() @MaxLength(100)
  q?: string;

  @IsOptional() @Transform(line) @IsString() @MaxLength(50)
  className?: string;

  // Doan khoa = Hoi khoa: cung mot don vi (bang units)
  @IsOptional() @IsUUID()
  facultyUnitId?: string;

  // ho so co dang ky danh hieu trong nam hoc nay
  @IsOptional() @IsUUID()
  academicYearId?: string;
}

export class CheckMssvQuery {
  @Transform(mssv) @IsString() @Matches(MSSV_SHAPE, { message: MSSV_MSG })
  mssv: string;
}

export class CreateHonorProfileDto {
  @Transform(mssv) @IsString() @Matches(MSSV_SHAPE, { message: MSSV_MSG })
  mssv: string;

  @Transform(name) @IsString() @Length(2, 120, { message: 'Họ và tên từ 2 đến 120 ký tự.' })
  fullName: string;

  @Transform(line) @IsString() @Length(1, 50, { message: 'Lớp từ 1 đến 50 ký tự.' })
  className: string;

  @IsUUID('all', { message: 'Đơn vị Đoàn / Hội không hợp lệ.' })
  facultyUnitId: string;

  @Transform(phone) @ValidateIf(set) @IsString() @Matches(PHONE_SHAPE, { message: PHONE_MSG })
  phone?: string | null;

  @Transform(email) @ValidateIf(set) @IsEmail({}, { message: EMAIL_MSG }) @MaxLength(150)
  email?: string | null;
}

export class UpdateHonorProfileDto {
  @IsOptional() @Transform(mssv) @IsString() @Matches(MSSV_SHAPE, { message: MSSV_MSG })
  mssv?: string;

  @IsOptional() @Transform(name) @IsString() @Length(2, 120, { message: 'Họ và tên từ 2 đến 120 ký tự.' })
  fullName?: string;

  @IsOptional() @Transform(line) @IsString() @Length(1, 50, { message: 'Lớp từ 1 đến 50 ký tự.' })
  className?: string;

  @IsOptional() @IsUUID('all', { message: 'Đơn vị Đoàn / Hội không hợp lệ.' })
  facultyUnitId?: string;

  // gui null hoac chuoi rong de xoa
  @Transform(phone) @ValidateIf(set) @IsString() @Matches(PHONE_SHAPE, { message: PHONE_MSG })
  phone?: string | null;

  @Transform(email) @ValidateIf(set) @IsEmail({}, { message: EMAIL_MSG }) @MaxLength(150)
  email?: string | null;
}

export class HonorTitleListQuery {
  @IsOptional() @IsUUID()
  academicYearId?: string;
}

export class RegisterTitleDto {
  @IsUUID('all', { message: 'Danh hiệu không hợp lệ.' })
  titleId: string;
}

export const PORTRAIT_MAX_BYTES = HONOR_FILE_MAX_BYTES;

export interface HonorProfileDto {
  id: string;
  mssv: string;
  fullName: string;
  className: string;
  phone: string | null;
  email: string | null;
  faculty: { id: string; name: string; code: string };
  hasPortrait: boolean;
  applicationCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface HonorApplicationItemDto {
  id: string;
  status: string;
  className: string;
  title: { id: string; code: string; name: string };
  academicYear: { id: string; name: string };
  createdAt: Date;
}

export interface HonorTitleItemDto {
  id: string;
  code: string;
  name: string;
  academicYear: { id: string; name: string };
  submissionOpenAt: Date | null;
  submissionCloseAt: Date | null;
  locked: boolean;
  open: boolean;
}

export interface MssvCheckResultDto {
  mssv: string;
  existing: HonorProfileDto | null;
  // da co ho so nhung thuoc don vi ngoai pham vi nguoi xem (khong lo chi tiet)
  existsElsewhere: boolean;
  // goi y tu ho so diem danh (bang students) de khong phai nhap lai
  suggestion: { fullName: string; facultyUnitId: string | null } | null;
}

// du lieu tham chieu chi doc tu he thong diem danh (GET profiles/:id/reference)
export interface HonorReferenceDto {
  mssv: string;
  // dong trong bang students (chi co khi sinh vien da diem danh it nhat mot lan)
  student: { fullName: string; facultyUnitId: string | null; firstSeenAt: Date; mergedInto: string | null } | null;
  attendance: { total: number; approved: number; pending: number; rejected: number; approvedDrl: number };
  approvedAttendances: {
    attendanceId: string;
    eventId: string;
    eventTitle: string;
    eventStartAt: Date;
    checkinAt: Date;
    drlAwarded: number | null;
  }[];
  // co bat thuong (canh bao gian lan) tren cac luot diem danh chua huy
  flags: { flaggedAttendances: number; byCode: { code: string; count: number; lastAt: Date }[] };
}
