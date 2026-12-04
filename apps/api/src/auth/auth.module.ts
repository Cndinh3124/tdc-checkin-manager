import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginAttemptService } from './login-attempt.service';
import { RecoveryCode } from './entities/recovery-code.entity';
import { RefreshToken } from './entities/refresh-token.entity';
import { TwoFactorService } from './two-factor.service';
import { TokenService } from './token.service';
import { AdminUser } from '../users/entities/admin-user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([RefreshToken, RecoveryCode, AdminUser])],
  controllers: [AuthController],
  providers: [AuthService, TokenService, LoginAttemptService, TwoFactorService],
  exports: [TokenService, TwoFactorService],
})
export class AuthModule {}
