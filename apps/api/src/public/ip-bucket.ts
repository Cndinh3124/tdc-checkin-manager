// Gom dia chi IP thanh "nguon" de gioi han: IPv4 giu nguyen, IPv6 lay tien to /64 (mot may / mot nha thuong co ca dai /64,
// nen doi dia chi trong dai do khong duoc coi la nguon moi). Dia chi IPv4 nhung duoi dang ::ffff:a.b.c.d duoc bo tien to.
import { isIPv6 } from 'net';

export function ipBucket(ip: string): string {
  const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4) return v4[1];
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.split('::');
  const a = head ? head.split(':') : [];
  const b = tail === undefined ? [] : tail ? tail.split(':') : [];
  const groups = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return groups.slice(0, 4).map((g) => parseInt(g || '0', 16).toString(16)).join(':') + '::/64';
}
