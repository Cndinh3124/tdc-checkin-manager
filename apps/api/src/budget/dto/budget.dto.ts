// DTO Doan - Hoi phi: du tru kinh phi, de nghi chi, tong ket
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min, ValidateNested } from 'class-validator';
import { PaginationQuery } from '../../common/dto/pagination.dto';
import { emptyToNull, line } from '../../common/dto/transforms';
import { MAX_MONEY } from '../budget-rules';

const MONEY_MSG = `Số tiền phải là số nguyên đồng, từ 1 đến ${MAX_MONEY.toLocaleString('en-US').replace(/,/g, '.')}`;
const CONTENT_MSG = 'Nội dung từ 3 đến 500 ký tự';

export class CreatePlanDto {
  @IsUUID() academicYearId: string;
  @IsUUID() unitId: string;
  @Transform(line) @IsString() @Length(3, 500, { message: CONTENT_MSG }) content: string;
  @IsInt({ message: MONEY_MSG }) @Min(1, { message: MONEY_MSG }) @Max(MAX_MONEY, { message: MONEY_MSG }) amount: number;
}

export class UpdatePlanDto {
  @IsOptional() @Transform(line) @IsString() @Length(3, 500, { message: CONTENT_MSG }) content?: string;
  @IsOptional() @IsInt({ message: MONEY_MSG }) @Min(1, { message: MONEY_MSG }) @Max(MAX_MONEY, { message: MONEY_MSG }) amount?: number;
}

export class PlanQuery {
  @IsUUID() academicYearId: string;
  @IsOptional() @IsUUID() unitId?: string;
}

export class CreateExpenseDto {
  @IsUUID() academicYearId: string;
  // bo trong = don vi cua nguoi lap; quan ly khoa chi lap duoc cho don vi trong pham vi
  @IsOptional() @IsUUID() unitId?: string;
  @IsOptional() @Transform(emptyToNull) @IsUUID() planId?: string | null;
  @Transform(line) @IsString() @Length(3, 500, { message: CONTENT_MSG }) content: string;
  @IsInt({ message: MONEY_MSG }) @Min(1, { message: MONEY_MSG }) @Max(MAX_MONEY, { message: MONEY_MSG }) amount: number;
  @Transform(line) @IsString() @Length(2, 150, { message: 'Tên người đề nghị từ 2 đến 150 ký tự' }) requesterName: string;
}

export class UpdateExpenseDto {
  // null / chuoi rong = bo lien ket du tru
  @IsOptional() @Transform(emptyToNull) @IsUUID() planId?: string | null;
  @IsOptional() @Transform(line) @IsString() @Length(3, 500, { message: CONTENT_MSG }) content?: string;
  @IsOptional() @IsInt({ message: MONEY_MSG }) @Min(1, { message: MONEY_MSG }) @Max(MAX_MONEY, { message: MONEY_MSG }) amount?: number;
  @IsOptional() @Transform(line) @IsString() @Length(2, 150) requesterName?: string;
}

export class ExpenseQuery extends PaginationQuery {
  @IsUUID() academicYearId: string;
  @IsOptional() @IsUUID() unitId?: string;
  @IsOptional() @IsIn(['PENDING', 'APPROVED', 'CANCELLED']) status?: 'PENDING' | 'APPROVED' | 'CANCELLED';
  // true = chi ngoai ke hoach (da duyet va bi gan canh bao)
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() outOfPlan?: boolean;
}

export class SummaryQuery {
  @IsUUID() academicYearId: string;
  @IsOptional() @IsUUID() unitId?: string;
}

// ---- nguoi ky tren phieu de nghi chi ----
export const MAX_SIGNERS = 5; // them cot "Nguoi de nghi" nua la 6 cot tren mot trang A4
const TITLE_MSG = 'Chức danh từ 2 đến 150 ký tự (tối đa 3 dòng)';
// chuc danh co the nhieu dong: giu xuong dong, bo dong trong va khoang trang thua, toi da 3 dong
const titleLines = ({ value }: { value: unknown }) =>
  typeof value === 'string'
    ? value.split(/\r?\n/).map((l) => l.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 3).join('\n')
    : value;

export class SignerInputDto {
  @Transform(titleLines) @IsString() @Length(2, 150, { message: TITLE_MSG }) title: string;
  @Transform(line) @IsString() @Length(2, 100, { message: 'Họ tên người ký từ 2 đến 100 ký tự' }) name: string;
}

export class CreateSignerDto extends SignerInputDto {}

export class UpdateSignerDto {
  @IsOptional() @Transform(titleLines) @IsString() @Length(2, 150, { message: TITLE_MSG }) title?: string;
  @IsOptional() @Transform(line) @IsString() @Length(2, 100, { message: 'Họ tên người ký từ 2 đến 100 ký tự' }) name?: string;
}

const SIGNERS_MSG = `Phiếu cần từ 1 đến ${MAX_SIGNERS} người ký`;
export class SetSignersDto {
  @IsArray({ message: SIGNERS_MSG }) @ArrayMinSize(1, { message: SIGNERS_MSG }) @ArrayMaxSize(MAX_SIGNERS, { message: SIGNERS_MSG })
  @ValidateNested({ each: true }) @Type(() => SignerInputDto) signers: SignerInputDto[];
}

// duyet: bo trong = lay danh muc nguoi ky hien tai
export class ApproveExpenseDto {
  @IsOptional() @IsArray({ message: SIGNERS_MSG }) @ArrayMinSize(1, { message: SIGNERS_MSG }) @ArrayMaxSize(MAX_SIGNERS, { message: SIGNERS_MSG })
  @ValidateNested({ each: true }) @Type(() => SignerInputDto) signers?: SignerInputDto[];
}
