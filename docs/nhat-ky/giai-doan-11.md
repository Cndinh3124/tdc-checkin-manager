# Nhật ký giai đoạn 11: gắn cờ điểm danh hộ theo thiết bị (đối xứng, có vai trò), bỏ IP khỏi luật mới, bổ sung Excel

Ngày: 02/12/2026. Sửa trực tiếp trên bản làm việc, **chưa commit** (nhánh `feat/student-warnings`).

## Vấn đề

1. `DEVICE_MULTI_MSSV` chỉ gắn cờ vào lượt **đến sau**. Nếu người có mặt (B) điểm danh hộ bạn vắng (A) trước rồi mới điểm danh cho mình, cờ rơi vào B (người thật), còn A (người được điểm danh hộ) sạch. Thứ tự điểm danh không cho biết ai là người được điểm danh hộ.
2. Cờ không có `detail`, người duyệt không biết MSSV nào dùng chung máy và ai là chủ máy.
3. Sinh viên điểm danh bằng 3G/4G: IP là địa chỉ CGNAT của nhà mạng (nhiều người chung IP, và IP đổi giữa các cell), nên không dùng được để ghép thiết bị. Tab ẩn danh cấp cookie mới nên cũng qua mặt `DEVICE_MULTI_MSSV`.

## Đã làm

### Gắn cờ đối xứng, có vai trò và chi tiết (`flag.worker.ts`, `flag-rules.ts`)

- **Vai trò**: `OWNER` (chủ máy), `SUSPECT` (nghi được điểm danh hộ), `UNKNOWN`. Chủ máy = MSSV gắn với thiết bị/fingerprint ở nhiều sự kiện nhất (hòa thì người xuất hiện sớm hơn; không có lịch sử hoặc hòa hoàn toàn thì `UNKNOWN`, không đoán). Hàm thuần `pickOwner`, `roleOf`.
- `DEVICE_MULTI_MSSV` (cùng mã thiết bị/cookie, khác sự kiện): gắn cờ cho lượt đang xét **và lượt gần nhất của mỗi MSSV khác** trên máy đó. Chi tiết: `{ role, others: [{ mssv, fullName, role, events, lastAt }] }`.
- **`SHARED_PHONE` (cờ mới)**: cùng một điện thoại thật nhưng khác mã thiết bị (tab ẩn danh, xóa cookie, trình duyệt nhúng Zalo/Facebook) trong cùng sự kiện. Điều kiện (hàm `sharedPhoneMatch`): cùng fingerprint, khác MSSV, khác mã thiết bị, cách nhau ≤ 2 phút, ít nhất một bên là thiết bị mới cấp tại lượt đó, **cả hai có GPS** và cách nhau ≤ 10 m. **Không dùng IP.** Gắn cờ cho mọi lượt trong nhóm, chi tiết có khoảng cách và độ lệch giờ.
- Chạy lại / có thêm người trong nhóm: chi tiết cờ được cập nhật, không nhân đôi cờ. Chèn cờ vẫn là `INSERT IGNORE` (+ `UPDATE detail_json` khi dòng đã có); thử `ON DUPLICATE KEY UPDATE` thì hai worker chạy song song bị deadlock.
- Chi tiết cờ không chứa tọa độ (giữ nguyên quy tắc `[BM]`).

### Xuất Excel (`attendances.service.ts`, `flag-export.ts`)

- Sheet "Điểm danh": thêm 5 cột **ở cuối** (không đổi vị trí các cột cũ, nhất là nhóm cột SAM): `Mã máy` (8 ký tự đầu, cùng mã = cùng thiết bị), `Vai trò máy`, `MSSV liên quan`, `Nhóm dùng chung máy` (khóa để lọc), `Chi tiết cờ` (cách bao nhiêu m, lệch bao nhiêu giây). Không xuất mã thiết bị đầy đủ, IP, mã xác nhận.
- Sheet mới **"Nghi điểm danh hộ"**: mỗi dòng một lượt bị gắn cờ dùng chung máy, các MSSV cùng nhóm nằm cạnh nhau, chủ máy đứng trước.
- Mọi ô chuỗi đi qua `safeCell` như trước.

### Giao diện duyệt (`format.tsx`, `Review.tsx`, `AttendanceDrawer.tsx`)

Nhãn cờ kèm vai trò ("Dùng chung điện thoại · Nghi điểm danh hộ"); ngăn chi tiết có mục "Dùng chung máy với" liệt kê MSSV, tên, vai trò, khoảng cách, độ lệch giờ. Cờ cũ chưa có chi tiết vẫn hiển thị bình thường.

## Không đổi (có chủ ý)

- **Chặn cứng `SHARED_PHONE` ở `checkin.service.ts`** (cùng fingerprint **và cùng IP** thì từ chối, giai đoạn 9) giữ nguyên vì đó là quyết định đã chốt. Với 3G/4G, nó có hai điểm yếu: **chặn nhầm** khi hai sinh viên cùng mẫu máy chung IP CGNAT, và **bỏ sót** khi IP của cùng một máy đổi giữa hai lần điểm danh. Cờ `SHARED_PHONE` mới bù cho điểm yếu thứ hai. Nếu thực tế thấy chặn nhầm nhiều, cân nhắc bỏ điều kiện IP ở bước chặn và chỉ giữ cờ.
- `BURST_SAME_FINGERPRINT` (≥ 3 MSSV trong 60 giây, cùng fingerprint + IP) giữ nguyên.

## Giới hạn đã biết

- Fingerprint do client gửi và ít phân biệt (nhiều máy cùng đời có cùng fingerprint). Vì vậy `SHARED_PHONE` đòi thêm GPS + thời gian + thiết bị mới; ngưỡng (`SHARED_PHONE_WINDOW_MS`, `SHARED_PHONE_RADIUS_M` trong `public.constants.ts`) **chưa được hiệu chỉnh trên dữ liệu thật**, nên xem tỉ lệ cờ sau sự kiện đầu rồi chỉnh.
- Sự kiện không có tọa độ thì `SHARED_PHONE` không chạy (không có GPS thì fingerprint + thời gian đơn lẻ sẽ gắn cờ nhầm hàng loạt ở giờ cao điểm).
- Người có chủ đích dùng hai điện thoại hoặc giả GPS vẫn qua được; mục tiêu là làm điểm danh hộ tốn công hơn và để lại bằng chứng cho người duyệt.
- Đầu học kỳ hầu hết sinh viên là "thiết bị mới" nên điều kiện "ít nhất một bên là thiết bị mới" ít loại trừ được; chủ yếu có tác dụng về sau.

## Kiểm thử

- API: `test/shared-phone.e2e-spec.ts` (11 test: hàm thuần, `DEVICE_MULTI_MSSV` đối xứng + vai trò, `SHARED_PHONE` các nhánh khớp/không khớp, bỏ IP, chạy lại, ba người cùng máy, Excel).
- Web: `drawer.test.tsx` thêm 2 test (vai trò + người dùng chung máy; cờ cũ không có chi tiết).
