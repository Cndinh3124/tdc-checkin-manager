// Hang so cua duong diem danh cong khai - dac ta 3.4, 4, 5, 8.4
export const DEVICE_COOKIE = 'tdc_dev';
// ban sao cookie giu o localStorage cua client, gui lai khi cookie bi xoa; van kiem HMAC nen khong gia duoc
export const DEVICE_HEADER = 'x-device-token';
export const DEVICE_COOKIE_PATH = '/api/public'; // [BM] cookie chi gui toi nhom API nay
export const DEVICE_COOKIE_MAX_AGE_MS = 365 * 24 * 3600_000; // dac ta 4: 1 nam

export const MAX_EDITS = 3; // [NV] 3.4
export const APPEAL_IP_MAX_PER_HOUR = 60; // [BM] chong gui khieu nai tran ngap tu mot nguon (IPv6 gom theo /64)

// [BM] gioi han nhap sai ma 4 so (chi co 10.000 kha nang) - dac ta 5.2
export const CODE_MAX_FAILS = 5; // moi luot diem danh
export const CODE_LOCK_MS = 15 * 60_000;
// [BM] moi IP (IPv6 gom theo /64) chi duoc nhap sai toi da CODE_IP_MAX_FAILS lan / su kien / CODE_LOCK_MS, va chi phan do duoc
// cong vao tran chung: mot nguon khong the tu no "tam dung" ca su kien cua nguoi khac, cung khong do ma nhanh hon bang cach doi cookie.
// De CGNAT (nhieu sinh vien chung mot IPv4) van go nham vai lan.
export const CODE_IP_MAX_FAILS = 30;
export const EVENT_CODE_FAIL_LIMIT = 500; // tran chung cua su kien trong mot cua so, vi cookie thiet bi tao mien phi
export const EVENT_CODE_WINDOW_MS = 10 * 60_000;

export const GPS_LOW_ACCURACY_M = 150; // [NV] 5.3
export const BURST_WINDOW_MS = 60_000; // [NV] 5.3
export const BURST_MIN_MSSV = 3;
// [NV] 5.3 SHARED_PHONE: hai MSSV khac nhau, cung fingerprint, tren hai ma thiet bi (cookie) khac nhau trong cung su kien.
// KHONG dung IP: sinh vien diem danh bang 3G/4G (CGNAT: nhieu nguoi chung IP, IP lai doi giua cac cell).
// Fingerprint it phan biet (nhieu may cung doi), nen luat chi chay khi CA HAI luot co GPS va gan nhau; cua so ngan vi
// nguoi diem danh ho dien hai lan lien tiep tren mot may chi mat vai chuc giay.
export const SHARED_PHONE_WINDOW_MS = 2 * 60_000;
export const SHARED_PHONE_RADIUS_M = 10; // GPS ngoai troi sai vai met; hai toa do xa hon thi khong phai cung mot may
export const MAX_MSSV_LEN = 20; // = do dai cot, du khi QTV doi bieu thuc MSSV

export const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/; // 128-bit base64url, xem QrService.newToken
