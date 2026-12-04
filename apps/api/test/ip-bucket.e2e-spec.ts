// Gom dia chi IP thanh "nguon" de gioi han tan suat (khong dung DB)
import { ipBucket } from '../src/public/ip-bucket';
import { assertStrongPassword } from '../src/common/password-policy';

describe('ipBucket', () => {
  it('IPv4 giu nguyen, ::ffff:IPv4 bo tien to', () => {
    expect(ipBucket('203.0.113.7')).toBe('203.0.113.7');
    expect(ipBucket('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('IPv6 cung dai /64 ra cung mot nguon, khac dai ra nguon khac', () => {
    const a = ipBucket('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
    expect(ipBucket('2001:db8:1:2::1')).toBe(a);
    expect(ipBucket('2001:0db8:0001:0002:0:0:0:ffff')).toBe(a);
    expect(ipBucket('2001:db8:1:3::1')).not.toBe(a);
    expect(ipBucket('::1')).toBe('0:0:0:0::/64');
  });
});

describe('chinh sach mat khau', () => {
  const bad = (pw: string, email?: string) => expect(() => assertStrongPassword(pw, email)).toThrow();
  it('tu choi: ngan, chi so, pho bien, chua ten email', () => {
    bad('Abcdef1234!'); // 11 ky tu
    bad('123456789012');
    bad('aaaaaaaaaaaa');
    bad('nguyenvanan-2026!', 'nguyenvanan@tdc.edu.vn');
  });
  it('chap nhan mat khau dai, khong lien quan email', () => {
    expect(() => assertStrongPassword('Mat-khau-manh-2026!', 'admin@tdc.edu.vn')).not.toThrow();
  });
});
