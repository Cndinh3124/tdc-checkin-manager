# Nhật ký giai đoạn 9: mức kiểm soát "Mạnh", hình thức tổ chức chọn nhiều, mã SAM khi đánh giá báo cáo, siết bảo mật trước khi triển khai

Ngày: 25/11/2026. Sửa trực tiếp trên bản làm việc, **chưa commit** (nhánh `feat/student-warnings`, cùng các thay đổi bảo mật còn dở ở phần cuối).

## Đã làm

### 1. Mức kiểm soát "Mạnh — mã QR định vị + mã số bí mật"

Thêm mức thứ ba cạnh Thường và Chặt (`ControlLevel = 'NORMAL' | 'TIGHT' | 'STRONG'`). **Chặt giữ nguyên.** Không cần migration (cột `control_level` là `varchar(10)`).

| | Thường | Chặt | Mạnh |
|---|---|---|---|
| QR điểm danh vào | có | có | có |
| QR điểm danh ra + bắt buộc điểm danh ra | tùy chọn | bắt buộc | bắt buộc |
| Mã 4 số khi **điểm danh ra** | không | có | có |
| Mã 4 số khi **điểm danh vào** | không | không | **có** |
| Vị trí GPS (QR "định vị") | tùy chọn | tùy chọn | **bắt buộc có tọa độ + bán kính ở sự kiện; sinh viên phải gửi GPS trong bán kính** |

- Hàm dùng chung: `needsSecretCode(level)` (Chặt hoặc Mạnh có mã 4 số) và `assertStrongHasGeo(...)` trong `events/event-rules.ts`. Mọi chỗ trước đây so sánh `=== 'TIGHT'` đã đổi sang `needsSecretCode`.
- Tạo / sửa / nhân bản sự kiện mức Mạnh mà thiếu tọa độ → 400 `STRONG_REQUIRES_GEO`; xóa tọa độ của sự kiện Mạnh cũng bị chặn (kiểm tra **sau** khi gộp mức kiểm soát lẫn tọa độ mới nên đổi cả hai trong một lần sửa vẫn được). Mức Mạnh tự bật điểm danh ra và sinh mã 4 số như mức Chặt.
- Điểm danh vào (`CheckinService.verifyEntryCode`): thiếu mã → 400 `VERIFY_CODE_REQUIRED`; sai → 400 `VERIFY_CODE_INVALID` kèm `attemptsLeft`. Chặn dò mã 4 số (10.000 khả năng) bằng ba lớp:
  1. trần chung của sự kiện trong DB (`event_code_failures`, dùng lại của điểm danh ra): 500 lần sai / 10 phút → 429 `CODE_ENTRY_PAUSED`;
  2. tối đa 5 lần thử / thiết bị / sự kiện rồi khóa 15 phút → 429 `CODE_LOCKED`. Chưa có lượt điểm danh nên không "lấy phiếu" theo lượt được như lúc ra; bộ đếm nằm **trong bộ nhớ** (một bản backend, restart thì mất), phiếu lấy trước khi so sánh nên gửi song song cũng không vượt;
  3. giới hạn tần suất theo thiết bị / IP sẵn có ở `PublicGuard`.
  Thứ tự: luật GPS → chặn dùng chung điện thoại → mã 4 số, để sinh viên ngoài bán kính hay bị chặn dùng chung không đốt lượt thử và không đẩy sự kiện vào trạng thái tạm dừng.
- Điểm danh ra ở mức Mạnh: như Chặt (mã 4 số + GPS).
- Public `GET /public/events/by-token/:token` trả `verifyCodeRequired = true` cho **QR vào** (Mạnh) và QR ra (Chặt / Mạnh).
- Web: form sự kiện có lựa chọn "Mạnh" (nhắc phải nhập vị trí, kiểm tra ngay ở client), chi tiết sự kiện và tab QR hiện đúng nhãn / hướng dẫn, trang điểm danh của sinh viên có ô "Mã 4 số do ban tổ chức đọc tại chỗ" ở bước nhập thông tin; mã sai quay về bước nhập và hiện số lần còn lại.

### 2. Báo cáo hoạt động cấp khoa: hình thức tổ chức chọn nhiều

Thay ô chọn một "Hình thức" bằng nhóm hộp chọn (có thể chọn nhiều):

- **Trực tiếp**: có sinh viên hỗ trợ (`ONSITE_SUPPORT`), có sinh viên tham gia (`ONSITE_ATTEND`)
- **Online**: có sinh viên hỗ trợ (`ONLINE_SUPPORT`), có sinh viên tham gia (`ONLINE_ATTEND`)
- **Phối hợp** (khoa, doanh nghiệp / địa phương gắn kết với khoa…): chỉ có sinh viên tham gia (`COOP_ATTEND`)

Quyết định:
- Cột mới `activities.participation` (`varchar(120)`, các mã cách nhau dấu phẩy, thứ tự cố định, bỏ trùng). Mảng trong API: `participation: string[]`, ít nhất 1, giá trị lạ / trùng / rỗng → 400.
- **Cột `mode` cũ giữ lại và suy ra** từ `participation` (có cả trực tiếp / phối hợp lẫn online → `HYBRID`; chỉ online → `ONLINE`; còn lại `ONSITE`) để lịch, báo cáo và client cũ không hỏng. Client cũ chỉ gửi `mode` thì quy đổi sang hình thức "có sinh viên tham gia"; gửi cả hai thì `participation` thắng. Không gửi gì → trực tiếp, có sinh viên tham gia.
- Migration `1794200000000-activity-participation-sam`: hồ sơ cũ suy ra từ `mode` (chỉ gán "có sinh viên tham gia" vì dữ liệu cũ không có thông tin hỗ trợ).
- Áp dụng cho mọi cấp hoạt động (trường / khoa / lớp), không riêng cấp khoa.
- Lịch sử thay đổi (`activity_versions`) và nhãn hiển thị có trường `participation`. Xuất Excel thêm cột "Hình thức tổ chức".

### 3. Mã SAM: cấp sau khi hồ sơ đủ nội dung, Đoàn trường nhập tay khi đánh giá báo cáo

Yêu cầu (chủ dự án, 25/11): chỉ cấp mã SAM **sau khi hoạt động đã đủ nội dung** (kế hoạch, minh chứng, đường link, báo cáo kết quả). Mã lấy từ phần mềm SAM khác nên **nhập tay**; mã hoạt động nội bộ `2026-001` vẫn tự sinh, riêng. *Bản đầu của tôi đặt ô mã ở bước duyệt kế hoạch; đã chuyển sang bước đánh giá báo cáo theo yêu cầu này.*

- Cột `activities.sam_activity_code`, `activities.sam_support_code` (`varchar(40)`, null). **Không ràng buộc cú pháp**; tham khảo file danh mục SAM của trường: mã dạng `252-01-301A-004`, mục "Hỗ trợ tổ chức…" có mã riêng. Nhận mọi chuỗi ≤ 40 ký tự, xuống dòng bị gộp thành khoảng trắng, chuỗi rỗng = xóa mã.
- **Duyệt kế hoạch không cần mã SAM** (lúc đó hồ sơ chưa có minh chứng / báo cáo).
- **Đánh giá "Hoàn thành" bắt buộc nhập mã** (`POST /admin/activities/:id/evaluate`, body thêm `samActivityCode?`, `samSupportCode?`; chỉ Đoàn trường). Quy tắc `assertSamComplete` (`activity-rules.ts`):
  - **Mã hoạt động SAM** luôn bắt buộc → 400 `SAM_CODE_REQUIRED` (rỗng / khoảng trắng / `null` đều bị từ chối);
  - **Mã hỗ trợ tổ chức SAM** bắt buộc **khi hoạt động có sinh viên hỗ trợ** (`ONSITE_SUPPORT` hoặc `ONLINE_SUPPORT`) → 400 `SAM_SUPPORT_CODE_REQUIRED`. *Đây là cách hiểu của tôi về "SAM bắt buộc"; nếu muốn luôn bắt buộc cả hai, sửa `assertSamComplete`.*
  - "Chưa hoàn thành" **không cấp mã**: không cần mã, mã gửi kèm bị bỏ qua. *Cũng là suy luận của tôi.*
  - Lần đánh giá bị từ chối không lưu gì (cùng một giao dịch), hồ sơ vẫn "Chờ đánh giá".
- "Đủ nội dung" được kiểm bằng điều kiện sẵn có: nộp kế hoạch cần link kế hoạch, nộp kết quả cần ít nhất một link báo cáo kết quả (`RESULT_REQUIRED`), và chỉ hồ sơ đã nộp kết quả mới tới bước đánh giá. Chưa thêm điều kiện mới (ví dụ bắt buộc có link truyền thông); nếu muốn, thêm vào `submitResult`.
- **Đánh giá hàng loạt** (`bulk/evaluate`) chỉ đánh giá "Hoàn thành" được hồ sơ **đã có mã nhập trước**; hồ sơ thiếu mã báo "Cần nhập Mã hoạt động SAM." trong `failed`, không ảnh hưởng hồ sơ khác. Mỗi hoạt động một mã riêng nên không có ô nhập mã chung cho cả lô.
- `PATCH /admin/activities/:id/sam-codes` (chỉ Đoàn trường) để **nhập trước / sửa**: chỉ khi hồ sơ ở "Chờ đánh giá" hoặc "Đã đánh giá" (trước đó → 409 `SAM_NOT_READY`; đã chốt → 409 `NOT_EDITABLE`, phải mở lại; năm học khóa → 409 `YEAR_LOCKED`). Không gửi một mã thì giữ nguyên; `null` / chuỗi rỗng thì xóa — **trừ khi hồ sơ đã đánh giá "Hoàn thành"** (không được xóa mã bắt buộc, 400 như trên); không gửi mã nào → 400 `NOTHING_TO_UPDATE`. Ghi `audit_logs` (`ACTIVITY_SAM_CODES`, trước / sau) và lịch sử phiên bản (`SAM_CODES`).
- Web: hộp thoại **Đánh giá** hiện hai ô mã (dấu * ô bắt buộc) khi chọn "Hoàn thành"; nút **"Mã SAM"** ở chi tiết hồ sơ (chờ đánh giá / đã đánh giá) để nhập trước hoặc sửa.
- Khoa **xem** được hai mã (chỉ đọc) nhưng không tự đặt được: DTO tạo / sửa hồ sơ từ chối trường lạ (400).
- Xuất Excel thêm hai cột mã SAM, đi qua `safeCell` (chặn formula injection).

### 4. Mã + điểm cấp cho sinh viên (tham gia / hỗ trợ)

Làm rõ (25/11): có **hai loại mã khác nhau**. **Mã hoạt động SAM** cấp cho chính hoạt động (ví dụ `2026-200`). **Mã + điểm tham gia** cấp cho sinh viên tham gia, **mã + điểm hỗ trợ** cấp cho sinh viên hỗ trợ; điểm là điểm rèn luyện mỗi sinh viên nhận (ví dụ 4). Tất cả do Đoàn trường **nhập tay**. *Bản đầu của mục này gắn điểm vào mã hoạt động là hiểu sai, đã sửa.*

- Cột mới `activities.sam_attend_code` (`varchar(40)`), `sam_attend_points`, `sam_support_points` (`decimal(6,2)`), migration `1794300000000-activity-sam-points`. Điểm ≥ 0, tối đa 1000, tối đa 2 chữ số thập phân; sai kiểu / âm / quá lớn → 400. `null` = xóa.
- Quy tắc `assertSamComplete` khi đánh giá "Hoàn thành":
  - Mã hoạt động SAM: luôn bắt buộc (`SAM_CODE_REQUIRED`).
  - Có sinh viên tham gia (`*_ATTEND`): bắt buộc Mã tham gia (`SAM_ATTEND_CODE_REQUIRED`) và Điểm tham gia (`SAM_POINTS_REQUIRED`).
  - Có sinh viên hỗ trợ (`*_SUPPORT`): bắt buộc Mã hỗ trợ (`SAM_SUPPORT_CODE_REQUIRED`) và Điểm hỗ trợ (`SAM_SUPPORT_POINTS_REQUIRED`).
  - Hoạt động chỉ có hỗ trợ thì không cần mã / điểm tham gia, và ngược lại.
- Cùng đường đi với mã SAM: `evaluate`, `PATCH /admin/activities/:id/sam-codes` (gửi riêng mã / điểm cũng được; sau "Hoàn thành" không xóa được mục bắt buộc), nhập trước để đánh giá hàng loạt (thiếu → báo trong `failed`), audit log, lịch sử phiên bản. Khoa xem được, không tự đặt được.
- Web: hộp thoại Đánh giá và "Mã SAM" luôn có ô Mã hoạt động SAM; hiện thêm cặp [mã tham gia | điểm tham gia] khi hoạt động có sinh viên tham gia, cặp [mã hỗ trợ | điểm hỗ trợ] khi có sinh viên hỗ trợ. Chi tiết hồ sơ chỉ hiện phần tương ứng. Excel thêm cột Mã tham gia, Điểm tham gia, Điểm hỗ trợ.
- Test: 7 ca trong `activity-participation-sam.e2e-spec.ts`; 63/63 ca hai file hoạt động qua trên MySQL 8.4 thật; web 40/40. Giao diện mới **chưa xem trên trình duyệt**.
- Hồ sơ **đã đánh giá "Hoàn thành" trước đợt này** chưa có mã / điểm tham gia, hỗ trợ; Đoàn trường nhập bù bằng nút "Mã SAM". Cần chạy thêm migration `1794300000000` trên server. Mặc định hồ sơ hiện có là "có sinh viên tham gia" nên sẽ bị đòi mã + điểm tham gia khi sửa mã.

## Siết bảo mật trước khi triển khai (cùng đợt, tách biệt với ba mục trên)

Các thay đổi này đã có từ trước trong bản làm việc, đã rà soát thêm ngày 25/11:
- **Chặn dùng chung điện thoại** khi điểm danh vào: cùng fingerprint trình duyệt (bắt buộc ở `CheckinDto`) và cùng IP với một lượt khác trong sự kiện → 409 `SHARED_PHONE`. Sinh viên điểm danh bằng 4G/5G, không qua Wi-Fi trường. **Giới hạn đã biết:** fingerprint do client gửi nên kẻ cố tình gian lận gửi chuỗi ngẫu nhiên là qua được; CGNAT của nhà mạng vẫn có thể khiến hai máy cùng đời, cùng IP bị chặn nhầm (xác suất thấp). Index `IDX_devices_fingerprint` (migration `1794100000000`).
- **Đăng nhập quản trị:** `LoginAttemptService` đếm sai theo cặp (tài khoản, IP): 5 lần / 15 phút rồi chặn IP đó; khóa cả tài khoản khi tổng lần sai từ nhiều IP đạt 20.
- **`HOST` mặc định `127.0.0.1`** (sau Apache / nginx); Docker đặt `0.0.0.0`.
- **Mới:** ở `NODE_ENV=production`, nếu API nghe vòng lặp (sau reverse proxy) mà thiếu `TRUST_PROXY=true` thì **không khởi động** (`loadEnv`), vì `req.ip` sẽ luôn là `127.0.0.1` làm hỏng giới hạn đăng nhập, giới hạn điểm danh và chặn dùng chung điện thoại.

## Kiểm thử

- Mới: `test/public-strong.e2e-spec.ts` (16 ca: tạo / sửa sự kiện Mạnh, thiếu / sai / đúng mã, ngoài bán kính, khóa 5 lần, sự kiện tạm dừng, điểm danh ra), `test/activity-participation-sam.e2e-spec.ts` (23 ca: mã SAM bắt buộc khi đánh giá, điều kiện mã hỗ trợ, đánh giá hàng loạt, nhập trước / sửa, các ca bị từ chối), thêm ca `loadEnv` + `TRUST_PROXY` vào `auth.e2e-spec.ts`. Các ca bị từ chối: thiếu mã, mã sai, mã dài, id lạ, khoa khác 404 / 403, chưa đăng nhập 401, trường lạ 400, hồ sơ đã chốt 409.
- **Cố ý làm hỏng kiểm tra** (bỏ kiểm tra mã ở điểm danh vào, bỏ kiểm tra quyền sửa mã SAM): 7 ca thất bại như mong đợi, rồi khôi phục.
- Chạy trên **MySQL 8.4 thật** (Docker, cổng 3307, DB riêng `tdc_qr_test`, container tạm).

- Sửa test cũ cho khớp: `activities.e2e-spec` (đánh giá "Hoàn thành" kèm mã SAM), `event-qr.e2e-spec` (case production cần `TRUST_PROXY`), `attendance-export.e2e-spec` (**lỗi có từ trước**: thêm điểm danh tay lúc "bây giờ" nhưng sự kiện mở điểm danh trước giờ bắt đầu 30 phút nên bị 400; đổi sang giờ trong khung mở).

## Chưa kiểm chứng / còn lại

- Giao diện mới (hộp chọn hình thức, hộp thoại SAM, ô nhập mã ở trang điểm danh) mới build và kiểm tra kiểu, **chưa xem trên trình duyệt / điện thoại thật**, chưa có test web.
- Cần chạy migration `1794100000000` và `1794200000000` trên server.
- Hồ sơ **đã đánh giá trước đợt này** có mã SAM trống (migration không điền được). Đoàn trường nhập bù bằng nút "Mã SAM"; từ lúc đó mới bắt buộc đủ.
- Khoa đổi hình thức sang "có sinh viên hỗ trợ" **sau khi đã đánh giá** thì mã hỗ trợ chưa bị đòi cho tới lần Đoàn trường mở nút "Mã SAM" và lưu.
- Bộ đếm sai mã ở điểm danh vào nằm trong bộ nhớ: nếu sau này chạy từ hai bản backend, mỗi bản đếm riêng (trần chung của sự kiện trong DB vẫn đúng).
- `deploy/server/` và file PDF hướng dẫn **chưa commit**: repo công khai, xem lại nội dung (tên miền, đường dẫn phpMyAdmin) trước khi đưa lên. Quyền ghi web root cho user chạy API trong `apply-apache.sh` nên thu hẹp.
