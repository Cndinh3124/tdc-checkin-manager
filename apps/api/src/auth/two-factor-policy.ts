// Vai tro nao bat buoc dung 2FA - cau hinh REQUIRE_2FA
import { AppEnv } from '../config/env';
import { AdminRole } from '../users/entities/admin-user.entity';

export function requiresTwoFactor(env: Pick<AppEnv, 'require2fa'>, role: AdminRole): boolean {
  return env.require2fa === 'all' || (env.require2fa === 'school_admin' && role === 'SCHOOL_ADMIN');
}
