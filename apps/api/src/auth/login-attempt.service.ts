// Dem lan dang nhap sai theo cap (tai khoan, IP) - dac ta 8.1, 8.4
// [BM] Khoa theo tai khoan thuan tuy cho ke tan cong khoa duoc moi admin bang cach co tinh nhap sai
// (email admin doan duoc). Dem theo cap (tai khoan, IP) thi chi IP cua ke tan cong bi chan.
// Bo dem nam trong bo nho (mot ban backend); khoa toan tai khoan o DB la lop phong ngu thu hai.
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ipBucket } from '../public/ip-bucket';
import { RateLimitService } from '../public/rate-limit.service';

export const IP_MAX_FAILED = 5; // sai 5 lan tu mot IP voi mot tai khoan -> IP do bi chan
export const IP_WINDOW_MS = 15 * 60 * 1000;

@Injectable()
export class LoginAttemptService implements OnModuleDestroy {
  private readonly limits = new RateLimitService();

  onModuleDestroy(): void {
    this.limits.onModuleDestroy();
  }

  private key(email: string, ip: string): string {
    return `login:${email.trim().toLowerCase()}:${ipBucket(ip)}`; // IPv6 gom /64 de doi dia chi trong dai khong lach duoc gioi han
  }

  isBlocked(email: string, ip: string): boolean {
    return this.limits.count(this.key(email, ip)) >= IP_MAX_FAILED;
  }

  recordFailure(email: string, ip: string): void {
    this.limits.hit(this.key(email, ip), IP_MAX_FAILED, IP_WINDOW_MS);
  }

  recordSuccess(email: string, ip: string): void {
    this.limits.delete(this.key(email, ip));
  }

  reset(): void {
    this.limits.clear();
  }
}
