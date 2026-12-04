# Hướng dẫn sử dụng TDC-QR-Events (từng bước, có giải thích)

Hệ thống điểm danh sự kiện bằng mã QR, quản lý hồ sơ hoạt động, điểm rèn luyện (ĐRL) và kinh phí Đoàn – Hội của Trường Cao đẳng Công nghệ Thủ Đức.

Tài liệu này viết theo **đúng các màn hình hiện có trong ứng dụng** (đối chiếu với mã nguồn ở nhánh `feat/student-warnings`). Mỗi mục có: *làm gì → bấm ở đâu → vì sao hệ thống làm vậy*.

## Mục lục

- [0. Tổng quan](#0-tổng-quan)
- [Phần A. Dành cho sinh viên](#phần-a-dành-cho-sinh-viên)
- [Phần B. Dành cho cán bộ quản trị (Đoàn trường và quản lý khoa)](#phần-b-dành-cho-cán-bộ-quản-trị)
  - [B1. Đăng nhập, mật khẩu, xác thực 2 bước, thông báo](#b1-đăng-nhập-mật-khẩu-xác-thực-2-bước-thông-báo)
  - [B2. Tổng quan](#b2-tổng-quan)
  - [B3. Sự kiện và mã QR](#b3-sự-kiện-và-mã-qr)
  - [B4. Duyệt điểm danh và chốt điểm rèn luyện](#b4-duyệt-điểm-danh-và-chốt-điểm-rèn-luyện)
  - [B5. Khiếu nại](#b5-khiếu-nại)
  - [B6. Hồ sơ sinh viên](#b6-hồ-sơ-sinh-viên)
  - [B7. Báo cáo điểm rèn luyện](#b7-báo-cáo-điểm-rèn-luyện)
  - [B8. Hồ sơ hoạt động](#b8-hồ-sơ-hoạt-động)
  - [B9. Đoàn – Hội phí](#b9-đoàn--hội-phí)
- [Phần C. Chỉ dành cho Đoàn trường (mục Hệ thống)](#phần-c-chỉ-dành-cho-đoàn-trường)
- [Phần D. Dành cho người cài đặt / quản trị máy chủ](#phần-d-dành-cho-người-cài-đặt--quản-trị-máy-chủ)
- [Phần E. Quy trình mẫu một buổi sự kiện từ A đến Z](#phần-e-quy-trình-mẫu-một-buổi-sự-kiện-từ-a-đến-z)
- [Phần F. Bảng tra nhanh và câu hỏi thường gặp](#phần-f-bảng-tra-nhanh-và-câu-hỏi-thường-gặp)

---

## 0. Tổng quan

### 0.1. Ba nhóm người dùng

| Nhóm | Đăng nhập? | Dùng để làm gì |
|---|---|---|
| **Sinh viên** | Không cần tài khoản | Quét QR, nhập MSSV – họ tên – khoa để điểm danh; xem lịch sử; gửi khiếu nại |
| **Quản lý khoa** (`FACULTY_MANAGER`) | Có | Tạo và quản lý sự kiện, hoạt động, đề nghị chi **của khoa mình (và đơn vị cấp dưới)** |
| **Quản trị Đoàn trường** (`SCHOOL_ADMIN`) | Có | Mọi thứ của quản lý khoa, trên **toàn trường**, cộng thêm: duyệt kế hoạch hoạt động, đánh giá – khen thưởng, mở khóa sự kiện đã chốt, quản lý tài khoản – đơn vị – cấu hình – nhật ký, nhập dự trù kinh phí |

**Vì sao phân như vậy?** Điểm rèn luyện và kinh phí là dữ liệu nhạy cảm. Hệ thống kiểm tra quyền **ở máy chủ** (không chỉ ẩn nút trên giao diện): quản lý khoa mở dữ liệu của khoa khác sẽ nhận “không tìm thấy”.

### 0.2. Đường đi của dữ liệu

```
Tạo sự kiện (Nháp) → Công bố → Mở điểm danh → sinh viên quét QR → Đóng điểm danh
        → Duyệt từng lượt → Chốt sự kiện (cộng ĐRL, khóa dữ liệu)
        → (7 ngày) khiếu nại → Báo cáo ĐRL / xuất Excel
```

Song song có hai nhánh:

- **Hồ sơ hoạt động** (kế hoạch → duyệt → báo cáo → đánh giá → khen thưởng): có thể *gắn* các buổi điểm danh vào để số người tham gia tự lấy từ điểm danh.
- **Đoàn – Hội phí**: dự trù kinh phí → đề nghị chi → duyệt → xuất phiếu Word.

### 0.3. Thanh menu bên trái (quản trị)

| Nhóm | Mục | Ai thấy |
|---|---|---|
| (đầu) | Tổng quan (kèm số việc cần xử lý) | Tất cả |
| Hoạt động | Hồ sơ hoạt động, Lịch hoạt động, Thống kê hoạt động | Tất cả |
| Điểm danh | Sự kiện, Khiếu nại | Tất cả |
| Đoàn – Hội phí | Tổng kết kinh phí, Dự trù kinh phí, Đề nghị chi, Chi ngoài kế hoạch, Người ký phiếu | Người ký phiếu: chỉ Đoàn trường |
| Sinh viên | Hồ sơ sinh viên, Báo cáo ĐRL | Tất cả |
| Hệ thống | Tài khoản quản trị, Đơn vị, Năm học và lĩnh vực, Cấu hình, Chưa đóng phí, Nhật ký | **Chỉ Đoàn trường** |
| Tài khoản | Đổi mật khẩu, Xác thực 2 bước | Tất cả |

Góc trên bên phải: chuông 🔔 **Thông báo** (có số chưa đọc) và menu tài khoản (hiện họ tên, vai trò, đơn vị; có “Đổi mật khẩu” và “Đăng xuất”).

---

## Phần A. Dành cho sinh viên

> Địa chỉ trang điểm danh dạng `https://<tên-miền>/diem-danh/<mã>`. Mã này nằm sẵn trong QR nên **sinh viên không phải gõ địa chỉ**.

### A1. Điểm danh vào

**Chuẩn bị:** điện thoại có Internet; nếu sự kiện yêu cầu vị trí thì bật GPS (định vị). Nên dùng **chính điện thoại của mình**.

**Các bước**

1. Mở camera (hoặc ứng dụng quét QR) và quét mã QR do ban tổ chức chiếu/dán. Trang điểm danh mở ra, hiện tên sự kiện, thời gian, địa điểm và nhãn “Điểm danh vào”.
2. Kiểm tra dòng trạng thái ngay dưới tên sự kiện:
   - “Điểm danh sẽ mở lúc …”: chưa đến giờ, chờ rồi quét lại.
   - “Sự kiện đã đóng điểm danh”: hết giờ, xem mục [A5 Khiếu nại](#a5-khiếu-nại).
3. Điền form **Thông tin điểm danh**:
   - **Mã số sinh viên**: ví dụ `24211TM1152`. Hệ thống tự viết hoa và bỏ khoảng trắng. Sai định dạng sẽ báo “MSSV không đúng định dạng”.
   - **Họ và tên**, **Khoa** (chọn trong danh sách), **Email** (không bắt buộc).
   - **Mã 4 số** (chỉ hiện nếu sự kiện thuộc hình thức “vào + mã 4 số” hoặc mức Mạnh): nhập mã mà ban tổ chức **đọc to hoặc chiếu tại chỗ**.
4. Bấm **Tiếp tục** → màn **Xác nhận thông tin** hiện “Bạn là … MSSV …, khoa …?”.
5. Bấm **Xác nhận điểm danh**. Nếu sự kiện yêu cầu vị trí, trình duyệt sẽ hỏi quyền → chọn **Cho phép**.
6. Thành công: hiện **vé điểm danh** gồm họ tên, MSSV, giờ vào, nhãn **Đúng giờ / Trễ giờ** và **Mã xác nhận**. Nên chụp màn hình lưu lại.

**Giải thích**

- *Vì sao có bước xác nhận?* Để sinh viên kiểm tra lại MSSV trước khi gửi, tránh điểm danh nhầm.
- *Đúng giờ / Trễ giờ*: nếu đến sau giờ bắt đầu quá số phút “ân hạn” (mặc định theo cấu hình, ban tổ chức có thể đổi) thì tính trễ. Trễ vẫn được ghi nhận, người duyệt quyết định.
- *Vì sao phải xin vị trí?* Sự kiện có đặt toạ độ và bán kính sẽ **chặn cứng** nếu không có GPS, GPS kém chính xác (sai số > 150 m) hoặc đứng ngoài bán kính. Thông báo lỗi cố ý **không nói khoảng cách** để không ai dò ngược được vị trí sự kiện.
- *Bấm hai lần / mất mạng rồi gửi lại có bị tính hai lượt không?* Không. Mỗi lần gửi mang một “khóa chống trùng”; gửi lại sẽ trả về kết quả cũ.
- *Điện thoại này đã điểm danh rồi mà quét lại?* Hệ thống hiện lại vé cũ thay vì tạo lượt mới.

### A2. Xem vé và sửa thông tin

Trên vé có nút **Sửa thông tin (N lần)**:

1. Bấm nút, sửa MSSV, họ tên, khoa hoặc email.
2. Bấm **Lưu thay đổi**.

Giải thích: mỗi lượt chỉ được sửa **tối đa 3 lần** và chỉ khi sự kiện còn mở điểm danh; **mọi thay đổi được ghi lại** để người duyệt xem được lịch sử sửa.

### A3. Điểm danh ra

Áp dụng khi sự kiện yêu cầu điểm danh ra (các hình thức “vào + ra”, Chặt, Mạnh).

1. Cuối buổi, quét **mã QR điểm danh ra** (khác mã QR vào).
2. **Dùng đúng điện thoại đã điểm danh vào.** Nếu không, trang báo “Bạn chưa điểm danh vào sự kiện này bằng thiết bị này”.
3. Nhập **mã 4 số** (nếu có yêu cầu) và cho phép vị trí → bấm **Điểm danh ra**.

Giải thích: điểm danh ra chứng minh sinh viên ở lại đến cuối buổi, và là điều kiện để **được cộng điểm** khi sự kiện bắt buộc điểm danh ra. Nhập sai mã 4 số sẽ báo “Còn N lần thử” — **mỗi lượt chỉ có 5 lần thử**, hệ thống chặn tạm khi dò mã.

### A4. Xem lịch sử điểm danh trên máy này

Từ vé bấm **Xem lịch sử điểm danh trên máy này**, hoặc vào `/tra-cuu`.

- Hiện các sự kiện mà **điện thoại này** đã điểm danh (tên sự kiện, giờ, đúng giờ/trễ, mã xác nhận).
- Dòng nhãn **“Do thiết bị khác điểm danh”** nghĩa là có người dùng máy khác điểm danh bằng MSSV của bạn → **nghi bị điểm danh hộ**, hãy gửi khiếu nại loại “Tôi bị điểm danh hộ”.
- Mục “Khiếu nại của bạn” cho biết trạng thái và phản hồi của ban tổ chức.

### A5. Gửi khiếu nại

Hiện ở cuối trang điểm danh khi sự kiện còn trong hạn khiếu nại (**mặc định 7 ngày sau khi sự kiện kết thúc**, Đoàn trường chỉnh được).

1. Bấm **Gửi khiếu nại**.
2. Chọn **Loại**: *Sai thông tin* / *Tôi có tham gia nhưng không điểm danh được* / *Tôi bị điểm danh hộ* / *Trùng MSSV*.
3. Nếu máy này chưa có lượt điểm danh: khai thêm MSSV, họ tên, khoa.
4. Điền **Email liên hệ** (bắt buộc) và **Nội dung** (10–1000 ký tự).
5. Bấm **Gửi khiếu nại**. Trạng thái hiện ngay bên dưới: *Chờ xử lý / Đã chấp nhận / Bị từ chối*, kèm phản hồi.

### A6. Cảnh báo đỏ trên trang điểm danh

| Cảnh báo | Nghĩa là | Nên làm |
|---|---|---|
| “Phát hiện thiết bị đang điểm danh hộ. Vui lòng liên hệ BTC chương trình.” | Điện thoại này từng dùng cho nhiều MSSV khác nhau | Liên hệ ban tổ chức; chỉ điểm danh cho chính mình |
| Cảnh báo do Đoàn trường soạn (ví dụ về đoàn phí – hội phí chưa đóng) | MSSV nằm trong danh sách chưa đóng phí | Hoàn thành nghĩa vụ phí; **vẫn điểm danh được**, hệ thống không tự trừ điểm |

### A7. Lỗi thường gặp khi điểm danh

| Thông báo | Nguyên nhân | Cách xử lý |
|---|---|---|
| “Sự kiện này yêu cầu vị trí…” | Chưa cho phép định vị | Bật GPS, cho phép trình duyệt truy cập vị trí, thử lại |
| “Vị trí chưa đủ chính xác…” | Sai số GPS > 150 m (thường ở trong nhà) | Ra nơi thoáng, đợi GPS ổn định rồi thử lại |
| “Bạn đang ngoài khu vực điểm danh…” | Ngoài bán kính sự kiện | Vào đúng địa điểm |
| Mã 4 số sai / thiếu | Gõ sai mã | Nhập lại; còn bao nhiêu lần thử được hiển thị |
| “Tạm dừng nhập mã…” | Quá nhiều lần nhập sai mã ở sự kiện | Chờ vài phút hoặc báo ban tổ chức |
| “Đang tải…” mãi | Mất mạng | Bật lại 4G/Wi-Fi, tải lại trang |

> **Mẹo:** Trình duyệt nhúng của Zalo/Facebook có thể không cho lấy vị trí. Nếu gặp lỗi, mở link bằng Chrome/Safari. Đừng dùng tab ẩn danh hoặc xóa cookie giữa chừng — hệ thống sẽ coi là “thiết bị mới” và có thể gắn cờ.

---

## Phần B. Dành cho cán bộ quản trị

### B1. Đăng nhập, mật khẩu, xác thực 2 bước, thông báo

#### B1.1. Đăng nhập lần đầu

1. Mở địa chỉ hệ thống, vào **Đăng nhập** (`/dang-nhap`).
2. Nhập **Email** và **Mật khẩu** do Đoàn trường cấp (nút **Hiện/Ẩn** để xem mật khẩu). **Không có tự đăng ký.**
3. Hệ thống **bắt buộc đổi mật khẩu** ở lần đầu (và mỗi khi bị đặt lại): nhập mật khẩu hiện tại, mật khẩu mới, nhập lại → **Đổi mật khẩu**.

**Quy tắc mật khẩu:** ít nhất **12 ký tự**; không quá phổ biến; không trùng hoặc chứa phần tên trong email.

**Giải thích bảo mật:** mọi lỗi đăng nhập đều trả **cùng một thông báo** (để kẻ xấu không biết email nào tồn tại). Sai nhiều lần sẽ bị chặn tạm: một IP sai 5 lần với một tài khoản bị chặn 15 phút; một tài khoản sai quá nhiều lần bị khóa 15 phút. Quên mật khẩu: liên hệ Đoàn trường để được **đặt lại**.

#### B1.2. Xác thực 2 bước (2FA)

Thêm một lớp bảo vệ: ngoài mật khẩu còn cần mã 6 số từ ứng dụng trên điện thoại (Google Authenticator, Microsoft Authenticator, Authy…).

**Bật 2FA** (menu **Xác thực 2 bước**):

1. Cài ứng dụng xác thực trên điện thoại.
2. Bấm **Bật xác thực 2 bước** → hiện mã QR.
3. Trong ứng dụng chọn thêm tài khoản → quét QR. (Không quét được: bấm “Nhập khóa thủ công”, kiểu *theo thời gian – 6 số – 30 giây*.)
4. Nhập mã 6 số đang hiển thị → **Xác nhận và bật**.
5. Hệ thống hiện **10 mã khôi phục, chỉ hiện một lần**. Bấm **Sao chép** hoặc **Tải về (.txt)**, lưu ở nơi an toàn (trình quản lý mật khẩu, bản in), tick “Tôi đã lưu…” → **Hoàn tất**.

**Đăng nhập khi đã bật 2FA:** sau mật khẩu, nhập **mã 6 số**. Mất điện thoại: bấm **“Mất điện thoại? Dùng mã khôi phục”** và nhập một mã (**mỗi mã chỉ dùng một lần**).

**Quản lý 2FA đang bật:** xem số mã khôi phục còn lại (còn ≤ 3 thì nên **Tạo lại mã khôi phục**, mã cũ mất hiệu lực); **Tắt 2FA** (cần mật khẩu + mã). Nếu vai trò của bạn *bắt buộc* 2FA (cấu hình `REQUIRE_2FA` của máy chủ) thì không tắt được và chưa bật thì chỉ vào được trang thiết lập.

**Mất cả điện thoại lẫn mã khôi phục:** nhờ quản trị Đoàn trường khác bấm **Đặt lại 2FA** ở mục Tài khoản quản trị (xem [C1](#c1-tài-khoản-quản-trị)).

> Điện thoại lệch giờ quá ±30 giây sẽ bị từ chối mã: bật “giờ tự động”.

#### B1.3. Thông báo

Chuông 🔔 phía trên hiện số thông báo chưa đọc. Trang **Thông báo** có hai tab (*Tất cả / Chưa đọc*) và nút **Đánh dấu đã đọc tất cả**. Thông báo phát sinh từ quy trình hồ sơ hoạt động (nộp, duyệt, trả lại, đánh giá, khen thưởng…).

---

### B2. Tổng quan

Menu **Tổng quan** — bức tranh chung, tự làm mới: **10 giây/lần** khi đang có sự kiện mở điểm danh, 60 giây/lần khi không (tab bị ẩn thì tạm dừng).

**Cách dùng**

1. Chọn **Từ ngày / Đến ngày** (mặc định 30 ngày gần nhất). Đoàn trường có thêm bộ lọc **Khoa**.
2. Đọc hai khung nhắc việc ở đầu trang (nếu có):
   - *Sự kiện đã kết thúc, còn lượt chưa duyệt* → bấm tên để vào màn duyệt.
   - *Khiếu nại sắp hết hạn xử lý* → bấm tên để vào màn khiếu nại; mục quá hạn tô đỏ.
3. Sáu thẻ số liệu, mỗi thẻ so với kỳ liền trước cùng độ dài:

| Thẻ | Ý nghĩa |
|---|---|
| Lượt điểm danh | Số lượt chưa bị hủy trong kỳ |
| Tỷ lệ đúng giờ | % lượt không trễ; hiện chênh lệch “điểm %” so với kỳ trước |
| Sinh viên tham gia | Số MSSV khác nhau |
| Điểm rèn luyện đã cộng | Tổng điểm của các sự kiện đã chốt |
| Lượt chờ duyệt | Số *hiện tại*, không theo khoảng ngày |
| Khiếu nại đang mở | Số *hiện tại*, không theo khoảng ngày |

4. Biểu đồ **Lượt điểm danh theo ngày** (đúng giờ / trễ) và **Theo khoa**.
5. Bảng có hai tab: **Đang điểm danh** (số vào, đúng giờ/trễ, số ra theo thời gian thực) và **Sự kiện gần đây**.

Giờ hiển thị luôn là **giờ Việt Nam**.

---

### B3. Sự kiện và mã QR

#### B3.1. Vòng đời một sự kiện

| Trạng thái | Nhãn | Ý nghĩa |
|---|---|---|
| `DRAFT` | Nháp | Mới tạo, chưa có QR, sinh viên chưa điểm danh được |
| `PUBLISHED` | Đã công bố | Có QR; điểm danh **tự mở/đóng theo khung giờ** |
| `CHECKIN_OPEN` | Đang điểm danh | Bạn bấm **Mở điểm danh** bằng tay |
| `CHECKIN_CLOSED` | Đã đóng điểm danh | Bạn bấm **Đóng điểm danh** bằng tay |
| `REVIEWING` | Chờ duyệt | Đã bắt đầu duyệt các lượt |
| `FINALIZED` | Hoàn tất | Đã **chốt**: cộng ĐRL, khóa dữ liệu |
| `CANCELLED` | Đã hủy | Không nhận điểm danh, không cộng điểm, QR hết hiệu lực |
| (lưu trữ) | Lưu trữ | Ẩn khỏi danh sách đang hoạt động, khôi phục được |

**Điểm cần hiểu:** “Đã công bố” nghĩa là *tự động theo giờ*; hệ thống tính điểm danh đang mở hay đóng dựa vào khung giờ. Khi bạn mở/đóng bằng tay, trang chi tiết ghi “Điều khiển tay” và có nút **Quay lại điều khiển theo giờ**.

#### B3.2. Danh sách sự kiện

Menu **Sự kiện**:

- Ba tab: **Đang hoạt động / Đã hủy / Lưu trữ**.
- Bộ lọc: *Tìm theo tên* (đợi 300 ms mới lọc), *Đơn vị tổ chức* (Đoàn trường), *Trạng thái*, *Từ ngày – Đến ngày*, nút **Xóa bộ lọc**. Bộ lọc nằm trên địa chỉ URL nên F5 hoặc gửi link vẫn giữ nguyên.
- Cột **Điểm RL** (điểm nếu có), nhãn **Chỉ xem** khi sự kiện do Đoàn trường chia sẻ cho khoa bạn xem.
- Nút **Xóa** từng dòng (chỉ khi chưa chốt; xem [B3.9](#b39-hủy-lưu-trữ-xóa-hẳn)).

#### B3.3. Tạo sự kiện

Bấm **+ Thêm sự kiện** (`/su-kien/moi`). Sự kiện mới luôn ở trạng thái **Nháp**.

| Trường | Giải thích |
|---|---|
| Đơn vị tổ chức *(chỉ Đoàn trường)* | Để trống = sự kiện **cấp trường**; hoặc chọn một khoa. Quản lý khoa mặc định dùng đơn vị của mình |
| Tên sự kiện * | 3–200 ký tự |
| Mô tả, Địa điểm | Hiển thị cho sinh viên khi quét QR (địa điểm) |
| **Vị trí** (vĩ độ, kinh độ, bán kính) | Bỏ trống = không kiểm tra vị trí. Có thì sinh viên phải ở trong bán kính (chọn trên bản đồ) |
| Bắt đầu *, Kết thúc * | Giờ theo máy bạn, lưu dạng UTC |
| *Khung giờ điểm danh và ân hạn* (mở rộng) | Mở/đóng điểm danh lúc nào; **ân hạn “Đúng giờ”** (0–120 phút). Để trống: mở trước giờ bắt đầu theo cấu hình (mặc định 30 phút), đóng lúc kết thúc. **Đổi giờ bắt đầu không tự dời khung điểm danh** |
| Có cộng ĐRL / Điểm (1–10) | Số điểm mỗi sinh viên được cộng khi chốt |
| Mã SAM, Tên danh mục SAM *(tùy chọn)* | Chỉ để biết sự kiện thuộc ID nào trong hệ thống SAM; được xuất kèm file Excel điểm danh để nhập vào SAM |
| **Hình thức điểm danh** | Xem bảng dưới |

**Năm hình thức điểm danh**

| Hình thức | Sinh viên phải làm | Dùng khi |
|---|---|---|
| **Chỉ điểm danh vào** (`NORMAL`) | Quét QR vào | Buổi nhỏ, ít điểm; hệ thống chỉ **gắn cờ** lượt bất thường |
| **Vào + mã 4 số** (`CODE`) | Quét QR vào **và nhập mã 4 số** do BTC đọc tại chỗ | Muốn chắc người điểm danh đang có mặt, nhưng không cần điểm danh ra |
| **Vào + ra** | Quét QR vào, cuối buổi quét QR ra | Cần biết ai ở lại đến cuối |
| **Chặt** (`TIGHT`) | Vào + ra, **mã 4 số khi ra** | Sự kiện đáng kể |
| **Mạnh** (`STRONG`) | Vào + ra, **GPS bắt buộc** + **mã 4 số cả lúc vào và ra** | Sự kiện điểm cao; **bắt buộc nhập vị trí và bán kính** khi tạo |

Gợi ý của hệ thống: sự kiện từ **5 điểm trở lên** nên dùng Chặt trở lên. Chặt và Mạnh **luôn có điểm danh ra**; hệ thống tự sinh mã 4 số.

Bấm **Tạo sự kiện**. Với hình thức có mã 4 số, màn chi tiết hiện **mã 4 số ngay một lần duy nhất** — hãy ghi lại (xem [B3.6](#b36-mã-4-số)).

#### B3.4. Công bố, mở và đóng điểm danh

Ở trang chi tiết sự kiện, các nút chỉ hiện khi bạn có quyền và đúng trạng thái:

1. **Công bố** (khi Nháp): kiểm tra lại thông tin rồi công bố → tạo mã QR.
2. Điểm danh tự mở/đóng theo khung giờ. Muốn can thiệp:
   - **Mở điểm danh**: mở ngay (điều khiển tay).
   - **Đóng điểm danh**: đóng ngay.
   - **Thao tác khác ▾ → Quay lại điều khiển theo giờ**.
3. Khi đang mở, trang hiện **bộ đếm trực tiếp** (cập nhật 10 giây): *Đã điểm danh vào, Đã điểm danh ra, Đúng giờ, Trễ*.
4. Khi đã đóng: xuất hiện khung **Duyệt điểm danh** → sang [B4](#b4-duyệt-điểm-danh-và-chốt-điểm-rèn-luyện).

Tab **Tổng quan** của sự kiện còn có bảng *Thông tin* và (nếu có toạ độ) *Vùng điểm danh* hiển thị trên bản đồ. **Toạ độ chỉ hiện ở trang quản trị**, không lộ ra trang sinh viên.

#### B3.5. Mã QR: tải, in, tạo mã mới

Tab **Mã QR** của sự kiện:

- Thẻ **Mã QR điểm danh vào** (và **ra** nếu sự kiện có điểm danh ra), kèm đường link.
- **Tải PDF để in (A4)** / **Tải ảnh PNG**.
- **Tạo mã mới**: sinh QR khác, **mã cũ hết hiệu lực ngay** — mọi tờ đã in/dán không dùng được. Chỉ dùng khi QR bị lộ/chụp phát tán; phải nhập lý do và được ghi nhật ký.
- **Mở trình chiếu**: chiếu QR toàn màn hình.

**Giải thích:** QR chứa địa chỉ `PUBLIC_BASE_URL/diem-danh/<mã>`. Tên miền triển khai cần chốt **trước khi in** vì QR in giấy không sửa được. Chỉ người *quản lý* sự kiện mới lấy được QR (người “Chỉ xem” thì không).

#### B3.6. Mã 4 số

- Hệ thống chỉ lưu **giá trị băm** nên **không xem lại được** mã cũ. Mã hiện **một lần** lúc tạo sự kiện.
- Quên mã: tab **Mã QR → Đổi mã 4 số** (nhập lý do) → mã mới hiện một lần.
- Cách dùng tại chỗ: đọc to hoặc chiếu mã (nút **Mã 4 số** trong trình chiếu) khi cần sinh viên nhập.
- Chống dò mã (vì chỉ có 10.000 khả năng): mỗi lượt 5 lần thử; mỗi IP bị giới hạn; mỗi sự kiện có trần chung (500 lần sai/10 phút).

#### B3.7. Trình chiếu toàn màn hình

Nút **Trình chiếu QR** (khi đang mở điểm danh) hoặc **Mở trình chiếu** (tab Mã QR). Trang `/trinh-chieu/<id>` cần đăng nhập vì chứa QR.

- Chữ lớn để đọc trên máy chiếu, có hướng dẫn 3 bước cho sinh viên (quét → nhập MSSV, họ tên, khoa → xác nhận), **số người đã điểm danh** và đếm ngược.
- Thanh điều khiển **tự ẩn sau 5 giây**; di chuột để hiện lại. Nút chuyển **QR vào / QR ra / Mã 4 số**. **← Thoát** hoặc phím **Esc** để quay về.
#### B3.8. Sửa và nhân bản

**Sửa** (nút **Sửa**): chỉ gửi các trường bạn *thực sự đổi*.

- Sự kiện **chưa bắt đầu điểm danh**: sửa tự do.
- Sự kiện **đã mở điểm danh**: đổi giờ, vị trí, điểm, ân hạn, mức kiểm soát hoặc điểm danh ra **bắt buộc ghi “Lý do thay đổi”** (ghi vào nhật ký).
- Sự kiện đã **chốt** không sửa được.

**Nhân bản** (Thao tác khác → Nhân bản): chép thông tin sang một sự kiện **Nháp** mới. Mặc định lùi **+7 ngày**, bạn chỉnh Bắt đầu/Kết thúc (và tên nếu muốn). **Không chép** mã QR, mã 4 số, quyền xem của khoa và lượt điểm danh. Tiện cho họp/sinh hoạt định kỳ.

#### B3.9. Hủy, lưu trữ, xóa hẳn

| Thao tác | Điều kiện | Hệ quả | Hoàn tác |
|---|---|---|---|
| **Lưu trữ** | Không phải Nháp | Ẩn khỏi danh sách, không nhận điểm danh | **Khôi phục** từ Lưu trữ |
| **Hủy sự kiện** | Đã công bố, chưa chốt | Không nhận điểm danh, **không cộng ĐRL**, QR hết hiệu lực. Phải gõ lại tên sự kiện để xác nhận | Không |
| **Xóa hẳn** | Chưa chốt **và chưa có lượt điểm danh nào** | Xóa vĩnh viễn | Không |

Mọi thao tác đều **bắt buộc nhập lý do** và được ghi nhật ký. **Vì sao “xóa” bị hạn chế?** Dữ liệu điểm danh/ĐRL là dữ liệu có giá trị pháp lý nên không xóa cứng; đã có người điểm danh thì chỉ được *Hủy* hoặc *Lưu trữ*.

#### B3.10. Chia sẻ sự kiện cho khoa *(chỉ Đoàn trường, sự kiện cấp trường)*

Tab **Chia sẻ cho khoa**: chọn *Không chia sẻ* (mặc định) / *Mọi khoa* / *Chỉ các khoa được chọn* → nhập lý do → **Lưu**. Khoa được chia sẻ chỉ **xem**: không sửa, không đổi trạng thái, không lấy QR/mã 4 số, không duyệt, và chỉ thấy lượt điểm danh của sinh viên khoa mình.

#### B3.11. Nhật ký sự kiện *(chỉ Đoàn trường)*

Tab **Nhật ký** liệt kê mọi thao tác trên sự kiện (tạo, sửa, công bố, mở/đóng, đổi QR, đổi mã, chốt, mở khóa…) kèm thời điểm và lý do.

---

### B4. Duyệt điểm danh và chốt điểm rèn luyện

Vào bằng nút **Duyệt điểm danh** ở trang sự kiện (hoặc từ khung nhắc việc ở Tổng quan). **Phải đóng điểm danh trước khi duyệt.**

#### B4.1. Quy trình chuẩn

1. **Đọc thanh số liệu**: Tổng lượt (không tính đã hủy), Chờ duyệt (kèm số lượt “sạch”), Đã duyệt, Bị gắn cờ (kèm số *chưa ra* nếu có điểm danh ra).
2. **Duyệt nhanh lượt sạch**: bấm **Duyệt N lượt sạch**. “Sạch” = chưa duyệt và **không có cờ nào**. Đây là cách tiết kiệm thời gian nhất.
3. **Xử lý lượt có cờ**: lọc *Có cờ*, bấm tên sinh viên để mở **ngăn chi tiết** (xem [B4.4](#b44-ngăn-chi-tiết-một-lượt-điểm-danh)), rồi chọn **Duyệt** hoặc **Từ chối** (từ chối bắt buộc nhập lý do).
4. **Hàng loạt**: tick nhiều dòng (hoặc ô “Chọn tất cả”) → thanh công cụ hiện **Duyệt / Từ chối / Hủy lượt**.
5. Khi **không còn lượt chờ duyệt**, bấm **Chốt sự kiện** (nút bị khóa nếu còn lượt chưa duyệt).
6. Hộp thoại xác nhận chốt → **Chốt sự kiện**.

**Giải thích “Chốt”:** khóa dữ liệu và **ghi nhận ĐRL cho các lượt đã duyệt** (với sự kiện bắt buộc điểm danh ra thì chỉ lượt đã có điểm danh ra). **Mỗi sinh viên chỉ được cộng một lần cho mỗi sự kiện.**

#### B4.2. Bộ lọc

Các tab **Tất cả / Chờ duyệt / Đã duyệt / Từ chối / Đã hủy**, ô lọc cờ (*Mọi lượt / Có cờ / Không cờ*), ô tìm theo MSSV hoặc họ tên. Danh sách phân trang 50 dòng.

#### B4.3. Các cờ cảnh báo

Cờ là **gợi ý để người duyệt xem xét**, hệ thống không tự từ chối ai. Cờ chạy nền ngay sau khi sinh viên điểm danh; **chỉ thêm, không tự xóa**.

| Cờ | Ý nghĩa | Gợi ý khi duyệt |
|---|---|---|
| Trùng MSSV | Cùng MSSV điểm danh từ thiết bị khác trong cùng sự kiện — gắn cho **cả hai** lượt | Xem thiết bị, giờ, vị trí; giữ lượt đúng người |
| Thiết bị dùng cho nhiều MSSV · *Chủ máy / Nghi điểm danh hộ / Chưa xác định* | Thiết bị từng gắn MSSV khác trong khoảng thời gian cấu hình (mặc định theo “Cấu hình”) | Người được đánh giá “Nghi điểm danh hộ” cần xác minh |
| MSSV dùng nhiều thiết bị | MSSV từng dùng thiết bị khác trước đó | Thường do đổi máy; so sánh với các lượt khác |
| Tên khác lần trước / Khoa khác lần trước | Khác lần gần nhất của MSSV (cho phép lệch ≤ 2 ký tự khi so tên, bỏ dấu) | Có thể gõ nhầm; có thể mạo danh |
| Thiết bị mới | Thiết bị chưa từng thấy | Cờ nhẹ, tham khảo |
| Nhiều MSSV cùng máy | ≥ 3 MSSV khác nhau, cùng IP + dấu vân tay thiết bị, trong 60 giây | Dấu hiệu điểm danh hàng loạt |
| Dùng chung điện thoại · *vai trò* | Hai MSSV cùng máy, cách nhau ≤ 2 phút, hai vị trí GPS cách nhau ≤ 10 m, ít nhất một bên là thiết bị mới | Khả năng cao một máy điểm danh hộ |
| Ngoài vùng GPS / GPS kém chính xác / Không có GPS | Liên quan vị trí (sự kiện có vị trí thì phần lớn bị **chặn ngay**, cờ này gặp ở lượt thêm tay hoặc dữ liệu cũ) | Tham khảo |
| Chưa điểm danh ra | Sự kiện yêu cầu ra mà sinh viên chưa ra | Thường **không** được cộng điểm; có thể xử lý qua sửa/khiếu nại |
| Chưa đóng đoàn phí – hội phí | MSSV trong danh sách “Chưa đóng phí” | Chỉ để lưu vết; hệ thống không tự trừ hay khóa điểm |
| Thêm thủ công | Do cán bộ thêm bằng tay | Có lý do trong nhật ký |

#### B4.4. Ngăn chi tiết một lượt điểm danh

Bấm họ tên để mở ngăn bên phải: khoa, email, giờ vào/ra và đúng giờ/trễ, **nguồn** (tự điểm danh hay thêm tay, mã máy), **thiết bị** (trình duyệt/hệ điều hành; hiện “đã quá hạn lưu trữ” nếu đã bị ẩn danh), **khoảng cách** tới sự kiện, **mã xác nhận**, trạng thái, điểm, danh sách cờ (kèm “Dùng chung máy với …”), **lịch sử sửa**, và **sự kiện khác của MSSV này**. Xem để phân biệt lỗi nhập với gian lận.

#### B4.5. Thêm, sửa, hủy, khôi phục lượt

Các nút này hiện khi sự kiện chưa chốt/hủy (kể cả trước khi đóng điểm danh):

- **+ Thêm thủ công**: nhập MSSV *, họ tên *, khoa *, email, **giờ vào** (bỏ trống = giờ bắt đầu sự kiện), giờ ra (nếu có điểm danh ra), **lý do ***. Lượt có cờ “Thêm thủ công”. Dùng cho sinh viên điện thoại hỏng, không có mạng…
- **Sửa**: đổi thông tin hoặc giờ, **bắt buộc lý do**; lịch sử sửa được lưu.
- **Hủy** (lượt bị đánh dấu “Đã hủy” và mờ đi) / **Khôi phục**: bắt buộc lý do. Lượt hủy không tính điểm và không tính vào tổng. Không có xóa cứng.

#### B4.6. Xuất Excel danh sách điểm danh

Nút **Xuất Excel** xuất **đúng theo bộ lọc đang chọn** (tab, cờ, từ khóa), không phân trang. File kèm mã SAM, tên danh mục SAM và điểm sự kiện để nhập vào SAM.

#### B4.7. Mở khóa sự kiện đã chốt *(chỉ Đoàn trường)*

Nút **Mở khóa** (màu đỏ) khi sự kiện ở trạng thái Hoàn tất: nhập lý do → sự kiện về **Chờ duyệt** để chỉnh sửa lại. Cách khác là xử lý qua khiếu nại còn hạn.

---

### B5. Khiếu nại

Menu **Khiếu nại**. Sinh viên gửi trong **7 ngày** sau khi sự kiện kết thúc; khiếu nại gần hết hạn xử lý được xếp lên đầu.

**Cách xử lý**

1. Chọn tab *Chờ xử lý* (mặc định) / *Đã chấp nhận* / *Đã từ chối* / *Tất cả*.
2. Đọc cột **Sinh viên** (kèm email liên hệ để liên lạc), **Loại / nội dung**, **Hạn** (còn mấy ngày hay quá hạn).
3. Bấm **Xử lý**, chọn một trong ba:
   - **Từ chối khiếu nại**.
   - **Chấp nhận và duyệt lượt điểm danh đã có** (hiện khi sinh viên đã có lượt; lượt đang bị hủy sẽ được khôi phục).
   - **Chấp nhận, chỉ ghi nhận** (bạn đã sửa ở nơi khác).
4. Sinh viên **chưa có lượt**: bấm liên kết **“tạo lượt điểm danh từ khiếu nại này”**, điền form, hệ thống tạo lượt và đánh dấu chấp nhận.
5. Nhập **Ghi chú xử lý** (bắt buộc, 3–500 ký tự). **Sinh viên sẽ thấy ghi chú này** nên viết lịch sự, rõ lý do.

Dữ liệu đã **chốt** vẫn sửa được thông qua khiếu nại còn hạn — đó là đường duy nhất ngoài “Mở khóa”.

---

### B6. Hồ sơ sinh viên

Menu **Hồ sơ sinh viên**. Hồ sơ **tự hình thành khi sinh viên điểm danh** (không nhập tay).

1. Gõ **MSSV hoặc họ tên** vào ô tìm kiếm.
2. Bấm MSSV để mở cửa sổ: khoa, **Tổng ĐRL** (chỉ tính sự kiện đã chốt), số sự kiện và **lịch sử** (sự kiện, giờ vào, trạng thái duyệt, điểm). Bạn chỉ thấy phần thuộc phạm vi mình quản lý.
3. **Sửa thông tin**: đổi họ tên hoặc khoa, **bắt buộc lý do**.
4. **Gộp MSSV…** *(chỉ Đoàn trường)*: dùng khi một sinh viên bị tạo hai hồ sơ (gõ sai MSSV). Nhập **MSSV giữ lại (đúng)** và lý do. Toàn bộ lượt của MSSV sai được chuyển sang MSSV đúng.

---

### B7. Báo cáo điểm rèn luyện

Menu **Báo cáo ĐRL**: chỉ tính **lượt đã duyệt của sự kiện đã chốt**.

1. Chọn **Theo khoa** (số sinh viên được cộng, số sự kiện, tổng ĐRL) hoặc **Theo sinh viên** (MSSV, họ tên, khoa, số sự kiện, tổng ĐRL).
2. Lọc **Từ ngày – Đến ngày** (theo ngày bắt đầu sự kiện).
3. **Xuất Excel** (`tong-hop-drl.xlsx`) theo đúng bộ lọc.

---

### B8. Hồ sơ hoạt động

Quản lý vòng đời một hoạt động Đoàn – Hội: **kế hoạch → duyệt → triển khai → báo cáo kết quả → đánh giá → khen thưởng → chốt**.

> **Trước tiên:** Đoàn trường phải tạo **năm học** (xem [C3](#c3-năm-học-và-lĩnh-vực)). Chưa có năm học thì không tạo được hoạt động.

#### B8.1. Các trạng thái và ai làm gì

| Trạng thái | Người nộp (khoa/đơn vị) | Đoàn trường |
|---|---|---|
| **Nháp** | Sửa; **Nộp duyệt kế hoạch**; Xóa | Sửa |
| **Chờ duyệt kế hoạch** | Chỉ xem | **Duyệt kế hoạch** hoặc **Trả lại bổ sung**; sửa |
| **Đang triển khai** | Sửa; **Nộp báo cáo kết quả** | Sửa |
| **Chờ đánh giá** | Chỉ xem | **Đánh giá**, **Trả lại bổ sung**, cấp **Mã SAM**; sửa |
| **Đã đánh giá** | Chỉ xem | **Xét khen thưởng**, cấp Mã SAM |
| **Đã chốt** | Chỉ xem | **Mở lại hồ sơ** |

Sơ đồ tiến trình hiện ở đầu trang chi tiết. Khi Đoàn trường **trả lại**, hồ sơ về *Nháp* kèm khung **“Đoàn trường yêu cầu bổ sung”** và nhãn *Cần bổ sung* ở danh sách.

#### B8.2. Danh sách hồ sơ

Menu **Hồ sơ hoạt động**: lọc theo **Năm học** (năm đã khóa ghi “(đã khóa)”), **Tìm theo mã hoặc tên** (ví dụ `2026-001`), **Đơn vị**, **Trạng thái**, **Lĩnh vực**, **Thiếu truyền thông**. Cột *Truyền thông* hiện “Chưa có” khi chưa có sản phẩm. Đoàn trường tick nhiều hồ sơ → **Duyệt kế hoạch đã chọn** (duyệt hàng loạt; báo số thành công và các hồ sơ lỗi).

Mã hoạt động có dạng **`<năm>-<STT 3 chữ số>`** (ví dụ `2026-001`), **cấp tự động khi lưu**.

#### B8.3. Tạo hoạt động

Bấm **+ Thêm hoạt động**, điền theo từng khối:

**Thông tin chung**

- **Năm học ***, **Lĩnh vực**, **Tên hoạt động ***, **Đơn vị tổ chức** (Đoàn trường chọn thay mặt; mặc định đơn vị của bạn), **Cấp tổ chức** (Cấp trường / khoa / lớp; để trống = tự theo đơn vị).
- **Hình thức tổ chức *** (chọn một hoặc nhiều), gồm:
  - *Trực tiếp*: có sinh viên **hỗ trợ**; có sinh viên **tham gia**.
  - *Online*: có sinh viên hỗ trợ; có sinh viên tham gia.
  - *Phối hợp* (khoa, doanh nghiệp, địa phương gắn kết với khoa…): chỉ có sinh viên tham gia.
- **Bắt đầu *, Kết thúc *** (phải nằm trong năm học), Địa điểm, Đối tượng, Người phụ trách, SĐT.

*Vì sao chọn hình thức quan trọng?* Nó quyết định các **mã SAM** phải cấp khi đánh giá (xem [B8.6](#b86-đánh-giá-khen-thưởng-và-mã-sam)).

**Quy mô và kinh phí:** Số người dự kiến; Số người tham gia (nhập tay — *khi gắn buổi điểm danh, số thực tế tự lấy từ điểm danh*); Kinh phí dự kiến/thực tế (đồng).

**Kế hoạch và sản phẩm**

- **Link kế hoạch** *(bắt buộc khi nộp duyệt)*: chỉ nhận đường dẫn **https**, ví dụ Google Drive/Docs đã chia sẻ cho Đoàn trường.
- **Link sản phẩm**, chia ba nhóm: *Sản phẩm truyền thông*, *Bài đăng / tin bài*, *Báo cáo kết quả*. Mỗi nhóm tối đa **5 link**; mỗi link chọn *loại* (Facebook, Video, Hình ảnh, Infographic, Tin bài, Khác) và có thể ghi *ngày đăng*.
- Ghi chú.

**Đơn vị phối hợp:** đơn vị phối hợp **xem được** hồ sơ nhưng không sửa.

Bấm **Tạo hoạt động**. Khi sửa, mỗi lần lưu sẽ ghi **một phiên bản** để xem lịch sử thay đổi.

*An toàn liên kết:* hệ thống không tự mở link; chỉ nhận https, không chứa khoảng trắng hay tên đăng nhập. Link thuộc tên miền lạ vẫn nhận nhưng gắn nhãn **“Cần kiểm tra”** để Đoàn trường xem lại.

#### B8.4. Quy trình nộp và duyệt (từng bước)

1. **Người phụ trách** hoàn thiện hồ sơ (bắt buộc có *Link kế hoạch*) → **Nộp duyệt kế hoạch**.
2. **Đoàn trường** xem hồ sơ, rồi chọn **Duyệt kế hoạch** (→ *Đang triển khai*) hoặc **Trả lại bổ sung** (nhập nội dung cần bổ sung).
3. Sau khi tổ chức xong, người phụ trách bổ sung *Link báo cáo kết quả* (nhóm “Báo cáo kết quả”, **ít nhất 1 link**) và sản phẩm truyền thông → **Nộp báo cáo kết quả** (→ *Chờ đánh giá*).
4. **Đoàn trường** đánh giá ([B8.6](#b86-đánh-giá-khen-thưởng-và-mã-sam)).

Tab **Lịch sử** ghi mọi thao tác quy trình và các lần sửa; tab **Trao đổi** là khung bình luận giữa các bên. Người nộp và Đoàn trường đều nhận **thông báo** ở mỗi bước.

#### B8.5. Gắn buổi điểm danh vào hoạt động

Ở khối **Buổi điểm danh liên kết**, bấm **+ Gắn buổi điểm danh**, chọn sự kiện → **Gắn**. Từ đó số người tham gia *thực tế* lấy tự động từ điểm danh (nhãn “Lấy tự động từ điểm danh”). Nút **Gỡ** để bỏ liên kết.

#### B8.6. Đánh giá, khen thưởng và mã SAM

**Đối chiếu tiêu chí** (khối gợi ý ở màn chi tiết):

| Tiêu chí | Cách xét |
|---|---|
| Có kế hoạch được duyệt | Tự động |
| Có ít nhất 1 sản phẩm truyền thông | Tự động |
| Có báo cáo kết quả | Tự động |
| Đạt từ **70%** số người dự kiến | Tự động (cần có số dự kiến và số thực tế) |
| Tổ chức đúng thời gian đã duyệt | Người đánh giá tự xác nhận |
| Nội dung đúng kế hoạch | Người đánh giá tự xác nhận |

Hệ thống **gợi ý** “Hoàn thành” khi mọi mục tự động đều đạt (mục thiếu dữ liệu không làm hỏng gợi ý). **Đây chỉ là gợi ý; quyết định thuộc người đánh giá.**

**Đánh giá**

1. (Đoàn trường) bấm **Đánh giá** → chọn **Hoàn thành** hoặc **Chưa hoàn thành**.
2. “Chưa hoàn thành” **bắt buộc nhận xét**.
3. Khi chọn **Hoàn thành**, màn hình yêu cầu nhập **mã SAM** theo hình thức tổ chức:

| Điều kiện (theo hình thức tổ chức) | Mã/điểm phải nhập |
|---|---|
| Luôn luôn | **Mã hoạt động SAM** (ví dụ `403`, `252-01-301A-002`) |
| Có sinh viên **tham gia** | **Mã tham gia** + **Điểm tham gia** |
| Có sinh viên **hỗ trợ** | **Mã hỗ trợ tổ chức SAM** + **Điểm hỗ trợ** |

Điểm là **ĐRL mỗi sinh viên nhận**. Mã nhập tay, không kiểm tra cú pháp. Có thể nhập trước (nút **Mã SAM**, hữu ích khi đánh giá hàng loạt) khi hồ sơ từ “Chờ đánh giá” trở đi; chỉ **bắt buộc đủ** khi đánh giá “Hoàn thành”.

**Khen thưởng**

1. Với hồ sơ *Đã đánh giá*, bấm **Xét khen thưởng (sẽ chốt hồ sơ)**.
2. Chọn **Đề xuất khen thưởng** hoặc **Không khen thưởng** (không khen thưởng cần ghi lý do).
3. **Chỉ hoạt động “Hoàn thành” mới được khen thưởng.** Sau bước này hồ sơ **Đã chốt**.

**Mở lại hồ sơ** (Đoàn trường, hồ sơ *Đã chốt*): nhập lý do để chỉnh lại. Hồ sơ thuộc **năm học đã khóa sổ** thì không còn thêm/sửa/nộp được.

#### B8.7. Lịch hoạt động

Menu **Lịch hoạt động**: lịch tháng hiển thị cả **hồ sơ hoạt động** và **buổi điểm danh** trong phạm vi bạn quản lý.

- Nút **← →** đổi tháng, **Hôm nay**; tháng lưu trên URL (`?thang=2026-11`).
- Lọc **Hiển thị** (*Hoạt động và điểm danh / Chỉ hồ sơ / Chỉ buổi điểm danh*), **Đơn vị** (Đoàn trường), chuyển **Lưới / Danh sách**.
- Mỗi ô tối đa vài mục, phần còn lại gom “+N mục khác” (bấm để sang dạng danh sách). Tháng quá nhiều mục chỉ hiện **500 mục đầu mỗi loại**: hãy lọc theo đơn vị.
- Hồ sơ tô màu theo trạng thái; đơn vị phối hợp được ghi chú.

#### B8.8. Thống kê hoạt động

Menu **Thống kê hoạt động**: chọn **Năm học**, xem 6 thẻ (số hoạt động, **tỉ lệ hoàn thành** = hoàn thành/đã đánh giá, lượt tham gia, số được khen thưởng, có truyền thông, bài đăng), kinh phí dự kiến/thực tế, các biểu đồ **theo đơn vị / trạng thái / lĩnh vực / tháng** và bảng tổng hợp theo đơn vị. Nút **Xuất Excel** xuất toàn bộ.

---

### B9. Đoàn – Hội phí

Các màn của nhóm “Đoàn – Hội phí” đều có bộ chọn **năm học** (hồ sơ khóa sổ thì không sửa được). Đoàn trường thấy toàn trường; khoa chỉ thấy phần của đơn vị mình.

#### B9.1. Tổng kết kinh phí

Màn **ĐOÀN – HỘI PHÍ**: **Tổng dự trù**, **Tổng tiền đã sử dụng** (tổng các đề nghị chi *đã duyệt*, kể cả chi ngoài kế hoạch), **Tổng tiền còn lại** (tô đỏ và đổi nhãn “Vượt tổng dự trù” khi âm), biểu đồ tròn tỉ lệ đã chi, thanh theo đơn vị, ô **Chi ngoài kế hoạch**, và nhắc “Có N đề nghị chi đang chờ duyệt”.

#### B9.2. Dự trù kinh phí *(Đoàn trường nhập, khoa chỉ xem)*

1. Chọn năm học → **+ Thêm dự trù**.
2. Chọn **Đơn vị** (cấp trường hoặc khoa), nhập **Nội dung**, **Số tiền (đồng)** → **Lưu**.
3. Bảng hiển thị *Số tiền dự trù, Đã chi, Còn lại*, tổng ở cuối.
4. **Sửa** hoặc **Hủy** (bắt buộc lý do) từng dòng.

#### B9.3. Đề nghị chi

Màn **Đề nghị chi**: khoa **lập**, Đoàn trường **duyệt**.

**Lập đề nghị** (+ Lập đề nghị chi): chọn **Đơn vị**, **Liên kết dự trù** (danh sách ghi rõ “còn bao nhiêu”; hoặc *Không có dự trù — chi ngoài kế hoạch*), **Nội dung chi**, **Tổng tiền chi**, **Người đề nghị**. Nếu không có dự trù hoặc vượt số còn lại, hệ thống hiện **cảnh báo** “Khi duyệt, lệnh chi này sẽ được ghi vào Chi ngoài kế hoạch”.

**Duyệt** *(Đoàn trường)*:

1. Bấm **Duyệt** ở đề nghị *Chờ duyệt*.
2. Kiểm tra cảnh báo (nếu có) và **người ký** được chọn sẵn từ danh mục (thêm/bớt/đổi riêng cho phiếu này được).
3. Bấm **Duyệt**. Trạng thái thành *Đã duyệt*.

Sau duyệt: **Người ký** (đổi người ký của phiếu, có người nghỉ/vắng) và **Xuất Word** (in phiếu; đổi người xong bấm *Xuất Word* lại). **Hủy**: đề nghị chờ duyệt (người lập hoặc Đoàn trường) hoặc đã duyệt (**chỉ Đoàn trường**); hủy phiếu đã duyệt sẽ **trả tiền về phần còn lại**.

**Vì sao vượt dự trù vẫn duyệt được?** Thực tế có khoản chi phát sinh; hệ thống cho duyệt nhưng **ghi rõ để minh bạch**, và ghi **toàn bộ số tiền của lệnh** vào Chi ngoài kế hoạch.

#### B9.4. Chi ngoài kế hoạch

Danh sách các lệnh chi **đã duyệt** nhưng không có dự trù (*Không có dự trù*) hoặc *Vượt số tiền dự trù*: tổng số tiền, số lệnh, lý do, ngày duyệt, nút **Xuất Word**.

#### B9.5. Người ký phiếu *(chỉ Đoàn trường)*

Danh mục người ký in trên phiếu. **+ Thêm người ký** (Chức danh tối đa 3 dòng, ví dụ `TM. BTV ĐOÀN TRƯỜNG` xuống dòng `BÍ THƯ`; Họ tên). **Sửa**, **Ngừng dùng** (không còn được chọn sẵn cho phiếu sau). **Phiếu đã duyệt giữ nguyên người ký lúc duyệt**, nên chỉ cần cập nhật danh mục khi có người nghỉ việc.

---

## Phần C. Chỉ dành cho Đoàn trường

Quản lý khoa vào các màn này sẽ thấy: “Chỉ quản trị Đoàn trường mới dùng được mục này.”

### C1. Tài khoản quản trị

Menu **Tài khoản quản trị**: tìm theo email/họ tên, lọc *Đang hoạt động / Đã khóa*. Cột trạng thái có nhãn **Chờ đổi mật khẩu** và **2FA**.

| Thao tác | Cách làm và ghi chú |
|---|---|
| **Thêm tài khoản** | **+ Thêm tài khoản** → Họ tên, Email, **Vai trò** (Đoàn trường / Quản lý khoa), **Đơn vị**, **Mật khẩu ban đầu** (≥ 12 ký tự). Người dùng bắt buộc đổi ở lần đăng nhập đầu → gửi mật khẩu tạm **qua kênh riêng** |
| **Sửa** | Đổi họ tên/vai trò/đơn vị |
| **Khóa / Mở khóa** | Bắt buộc lý do. Khóa sẽ **đăng xuất ngay mọi phiên** của tài khoản đó |
| **Đặt lại mật khẩu** | Nhập mật khẩu tạm (≥ 12 ký tự); mọi phiên bị đăng xuất; người dùng phải đổi ở lần đăng nhập tới |
| **Đặt lại 2FA** | Dùng khi người này mất điện thoại. Xóa mã 2FA và mã khôi phục, đăng xuất mọi phiên; họ đăng nhập bằng mật khẩu rồi thiết lập lại. **Xác minh đúng người trước khi đặt lại** |
| **Xóa** | Chỉ xóa được tài khoản **chưa có dữ liệu liên quan**; còn lại hãy chọn **Khóa** |

### C2. Đơn vị

Menu **Đơn vị**: cây Đoàn trường và các khoa (đã nạp sẵn **9 khoa**). **+ Thêm khoa** (Tên, **Mã** 2–20 ký tự chữ hoa/số/gạch dưới), **Sửa**, **Ngừng hoạt động / Kích hoạt lại** (đơn vị ngừng hoạt động không hiện trong form điểm danh), **Xóa** (chỉ khi chưa có tài khoản, sự kiện hay sinh viên thuộc khoa). Quản lý khoa nhìn thấy đơn vị mình **và cấp dưới**.

### C3. Năm học và lĩnh vực

Menu **Năm học và lĩnh vực** (hai tab):

- **Năm học**: **+ Thêm năm học** (Tên ví dụ `2026–2027`, Ngày bắt đầu/kết thúc, Hạn nộp kế hoạch, Hạn nộp báo cáo). **Khóa sổ** = chặn mọi thao tác thêm/sửa/nộp hồ sơ và kinh phí của năm đó; **Mở khóa** khi cần. Hãy tạo năm học *trước* khi cán bộ tạo hoạt động.
- **Lĩnh vực**: thêm danh mục lĩnh vực hoạt động; **Đổi tên**; **Tắt/Bật** (lĩnh vực đã tắt không chọn được cho hoạt động mới, hoạt động cũ giữ nguyên).

### C4. Cấu hình hệ thống

Menu **Cấu hình**: sửa rồi bấm **Lưu cấu hình** (nút **Hoàn tác** để bỏ thay đổi chưa lưu; mọi thay đổi ghi nhật ký giá trị trước/sau).

| Khóa | Ý nghĩa | Lưu ý |
|---|---|---|
| Mẫu MSSV | Biểu thức chính quy kiểm tra MSSV | Phải khớp mã mẫu `24211TM1152`. **Đổi sai sẽ chặn sinh viên điểm danh** |
| Số ngày khiếu nại | Tính từ lúc sự kiện kết thúc (1–60) | Mặc định 7 |
| Mở điểm danh trước giờ bắt đầu (phút) | Giá trị gợi ý khi tạo sự kiện (0–240) | Mặc định 30 |
| Số phút ân hạn | Đến trễ trong ngần này phút vẫn “Đúng giờ” (0–120) | |
| Lưu dữ liệu vị trí (tháng) | Sau thời hạn này hệ thống tự xóa toạ độ, khoảng cách, IP, thông tin trình duyệt của từng lượt (giữ MSSV, họ tên, giờ, kết quả duyệt) | Đề xuất 6 tháng |
| Xét thiết bị dùng cho nhiều MSSV (ngày) | Cửa sổ thời gian của cờ “Thiết bị dùng cho nhiều MSSV” (1–730) | |

*(Nội dung cảnh báo đoàn phí – hội phí chỉnh ở mục [C5](#c5-chưa-đóng-đoàn-phí--hội-phí).)*

### C5. Chưa đóng đoàn phí – hội phí

Menu **Chưa đóng phí**: sinh viên trong danh sách **vẫn điểm danh được** (lưu vết) nhưng **thấy cảnh báo đỏ** và lượt của họ **bị gắn cờ** cho người duyệt. Hệ thống **không tự trừ hay khóa ĐRL**.

1. **Nội dung cảnh báo hiển thị cho sinh viên**: soạn nội dung (có bộ đếm ký tự và xem trước) → **Lưu nội dung**.
2. **Danh sách MSSV**: dán mỗi MSSV một dòng (hoặc cách nhau dấu phẩy) *hoặc* **Chọn file .csv / .txt** → **Lưu danh sách (N MSSV)**.
3. Hệ thống hỏi xác nhận vì **tải lên sẽ thay thế toàn bộ danh sách hiện tại**; sau lưu báo “gắn cờ thêm cho N lượt điểm danh đã có”. Lưu ý: cờ đã gắn trước đó **không tự gỡ** khi bạn bỏ MSSV khỏi danh sách.

### C6. Nhật ký hệ thống

Menu **Nhật ký**: ghi **mọi thao tác quản trị**, **chỉ đọc**, không thể sửa hay xóa. Lọc theo *Hành động* (ví dụ `EVENT_CANCEL`), *Đối tượng* (ví dụ `event`), *Từ ngày – Đến ngày*. Mỗi dòng có người thực hiện (hoặc “Hệ thống”), lý do và nút **Chi tiết** hiện giá trị **Trước/Sau**. Nhật ký **không bao giờ chứa mật khẩu, token hay toạ độ chi tiết**.

---

## Phần D. Dành cho người cài đặt / quản trị máy chủ

> Chi tiết đầy đủ ở [docs/trien-khai.md](trien-khai.md). Dưới đây là các bước chính, có giải thích.

### D1. Chạy ở máy phát triển

Cần Node 22 và MySQL 8.4 (hoặc MariaDB 10.11 để thử).

```bash
npm install
cp .env.example apps/api/.env     # điền DB_PASSWORD, JWT_ACCESS_SECRET, DEVICE_SECRET, TOTP_ENC_KEY
npm run build
npm run -w apps/api migration:run  # tạo bảng + nạp Đoàn trường, 9 khoa, cấu hình mặc định
npm run -w apps/api create-admin -- --email ten@tdc.edu.vn --name "Họ tên"
npm run -w apps/api start:dev      # API ở http://localhost:3000/api/healthz
npm run -w apps/web dev            # giao diện ở http://localhost:5173
```

- Ba khóa bí mật phải **khác nhau**: `openssl rand -base64 48` cho từng khóa. *Vì sao?* `JWT_ACCESS_SECRET` ký phiên đăng nhập, `DEVICE_SECRET` ký mã thiết bị của sinh viên, `TOTP_ENC_KEY` mã hóa khóa 2FA. Dùng chung một khóa thì lộ một nơi là lộ cả ba.
- `PUBLIC_BASE_URL` là gốc URL in vào mã QR (production **bắt buộc https**).
- Thử bằng điện thoại cần https (GPS): chạy tunnel tới cổng 5173 rồi đặt `PUBLIC_BASE_URL` là địa chỉ tunnel.
- Hoặc dùng Docker: `cp .env.example .env`, điền giá trị, `docker compose up --build`.

### D2. Biến môi trường quan trọng

| Biến | Ý nghĩa |
|---|---|
| `NODE_ENV` | `production` khi chạy thật |
| `DB_*`, `DB_SSL` | Kết nối CSDL; bật `DB_SSL=true` nếu CSDL ở máy khác |
| `JWT_ACCESS_SECRET`, `DEVICE_SECRET`, `TOTP_ENC_KEY` | Ba khóa khác nhau, ≥ 32 ký tự. Đổi `JWT_ACCESS_SECRET` = đăng xuất mọi người; đổi `DEVICE_SECRET` = sinh viên bị coi là thiết bị mới; đổi `TOTP_ENC_KEY` = phải reset 2FA từng người. **Đừng đổi giữa đợt điểm danh** |
| `REQUIRE_2FA` | `off` / `school_admin` / `all` |
| `COOKIE_SECURE` | `true` ở production |
| `TRUST_PROXY` | `true` khi chạy sau nginx để lấy đúng IP |
| `PUBLIC_BASE_URL` | Tên miền thật, in vào QR |

### D3. Triển khai thật

1. Chuẩn bị tên miền và chứng chỉ HTTPS (điện thoại chỉ cho lấy GPS trên https).
2. `npm ci && npm run build`, chép `apps/web/dist` lên máy chủ web; `docker compose up -d --build` (tác vụ `migrate` tự chạy trước API).
3. Tạo tài khoản Đoàn trường đầu tiên bằng `create-admin`.
4. Cấu hình nginx theo `deploy/nginx/tdc-qr.conf` (HTTPS, giữ nguyên `Host`, ghi đè `X-Forwarded-For`, giới hạn tần suất thô, tệp tĩnh).
5. Đặt lịch sao lưu bằng `deploy/backup/backup.sh`; **thử khôi phục** định kỳ bằng `restore.sh`; chép bản sao lưu ra nơi khác (chứa họ tên và MSSV, phải hạn chế quyền truy cập).
6. Theo danh sách kiểm tra trước ngày đầu: mở được https và `/api/healthz`, đổi mật khẩu Đoàn trường, tạo tài khoản các khoa, tạo năm học, **quét thử QR bằng điện thoại thật** (iPhone và Android), thử sao lưu/khôi phục.

### D4. Lệnh quản trị hữu ích

| Lệnh | Mục đích |
|---|---|
| `npm run -w apps/api create-admin -- --email … --name "…"` | Tạo tài khoản Đoàn trường |
| `npm run -w apps/api reset-2fa -- --email …` | Đặt lại 2FA khi không còn quản trị viên nào truy cập được (ghi nhật ký `CLI_TWO_FACTOR_RESET`) |
| `npm run -w apps/api migration:run` | Cập nhật cấu trúc CSDL |
| `npm run lint`, `npm test` | Kiểm tra mã (test chạy thật trên CSDL riêng `tdc_qr_test`, **không trỏ vào CSDL có dữ liệu thật**) |

> Giờ máy chủ phải đúng (NTP/chrony) vì mã 2FA tính theo thời gian.

---

## Phần E. Quy trình mẫu một buổi sự kiện từ A đến Z

**Tình huống:** Khoa A tổ chức buổi giao lưu, 5 điểm rèn luyện, ~300 sinh viên.

**Trước sự kiện**

1. *(Quản lý khoa)* **Sự kiện → + Thêm sự kiện**: nhập tên, địa điểm, đặt **vị trí + bán kính** trên bản đồ, giờ bắt đầu/kết thúc, tick “có cộng ĐRL” = 5 điểm, chọn hình thức **Chặt** hoặc **Mạnh** (vì ≥ 5 điểm). Bấm **Tạo sự kiện**.
2. **Ghi lại mã 4 số** hiện một lần ở màn chi tiết.
3. Kiểm tra lại thông tin → **Công bố**.
4. Tab **Mã QR** → **Tải PDF để in (A4)** cho QR vào và QR ra. In và dán/đặt ở cổng.
5. *(Tùy chọn)* Tạo **hồ sơ hoạt động** tương ứng và **gắn buổi điểm danh** để lấy số liệu tham gia.

**Trong sự kiện**

6. Mở **Trình chiếu QR** trên màn hình lớn. Điểm danh tự mở theo khung giờ (hoặc bấm **Mở điểm danh**).
7. Sinh viên quét QR → nhập MSSV, họ tên, khoa (và mã 4 số nếu Mạnh) → xác nhận. Theo dõi **bộ đếm trực tiếp**.
8. Cuối buổi, chiếu **QR ra** và đọc **mã 4 số**; sinh viên điểm danh ra bằng đúng điện thoại đã vào.
9. Hết giờ → điểm danh tự đóng (hoặc **Đóng điểm danh**).

**Sau sự kiện**

10. **Duyệt điểm danh** → **Duyệt N lượt sạch** → xử lý các lượt có cờ (xem ngăn chi tiết) → thêm thủ công cho ai bị lỗi kỹ thuật (có lý do).
11. Không còn lượt chờ → **Chốt sự kiện** (ĐRL được ghi nhận, dữ liệu khóa).
12. Trong 7 ngày, xử lý **Khiếu nại**; nếu cần sửa sau chốt, dùng khiếu nại hoặc nhờ Đoàn trường **Mở khóa**.
13. **Xuất Excel** danh sách (kèm mã SAM) để nhập vào SAM; cuối kỳ dùng **Báo cáo ĐRL**.
14. Hoàn thiện **hồ sơ hoạt động**: nộp báo cáo kết quả → Đoàn trường đánh giá (cấp mã SAM) → khen thưởng → chốt.
15. Nếu có chi phí: lập **Đề nghị chi** liên kết dự trù → Đoàn trường duyệt → **Xuất Word** để in và ký.

---

## Phần F. Bảng tra nhanh và câu hỏi thường gặp

### F1. Nhãn và màu trạng thái

| Nhãn | Màu (tông) | Nghĩa |
|---|---|---|
| Nháp / Đã đóng điểm danh / Đã hủy (lượt) / Lưu trữ | Xám | Không hoạt động |
| Đã công bố | Xanh dương nhạt | Sẵn sàng |
| Đang điểm danh / Hoàn tất / Đã duyệt | Xanh lá | Tốt / xong |
| Chờ duyệt / Chờ xử lý / Trễ giờ | Vàng cam | Cần xử lý |
| Đã hủy (sự kiện) / Từ chối / Bị từ chối / Đã khóa | Đỏ | Bị loại / chặn |

### F2. Ai làm được gì (tóm tắt)

| Việc | Sinh viên | Quản lý khoa | Đoàn trường |
|---|---|---|---|
| Điểm danh, gửi khiếu nại | ✔ | — | — |
| Tạo/sửa/công bố/duyệt/chốt sự kiện | — | Của khoa mình | Toàn trường |
| Xem sự kiện cấp trường được chia sẻ | — | Chỉ xem | Quản lý |
| Mở khóa sự kiện đã chốt | — | ✘ | ✔ |
| Xử lý khiếu nại | — | Trong phạm vi | Toàn trường |
| Gộp MSSV | — | ✘ | ✔ |
| Lập hoạt động, nộp kế hoạch/báo cáo | — | ✔ | ✔ |
| Duyệt kế hoạch, đánh giá, khen thưởng, SAM | — | ✘ | ✔ |
| Nhập dự trù, duyệt đề nghị chi, người ký | — | ✘ (lập đề nghị: ✔) | ✔ |
| Tài khoản, đơn vị, năm học, cấu hình, nhật ký, phí | — | ✘ | ✔ |

### F3. Câu hỏi thường gặp

**Sinh viên điểm danh nhưng báo “Ngoài khu vực” dù đang ở đúng chỗ?**
GPS trong nhà thường lệch. Nhờ sinh viên ra nơi thoáng; nếu vẫn lỗi, ban tổ chức dùng **Thêm thủ công** (có lý do). Cân nhắc tăng bán kính khi tạo sự kiện lần sau.

**QR bị chụp ảnh gửi cho người vắng mặt thì sao?**
Dùng hình thức có **mã 4 số đọc tại chỗ** (Vào + mã 4 số, Chặt, Mạnh) và vị trí GPS; nếu QR bị lộ, **Tạo mã mới** (mã cũ hết hiệu lực ngay).

**Tôi lỡ quên mã 4 số?**
Tab *Mã QR* → **Đổi mã 4 số**; mã mới hiện một lần. Sinh viên đang nhập dở sẽ phải dùng mã mới.

**Sao không thấy nút Chốt?**
Nút bị khóa nếu **còn lượt chờ duyệt**, hoặc chưa đóng điểm danh. Duyệt hết hoặc từ chối/hủy các lượt còn lại.

**Đã chốt rồi mà phát hiện sai?**
Có hai đường: xử lý qua **khiếu nại còn hạn**, hoặc Đoàn trường **Mở khóa** (cần lý do, ghi nhật ký).

**Sinh viên đã điểm danh nhưng không được cộng điểm?**
Kiểm tra: lượt đã **Duyệt**? sự kiện đã **Chốt**? sự kiện có bắt buộc **điểm danh ra** mà sinh viên chưa ra? sự kiện có bật “cộng ĐRL”? Lưu ý mỗi sinh viên chỉ được cộng một lần cho mỗi sự kiện.

**Sao tôi không đăng nhập được?**
Mọi lỗi đều trả cùng một thông báo. Kiểm tra email/mật khẩu; sai nhiều lần sẽ bị chặn 15 phút; tài khoản có thể đã bị khóa; nếu bật 2FA phải nhập mã 6 số (hoặc mã khôi phục). Liên hệ Đoàn trường để đặt lại.

**Sinh viên bị cảnh báo “điểm danh hộ” nhưng không làm gì sai?**
Thiết bị dùng chung (ví dụ mượn máy bạn quét giúp) cũng gắn cờ. Sinh viên liên hệ ban tổ chức hoặc gửi khiếu nại; người duyệt xem **ngăn chi tiết** để phân biệt “Chủ máy” và “Nghi điểm danh hộ”.

**Dữ liệu vị trí lưu bao lâu?**
Mặc định 6 tháng (có thể đổi ở Cấu hình). Sau thời hạn, hệ thống **tự xóa** toạ độ, khoảng cách, IP và thông tin trình duyệt của từng lượt; vẫn giữ MSSV, họ tên, giờ điểm danh, kết quả duyệt vì còn dùng cho ĐRL.

---

*Tài liệu này mô tả đúng các tính năng có trong mã nguồn tại thời điểm viết. Một số điểm được nêu ở nhật ký giai đoạn là **chưa kiểm chứng trên thiết bị thật** (giao diện trên iOS Safari/Android Chrome thật, Docker và MySQL 8.4 thật, đo tải thật); hãy chạy thử theo “Danh sách kiểm tra” ở mục D3 trước khi dùng chính thức.*
