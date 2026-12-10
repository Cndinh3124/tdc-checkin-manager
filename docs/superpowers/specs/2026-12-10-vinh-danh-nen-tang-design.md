# Thiết kế: Vinh danh – Tuyên dương, giai đoạn 1 (nền tảng)

Ngày: 2026-12-10 · Nhánh: `feat/khen-thuong-nen-tang`
Nguồn yêu cầu: đặc tả "Menu Tuyên dương danh hiệu Đoàn – Hội" (bản do Đoàn trường gửi).

## 1. Bối cảnh và mục đích

Đoàn – Hội trường muốn số hóa việc xét danh hiệu sinh viên (Sinh viên 5 tốt và các danh hiệu khác): hồ sơ sinh viên, minh chứng theo tiêu chí, xét duyệt, tổng hợp Excel, sản phẩm vinh danh, thống kê. Đây chính là **module Khen thưởng** ghi trong `CLAUDE.md` (khen thưởng **sinh viên**, khác với trường `reward` của `activities`).

Toàn bộ phân hệ được chia làm 4 giai đoạn, mỗi giai đoạn một thiết kế và các PR riêng:

1. **Nền tảng** (tài liệu này): hồ sơ sinh viên, tài khoản sinh viên, upload ảnh.
2. Danh hiệu, bộ tiêu chí (có phiên bản theo năm học), nhập minh chứng, xét duyệt 3 trạng thái, phân công người xét, khóa sau khi chốt.
3. Tổng hợp kết quả, xuất Excel, dashboard thống kê.
4. Thiết kế và xuất sản phẩm vinh danh (mẫu cố định trước, kéo-thả sau).

Giai đoạn 1 phải xong trước vì mọi giai đoạn sau đều cần hồ sơ, đăng nhập sinh viên và upload.

## 2. Quyết định đã chốt với người yêu cầu

| Vấn đề | Quyết định |
|---|---|
| Công nghệ | Giữ Node/NestJS + MySQL của hệ thống hiện tại (đặc tả ghi PHP/cPanel, không theo) |
| Đoàn khoa / Hội khoa | Là **cùng một đơn vị**: dùng luôn bảng `units` hiện có, hồ sơ chỉ có một `unit_id` |
| Sinh viên đăng nhập | **MSSV + mật khẩu**, mật khẩu ban đầu **bằng chính MSSV** |
| Bộ phận xét duyệt | **Cán bộ Đoàn trường** (tài khoản admin đã có), được phân công theo danh hiệu × năm học (làm ở giai đoạn 2) |
| Sản phẩm vinh danh | Cả mẫu cố định và kéo-thả (giai đoạn 4) |
| Lớp chặn rủi ro mật khẩu = MSSV | Bắt đổi mật khẩu lần đầu; khóa tạm 5 lần sai / 15 phút; khoa reset được về MSSV; tài khoản chỉ sinh ra từ danh sách import |
| Quyền sửa hồ sơ | Họ tên, MSSV, lớp, khoa: chỉ cán bộ khoa / admin sửa. Sinh viên chỉ tự đổi ảnh chân dung |
| Đăng nhập sinh viên | Cách 1A: module riêng, khóa ký token riêng, không đụng module `auth` |
| Nén ảnh | Cách 2A: nén trên trình duyệt (canvas → WebP), server chỉ kiểm tra; không thêm thư viện |
| Nơi lưu file trên server thật | **Gắn thư mục máy chủ vào container** (không lưu ảnh trong MySQL); cần trưởng nhóm duyệt sửa `docker-compose.yml` |

## 3. Mục tiêu, không làm, phản mục tiêu

**Mục tiêu giai đoạn 1**
- Admin / cán bộ khoa import danh sách sinh viên từ Excel → tạo (hoặc cập nhật) hồ sơ và tài khoản.
- Tra cứu, xem, sửa hồ sơ trong phạm vi đơn vị; thêm hồ sơ lẻ bằng tay.
- Sinh viên đăng nhập bằng MSSV, bị bắt đổi mật khẩu lần đầu, xem hồ sơ của mình, cập nhật ảnh chân dung.
- Cán bộ khoa reset mật khẩu sinh viên khoa mình.
- Hạ tầng lưu file ảnh dùng chung cho các giai đoạn sau (minh chứng).

**Không làm ở giai đoạn này**
- Danh hiệu, tiêu chí, đăng ký danh hiệu, minh chứng, xét duyệt, phân công người xét (giai đoạn 2; bảng phân công cần bảng danh hiệu nên dời sang đó).
- Excel tổng hợp, thống kê, vinh danh.
- Sinh viên tự đăng ký tài khoản, quên mật khẩu qua email.

**Phản mục tiêu (làm vậy là hỏng dù chạy được)**
- Sửa bất kỳ bảng / module cũ nào ngoài các ngoại lệ `CLAUDE.md` cho phép.
- Token sinh viên dùng được ở bất kỳ API admin nào, hoặc ngược lại.
- Cán bộ khoa thấy, sửa, reset tài khoản của sinh viên khoa khác.
- Ảnh lưu kèm vị trí GPS, hoặc file truy cập được qua đường dẫn tĩnh không kiểm quyền.
- Ghi vào `students` (bảng điểm danh) từ module mới.

## 4. Ràng buộc (từ `CLAUDE.md` và hệ thống đang chạy)

- Chỉ bảng mới + migration riêng + module riêng. Ngoại lệ: đăng ký module trong `app.module.ts`, entity + migration trong `database/data-source.ts`, route trong `apps/web/src/main.tsx`, hàm/kiểu trong `apps/web/src/api.ts`.
- Không thêm thư viện lớn; web chỉ React thuần + `styles.css`. `exceljs`, `argon2`, `multer` (đi kèm `@nestjs/platform-express`) đã có.
- Không `synchronize`; migration chỉ `CREATE TABLE` và FK trỏ tới bảng có sẵn; CHECK viết tay.
- Quy ước entity: PK `char(36)` UUID sinh bằng `randomUUID()`, snake_case, index `IDX_<bang>_<cot>`, `UQ_...`, thời gian nghiệp vụ `datetime(3)`, `created_at`/`updated_at` `datetime(6)`, UTC.
- Mọi endpoint: DTO class-validator (`@Transform(trim)`), kiểm quyền, phạm vi đơn vị trong service qua `UnitScopeService` (ngoài phạm vi → **404**), audit log cho thao tác đổi trạng thái, đổi trạng thái trong `ds.transaction` + `pessimistic_write`.
- Bảng `students` hiện có chỉ có dòng khi sinh viên **đã điểm danh ít nhất một lần** và module mới không được ghi vào đó, nên hồ sơ vinh danh **tự lưu** họ tên / lớp / đơn vị, không phụ thuộc `students`.

## 5. Các cách đã cân nhắc

**Đăng nhập sinh viên**
- **1A (đã chọn):** module `student-auth` riêng, bảng tài khoản + refresh token riêng, khóa ký riêng, route `@Public()` + guard riêng. Không đụng `auth`; đổi lại có code gần giống `auth`.
- 1B: thêm loại tài khoản vào hạ tầng `auth` hiện có. Ít trùng code nhưng phải sửa `JwtAuthGuard`/`TokenService` (trái ràng buộc) và dễ sót kiểm tra → sinh viên vào được API admin.
- 1C: cookie phiên thuần, không JWT. Đơn giản nhưng lệch cách web đang làm, phải tự chống CSRF cho mọi API.

**Nén ảnh**
- **2A (đã chọn):** nén trên trình duyệt bằng canvas, server kiểm magic bytes + dung lượng. Không thư viện mới. Nhược điểm: người gọi API trực tiếp có thể gửi ảnh chưa nén (vẫn bị chặn ở định dạng và ≤ 500 KB).
- 2B: `sharp` trên server. Chuẩn hóa chắc chắn nhưng là thư viện native, phải xin trưởng nhóm. Có thể thêm sau mà không đổi thiết kế.

## 6. Thiết kế

### 6.1 Module

| Thư mục | Nội dung |
|---|---|
| `apps/api/src/rewards/` | Hồ sơ sinh viên, import, reset mật khẩu, lưu file. API admin `/api/admin/rewards/...` và API sinh viên `/api/student/...` (trừ auth) |
| `apps/api/src/student-auth/` | Đăng nhập, refresh, đăng xuất, đổi mật khẩu sinh viên; `StudentAuthGuard`, decorator `@CurrentStudent()`, `@StudentAllowPasswordChange()` |

Cả hai import vào `app.module.ts`; entity và migration đăng ký trong `data-source.ts`. Một migration duy nhất cho giai đoạn 1: `<timestamp>-add-rewards-foundation.ts`.

### 6.2 Bảng mới

Tiền tố `reward_` để gom nhóm và tránh trùng tên bảng cũ.

**`reward_student_profiles`**: hồ sơ, dùng lại qua các năm (năm học gắn ở bản đăng ký danh hiệu, giai đoạn 2).

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | char(36) PK | |
| `mssv` | varchar(20) | `UQ_reward_student_profiles_mssv`; chuẩn hóa in hoa, `^[A-Z0-9]{1,20}$` như `students.dto.ts` |
| `full_name` | varchar(100) | |
| `class_name` | varchar(30) | Lớp sinh hoạt |
| `unit_id` | varchar(36) FK → `units.id` ON DELETE RESTRICT | Đoàn = Hội khoa. `IDX_reward_student_profiles_unit` |
| `photo_file_id` | char(36) NULL FK → `reward_files.id` ON DELETE SET NULL | Ảnh chân dung hiện tại |
| `is_active` | tinyint(1) default 1 | Ngừng hồ sơ thay cho xóa |
| `created_by` | varchar(36) NULL | admin tạo |
| `created_at`, `updated_at` | datetime(6) | |

Index thêm: `IDX_reward_student_profiles_name` (`full_name`), `IDX_reward_student_profiles_class` (`class_name`).

**`reward_student_accounts`**: tách khỏi hồ sơ để dữ liệu đăng nhập không lẫn vào truy vấn hồ sơ.

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | char(36) PK | `sub` của token |
| `profile_id` | char(36) FK → profiles ON DELETE CASCADE | `UQ_reward_student_accounts_profile` |
| `password_hash` | varchar(255) NULL | argon2id như admin. **NULL = chưa đặt mật khẩu, mật khẩu hiện tại là MSSV** (xem 6.3) |
| `must_change_password` | tinyint(1) default 1 | |
| `failed_login_count` | int default 0 | |
| `locked_until` | datetime(3) NULL | |
| `last_login_at` | datetime(3) NULL | |
| `password_changed_at` | datetime(3) NULL | |
| `created_at`, `updated_at` | datetime(6) | |

Trạng thái hoạt động lấy theo `profiles.is_active` (một nguồn duy nhất). CHECK: `password_hash IS NOT NULL OR must_change_password = 1`.

*Lý do để NULL (quyết định của người thiết kế):* mật khẩu ban đầu là MSSV nên băm nó không thêm bảo mật gì, mà băm argon2 cho 2000 dòng import mất 1–2 phút CPU, vượt `proxy_read_timeout 30s` của nginx. Để NULL thì import nhanh, reset mật khẩu chỉ là đặt lại NULL.

**`reward_student_refresh_tokens`**: giống `refresh_tokens` của admin: `id`, `account_id` FK CASCADE, `token_hash` char(64) UQ, `expires_at`, `revoked_at`, `replaced_by`, `created_at`.

**`reward_files`**: mọi file của module (ảnh chân dung bây giờ, minh chứng ở giai đoạn 2).

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `id` | char(36) PK | |
| `profile_id` | char(36) FK → profiles ON DELETE RESTRICT | Chủ hồ sơ, dùng để kiểm quyền. `IDX_reward_files_profile` |
| `kind` | varchar(20) | CHECK `IN ('PHOTO','EVIDENCE')` |
| `storage_key` | varchar(255) | Đường dẫn tương đối trong thư mục upload, do server sinh |
| `mime` | varchar(20) | CHECK `IN ('image/jpeg','image/png','image/webp')`, lấy từ magic bytes |
| `size_bytes` | int | CHECK `<= 512000` |
| `sha256` | char(64) | |
| `uploaded_by_type` | varchar(10) | CHECK `IN ('ADMIN','STUDENT')` |
| `uploaded_by_id` | char(36) | |
| `deleted_at` | datetime(3) NULL | Xóa mềm; file vật lý dọn sau |
| `created_at` | datetime(6) | |

### 6.3 Đăng nhập sinh viên (`/api/student/auth`)

| Endpoint | Mô tả |
|---|---|
| `POST login` `{ mssv, password }` | Throttle như admin (`LOGIN_RATE_LIMIT_PER_MIN`, mặc định 5/phút/IP). Cùng các bước với `AuthService.login`: luôn chạy một lần argon2 verify (hash giả khi không có TK **hoặc khi `password_hash` NULL**, để thời gian phản hồi như nhau); nếu `password_hash` NULL thì so mật khẩu nhập với MSSV bằng `timingSafeEqual`, hồ sơ ngừng / đang khóa tạm / sai → cùng một lỗi chung, sai 5 lần khóa 15 phút, thành công thì xóa đếm và ghi `last_login_at` |
| `POST refresh` | Cookie `tdc_srt`, `path=/api/student/auth`, httpOnly, SameSite=Strict, Secure theo `COOKIE_SECURE`; xoay vòng như admin; kiểm Origin cùng host |
| `POST logout` | Thu hồi refresh token, xóa cookie |
| `GET me` | Cho phép khi `must_change_password` |
| `PATCH password` `{ currentPassword, newPassword }` | `assertStrongPassword` + **không được trùng MSSV**; đặt `must_change_password=false`; thu hồi mọi refresh token cũ, cấp phiên mới |

**Khóa ký token:** dẫn xuất từ `JWT_ACCESS_SECRET` bằng HMAC-SHA256 với nhãn cố định `tdc-student-jwt-v1` (khóa khác hẳn khóa admin, nhưng không cần thêm biến môi trường hay sửa `config/env.ts`). Payload `{ sub: accountId, typ: 'student' }`, `HS256`, hạn bằng access token admin.
- Token admin gửi tới API sinh viên → sai chữ ký → 401; token sinh viên gửi tới API admin → `JwtAuthGuard` cũ verify bằng khóa admin → sai chữ ký → 401. Không cần sửa guard cũ.

**`StudentAuthGuard`** (gắn ở controller sinh viên, các route đó cũng gắn `@Public()` để guard toàn cục bỏ qua): verify bằng khóa sinh viên, kiểm `typ`, đọc lại tài khoản + hồ sơ từ DB mỗi request (hồ sơ ngừng có hiệu lực ngay), chặn khi `must_change_password` trừ route có `@StudentAllowPasswordChange()`. Gắn `req.student = { accountId, profileId, mssv, unitId, ip }`.

### 6.4 API admin (`/api/admin/rewards`), cả `SCHOOL_ADMIN` và `FACULTY_MANAGER`

| Endpoint | Mô tả |
|---|---|
| `GET profiles` | `PaginationQuery` + lọc `q` (tên / MSSV), `className`, `unitId`, `active`; trả `Page<ProfileDto>`; `Cache-Control: no-store`; lọc theo `visibleUnitIds` |
| `GET profiles/:id` | 404 nếu ngoài phạm vi |
| `POST profiles` | Thêm lẻ; tạo luôn tài khoản (mật khẩu = MSSV, bắt đổi). Trùng MSSV → 409 `PROFILE_MSSV_EXISTS` |
| `PATCH profiles/:id` | Sửa họ tên, lớp, đơn vị (đơn vị đích cũng phải trong phạm vi, nên **chuyển sinh viên sang khoa khác chỉ `SCHOOL_ADMIN` làm được**; khoa cần chuyển thì báo Đoàn trường). MSSV không sửa được (sai thì ngừng hồ sơ và tạo lại) |
| `POST profiles/:id/deactivate`, `.../activate` | Ngừng hồ sơ thì thu hồi refresh token của tài khoản |
| `POST profiles/:id/reset-password` | `password_hash = NULL` (mật khẩu về MSSV), `must_change_password=1`, xóa đếm sai / khóa tạm, thu hồi token |
| `POST profiles/import` (multipart, `.xlsx` ≤ 1 MB, ≤ 2000 dòng; 2000 dòng `.xlsx` chỉ khoảng 100 KB, vừa giới hạn `client_max_body_size 1m` hiện tại của nginx) | Xem 6.5 |
| `GET profiles/import-template` | File mẫu `.xlsx` |
| `PUT profiles/:id/photo` (multipart) | Thay ảnh chân dung (xem 6.6) |
| `GET files/:id` | Trả file nếu hồ sơ chủ trong phạm vi |

### 6.5 Import Excel

- Cột: `MSSV`, `Họ và tên`, `Lớp`, `Mã đơn vị` (`units.code`). Đọc bằng `exceljs`, nhận diện cột theo tiêu đề, bỏ dòng trống.
- Tham số `dryRun=true|false`. Luôn kiểm toàn bộ file trước; **có bất kỳ dòng lỗi nào thì không ghi gì** và trả danh sách lỗi theo số dòng. `dryRun=true` chỉ trả kết quả kiểm (số tạo mới, số cập nhật, số không đổi, lỗi) để web hiện bản xem trước; người dùng bấm xác nhận thì gọi lại với `dryRun=false`.
- Lỗi theo dòng: thiếu cột, MSSV sai định dạng, MSSV lặp trong file, mã đơn vị không tồn tại / ngừng hoạt động, đơn vị ngoài phạm vi của người import, MSSV đã có hồ sơ thuộc đơn vị ngoài phạm vi (thông báo chung "Không thể nhập MSSV này, liên hệ Đoàn trường", không nói hồ sơ ở khoa nào).
- MSSV đã có hồ sơ trong phạm vi → cập nhật họ tên / lớp / đơn vị nếu khác; **không đụng mật khẩu**. Hồ sơ đang ngừng thì giữ nguyên trạng thái.
- MSSV mới → tạo hồ sơ + tài khoản (`password_hash` NULL, bắt đổi). Không có bước băm nên 2000 dòng chạy trong vài giây. Toàn bộ ghi trong một transaction.
- Audit: một bản ghi `REWARD_PROFILE_IMPORT` với số liệu tổng (không liệt kê dữ liệu cá nhân từng dòng).

### 6.6 Lưu file ảnh

**Phía web** (hàm dùng chung `apps/web/src/imageCompress.ts`): đọc ảnh, vẽ lại lên canvas (cạnh dài tối đa 1600 px; ảnh chân dung 800 px), xuất `image/webp`, giảm chất lượng dần (0.85 → 0.5) đến khi ≤ 500 KB; vẽ lại qua canvas đồng thời loại bỏ EXIF (GPS). Không đạt được thì báo lỗi cho người dùng.

**Phía server:**
- `multer` memory storage, giới hạn 512000 byte, 1 file / request.
- Kiểm magic bytes (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`), không tin `Content-Type` hay đuôi file.
- Lưu vào thư mục `REWARD_UPLOAD_DIR` (module tự đọc `process.env`, mặc định `./data/rewards` khi chạy dev; khi khởi động kiểm tra ghi được, không được thì **dừng API với thông báo rõ** thay vì chạy rồi lỗi lúc upload), đường dẫn do server sinh: `profiles/<MSSV>/<uuid>.<ext>`. Giai đoạn 2 dùng `evidence/<MSSV>/<năm học>/<mã danh hiệu>/<mã tiêu chí>/<uuid>.<ext>` theo đặc tả.
- Ghi file xong mới ghi DB trong transaction; DB lỗi thì xóa file vừa ghi.
- Thay ảnh chân dung: bản cũ đánh `deleted_at`, file vật lý giữ lại (dọn bằng tác vụ sau, ngoài phạm vi).
- Web hiển thị ảnh bằng cách `fetch` kèm access token rồi `URL.createObjectURL` (thẻ `<img>` không gửi được header `Authorization`); CSP hiện có đã cho `img-src blob:` nên không phải sửa nginx.
- Trả file: stream với `Content-Type` từ DB, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, `Cache-Control: private, no-store`. Không có đường dẫn tĩnh nào tới thư mục upload.

### 6.7 API sinh viên (`/api/student`, qua `StudentAuthGuard`)

| Endpoint | Mô tả |
|---|---|
| `GET profile` | Hồ sơ của chính mình (MSSV, họ tên, lớp, tên đơn vị, có ảnh hay không) |
| `PUT profile/photo` | Đổi ảnh chân dung |
| `GET profile/photo` | Ảnh của chính mình |

Không có tham số id nào: sinh viên chỉ truy cập được dữ liệu của `req.student.profileId`.

### 6.8 Audit log

Dùng `AuditService` có sẵn (cột `actor_id` không có FK nên chứa được id tài khoản sinh viên). Thao tác của sinh viên ghi `entity = 'reward_student'`, `entity_id` = id hồ sơ, `after` có MSSV. Trang Nhật ký hiện có sẽ hiện id thô ở cột người thực hiện (vì nó chỉ tra tên trong `admin_users`); chấp nhận ở giai đoạn này, không sửa trang cũ.

| Hành động | Ai |
|---|---|
| `REWARD_PROFILE_CREATE`, `REWARD_PROFILE_UPDATE` (before/after: họ tên, lớp, đơn vị), `REWARD_PROFILE_DEACTIVATE`, `REWARD_PROFILE_ACTIVATE` | admin |
| `REWARD_PROFILE_IMPORT` (số tạo / cập nhật) | admin |
| `REWARD_STUDENT_PASSWORD_RESET` | admin |
| `REWARD_PROFILE_PHOTO` | admin hoặc sinh viên |
| `REWARD_STUDENT_LOGIN`, `REWARD_STUDENT_PASSWORD_CHANGE`, `REWARD_STUDENT_LOCKED` | sinh viên |

Không bao giờ đưa hash, token, mật khẩu vào before/after.

### 6.9 Web

- **Admin** (trong `Layout` hiện có, cả hai vai trò): `/khen-thuong/ho-so` (danh sách, lọc, thêm lẻ, import có bước xem trước, tải file mẫu), `/khen-thuong/ho-so/:id` (xem / sửa, đổi ảnh, ngừng / mở lại, reset mật khẩu có hộp xác nhận). Hàm gọi API thêm vào `api.ts`.
- **Sinh viên** (bố cục riêng, không dùng `Layout` admin): `/cong-sinh-vien/dang-nhap`, `/cong-sinh-vien/doi-mat-khau`, `/cong-sinh-vien/ho-so` (không dùng `/sinh-vien`: route đó đã là trang "Hồ sơ sinh viên" của admin). Gọi API qua file mới `src/studentApi.ts`; access token sinh viên giữ trong bộ nhớ (context riêng, không dùng `localStorage`), refresh qua cookie khi tải lại trang.
- Mục menu "Khen thưởng" trong `Layout` là sửa file cũ: **cần trưởng nhóm đồng ý**; nếu không, tạm truy cập bằng đường dẫn trực tiếp.

### 6.10 Test

E2e (`test/rewards-*.e2e-spec.ts`, theo mẫu `test/appeals.e2e-spec.ts`):
- Import: dry run không ghi; file có một dòng lỗi thì không ghi gì; tạo mới + cập nhật; import lại không đổi mật khẩu; khoa import đơn vị khoa khác → lỗi dòng.
- Phạm vi: khoa A không xem / sửa / reset / xem ảnh hồ sơ khoa B → 404.
- Đăng nhập sinh viên: đúng MSSV/MSSV → chỉ gọi được `me` và `password`; đổi mật khẩu trùng MSSV → 400; 5 lần sai → khóa; hồ sơ ngừng → không đăng nhập, token cũ bị chặn; reset mật khẩu → token cũ hết hiệu lực.
- Cách ly token: token sinh viên gọi API admin → 401; token admin gọi API sinh viên → 401.
- Upload: file không phải ảnh (đổi đuôi) → 400; > 500 KB → 400; sinh viên chỉ lấy được ảnh của mình.
- Validate DTO (400), trùng MSSV (409), có ghi audit cho từng hành động trên.

Web (vitest): `imageCompress` (mock canvas), trang đăng nhập sinh viên, bảng import xem trước.

### 6.11 Triển khai

- Migration chỉ tạo 4 bảng mới; `down()` xóa theo thứ tự ngược.
- Biến môi trường mới **tùy chọn**: `REWARD_UPLOAD_DIR`. Cập nhật `.env.example` (file cũ, thay đổi nhỏ; ghi trong PR).
- **Lưu file trên server thật** (đã chốt: gắn thư mục, không lưu trong MySQL). Container `api` đang `read_only: true`, nên:
  - `docker-compose.yml`, service `api`: thêm `volumes: ["/var/lib/tdc-qr/rewards:/data/rewards"]` và `REWARD_UPLOAD_DIR: /data/rewards` trong `environment`. Dùng thư mục máy chủ (bind mount) thay cho named volume: không phải sửa `Dockerfile`, và sao lưu bằng đường dẫn rõ ràng. *(Quyết định của người thiết kế.)*
  - Trên máy chủ: `mkdir -p /var/lib/tdc-qr/rewards && chown 1000:1000 /var/lib/tdc-qr/rewards && chmod 700 ...` (container chạy `USER node`, uid 1000).
  - Sao lưu: thêm **script mới** `deploy/backup/backup-files.sh` (nén thư mục ảnh thành `.tar.gz`, quyền `600`, giữ `KEEP_DAYS` bản như `backup.sh`), không sửa `backup.sh`. Thêm hướng dẫn cron và khôi phục vào `docs/trien-khai.md`.
  - Sửa `docker-compose.yml` và `docs/trien-khai.md` là đụng file cũ: tách thành một PR riêng nhỏ, **ghi rõ để trưởng nhóm duyệt**. Ước tính dung lượng: ảnh chân dung khoảng 1500 × 150 KB ≈ 0,2 GB; minh chứng ở giai đoạn 2 khoảng 4–5 GB mỗi năm học.
  - Nếu sau này chạy nhiều bản API trên nhiều máy thì thư mục này phải chuyển sang ổ dùng chung; hiện tại triển khai một máy (`docs/trien-khai.md`) nên chưa cần.
- Không cần đổi nginx (import ≤ 1 MB, ảnh ≤ 500 KB).

## 7. Chia PR đề xuất

1. `feat/khen-thuong-entity`: 4 entity + migration + đăng ký.
2. `feat/khen-thuong-student-auth`: module `student-auth` + test cách ly token.
3. `feat/khen-thuong-ho-so`: hồ sơ, import, reset mật khẩu, file + test.
4. `feat/khen-thuong-web`: trang admin và cổng sinh viên.
5. `feat/khen-thuong-deploy`: `docker-compose.yml`, `backup-files.sh`, `docs/trien-khai.md`, `.env.example` (cần trưởng nhóm duyệt; phải merge trước khi bật tính năng trên server thật).

## 8. Để lại cho người làm

- Tên class / file cụ thể, cách tách service trong `rewards/`.
- Bố cục chi tiết các trang web, theo style hiện có.
- Thông điệp lỗi cụ thể (tiếng Việt có dấu), mã lỗi theo dạng `REWARD_...`.
