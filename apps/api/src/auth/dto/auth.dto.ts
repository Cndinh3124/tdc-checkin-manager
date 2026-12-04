import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(190)
  email: string;

  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu' })
  @MaxLength(128)
  password: string;
}

export class ChangePasswordDto {
  @IsString() @MinLength(1) @MaxLength(128)
  currentPassword: string;

  @IsString() @MaxLength(128)
  newPassword: string;
}

export class TwoFactorLoginDto {
  @IsString() @MaxLength(2000)
  challengeToken: string;

  // mot trong hai: ma 6 so tu app, hoac ma khoi phuc
  @IsOptional() @IsString() @Matches(/^\d{6}$/, { message: 'Mã xác thực gồm đúng 6 chữ số.' })
  code?: string;

  @IsOptional() @IsString() @MaxLength(32)
  recoveryCode?: string;
}

export class TwoFactorCodeDto {
  @IsString() @Matches(/^\d{6}$/, { message: 'Mã xác thực gồm đúng 6 chữ số.' })
  code: string;
}

// tat 2FA / tao lai ma khoi phuc: phai co mat khau + ma 6 so hoac ma khoi phuc (chong dung phien bi danh cap)
export class TwoFactorConfirmDto {
  @IsString() @MinLength(1) @MaxLength(128)
  password: string;

  @IsOptional() @IsString() @Matches(/^\d{6}$/, { message: 'Mã xác thực gồm đúng 6 chữ số.' })
  code?: string;

  @IsOptional() @IsString() @MaxLength(32)
  recoveryCode?: string;
}
