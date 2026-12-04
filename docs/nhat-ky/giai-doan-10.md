# Nhật ký giai đoạn 10: Đoàn - Hội phí (dự trù kinh phí, đề nghị chi, chi ngoài kế hoạch, tổng kết)

Ngày: 02/12/2026. Làm trên nhánh `feat/student-warnings`, **chưa commit**.

Nguồn yêu cầu: mô tả sơ bộ của chủ dự án (4 mục). Bốn điểm chưa rõ đã hỏi và được trả lời:

| Câu hỏi | Quyết định |
|---|---|
| Mẫu Word | Ban đầu chưa có mẫu nên dựng mẫu tạm; **sau đó chủ dự án gửi mẫu "Phiếu đề nghị chi" thật và file Word đã làm theo mẫu này** (xem mục 2). |
| "Các cơ sở" là gì | Dùng bảng `units` hiện có: cấp trường (Đoàn trường) + 9 khoa. Không thêm danh mục mới. |
| Chi ngoài kế hoạch ghi số tiền nào | **Toàn bộ số tiền của lệnh chi** (không chỉ phần vượt). |
| Ai tham gia | **Khoa cũng tham gia** (xem dự trù đơn vị mình, lập đề nghị chi); Đoàn trường duyệt. |

## Đã làm

### 1. Dự trù kinh phí năm học (mục 1)

- Bảng `budget_plans`: năm học, đơn vị, nội dung (3-500 ký tự), số tiền. **Số tiền là đồng VND nguyên** (`bigint`, 1 đến 100 tỷ); số lẻ, âm, 0, chuỗi đều bị từ chối.
- `GET /admin/budget/plans?academicYearId=&unitId=` (mọi vai trò, theo phạm vi đơn vị), kèm số đã chi, đang chờ duyệt, còn lại của từng dòng.
- `POST /plans`, `PATCH /plans/:id`, `POST /plans/:id/void` (hủy, bắt buộc lý do): **chỉ Đoàn trường**. Khoa chỉ xem.
- Không xóa cứng: hủy dòng dự trù là đặt `voided_at`. **Dòng đang có đề nghị chi chờ duyệt / đã duyệt thì không hủy được** (409 `PLAN_IN_USE`); phải hủy các đề nghị đó trước.
- Năm học đã khóa sổ thì không thêm / sửa / hủy (409 `YEAR_LOCKED`), dùng lại cơ chế khóa sổ năm học có sẵn.

### 2. Đề nghị chi và duyệt (mục 2)

- Bảng `expense_requests`: nội dung chi, **tổng tiền chi**, **người đề nghị**, đơn vị, dòng dự trù liên kết (tùy chọn), trạng thái `PENDING` / `APPROVED` / `CANCELLED`. Mã hiển thị `ĐNC-0001` (cột `no` DB tự tăng).
- `POST /expenses` (mọi vai trò; khoa chỉ lập cho đơn vị trong phạm vi, mặc định đơn vị của mình), `PATCH /expenses/:id` (chỉ khi đang chờ duyệt), `POST /expenses/:id/approve` (**chỉ Đoàn trường**, nút **Duyệt**), `POST /expenses/:id/cancel` (bắt buộc lý do; đề nghị đã duyệt chỉ Đoàn trường hủy được).
- Dòng dự trù liên kết phải còn hiệu lực, **cùng năm học và cùng đơn vị** với đề nghị (400 `PLAN_MISMATCH`).
- Mọi thao tác lập / sửa / duyệt / hủy ghi `audit_logs` (`EXPENSE_CREATE`, `EXPENSE_UPDATE`, `EXPENSE_APPROVE`, `EXPENSE_CANCEL`, `BUDGET_PLAN_*`), có trước / sau và lý do.
- **Xuất file Word để in** (nút **Xuất Word**): `GET /expenses/:id/export.docx`, chỉ khi đã duyệt (409 `NOT_APPROVED`). Thư viện `docx`. **Làm theo mẫu "PHIẾU ĐỀ NGHỊ CHI" của trường**: UBND TP.HCM / Trường Cao đẳng Công nghệ Thủ Đức, quốc hiệu, "Thành phố Hồ Chí Minh, ngày … tháng … năm" (điền **ngày duyệt**, giờ Việt Nam), "Kính gởi: Ban Thường vụ Đoàn trường…", Tôi tên là (người đề nghị), Thuộc đơn vị, Đề nghị chi số tiền `x.xxx.xxxĐ` + viết bằng chữ (`moneyToWords`) + "chẵn./.", Lí do chi (nội dung chi), Đính kèm hồ sơ (để chấm chấm, không có dữ liệu), dòng email minh chứng `vanphongdoanhoi@tdc.edu.vn`, "Nội dung email: Đề nghị chi [nội dung chi]", ba cột ký: TM. BTV Đoàn trường - Bí thư / Phụ trách tài chính / Người đề nghị. **Người ký không còn cố định trong code** (xem mục 2b). Chỉ email minh chứng còn là hằng số `EMAIL_MINH_CHUNG` đầu `expense-docx.service.ts`. Mã `ĐNC-xxxx` không in lên phiếu vì mẫu không có chỗ.

### 2b. Người ký trên phiếu (yêu cầu bổ sung)

Lý do: mỗi phiếu có thể khác người ký, và người ký nghỉ việc không được bắt làm lại cả hệ thống.

- **Danh mục người ký** (bảng `expense_signers`: chức danh, họ tên, thứ tự, `active`): chỉ Đoàn trường xem / thêm / sửa / **ngừng dùng** (không xóa cứng). `GET/POST /admin/budget/signers`, `PATCH /signers/:id`, `POST /signers/:id/deactivate`. Chức danh được phép 2-3 dòng (vd "TM. BTV ĐOÀN TRƯỜNG" + "BÍ THƯ"). Migration `1794500000001` nạp sẵn hai người theo mẫu (Tô Thanh My, Lê Thị Kim Thanh); đổi trên web, không cần sửa code.
- **Người ký của từng phiếu** là **bản chụp** lưu ở `expense_requests.signers` (JSON): chốt lúc duyệt, mặc định = danh mục hiện tại, Đoàn trường thêm / bớt / gõ tay người khác ngay trong hộp thoại Duyệt (1-5 người). Vì là bản chụp nên **đổi danh mục sau này không làm đổi phiếu đã duyệt**.
- **Đổi người ký sau khi duyệt** (để in lại): nút "Người ký" ở dòng phiếu đã duyệt, `PUT /admin/budget/expenses/:id/signers`, chỉ Đoàn trường, phiếu đã hủy hoặc năm học khóa sổ thì không đổi được. Ghi `audit_logs` (`EXPENSE_SIGNERS_SET`, `EXPENSE_SIGNER_*`).
- **File Word** vẽ mỗi người ký một cột, cột "Người đề nghị" luôn ở cuối; họ tên các cột thẳng hàng dù chức danh 1 hay 2 dòng; từ 5 cột trở lên chữ thu từ 14pt xuống 12pt. Phiếu duyệt trước khi có tính năng này (chưa có bản chụp) in theo danh mục hiện tại.
- Chưa làm: sắp xếp lại thứ tự trong danh mục (người mới thêm xếp cuối; trong từng phiếu thì thứ tự là thứ tự trong hộp thoại), chọn lại người ký ngay lúc khoa lập phiếu (chỉ Đoàn trường chọn lúc duyệt).

### 3. Cảnh báo chi ngoài kế hoạch (mục 3)

Quy tắc (`classifyExpense` trong `budget-rules.ts`), **chốt lúc duyệt** và lưu ở `expense_requests.out_of_plan`:
- Không liên kết dự trù (hoặc dòng dự trù đã bị hủy) → `NO_PLAN`.
- Có dự trù nhưng **tổng các lệnh đã duyệt của dòng đó + lệnh này > số tiền dự trù** → `OVER_AMOUNT`. Cộng dồn, nên hai lệnh 3 triệu vào dự trù 5 triệu: lệnh duyệt trước bình thường, lệnh duyệt sau bị cảnh báo.
- Số tiền **bằng** dự trù thì không cảnh báo.
- **Vẫn cho duyệt** (đây là cách hiểu của tôi: yêu cầu nói "cảnh báo" và "ghi nhận", không nói chặn). Lệnh bị cảnh báo được gắn nhãn đỏ trong danh sách, hộp thoại duyệt hiện cảnh báo rõ, rồi **toàn bộ số tiền** vào mục "Chi ngoài kế hoạch".
- Khi đang chờ duyệt, `warning` được tính tạm theo số liệu hiện tại (để form lập đề nghị và nút Duyệt cảnh báo trước); sau duyệt `warning = outOfPlan` đã chốt, không đổi nữa dù sau này dự trù bị sửa.
- **Duyệt đồng thời an toàn**: transaction khóa dòng đề nghị rồi khóa dòng dự trù (`FOR UPDATE`) **trước mọi lệnh đọc thường** rồi mới cộng dồn, nên hai lệnh duyệt cùng lúc không cùng "lọt" dưới hạn mức (có test chạy song song). *Lỗi đã sửa ở lượt này*: bản trước kiểm tra năm học khóa sổ (một lệnh đọc thường) trước khi khóa dự trù, lệnh đọc đó tạo ảnh chụp dữ liệu của giao dịch nên lệnh duyệt thứ hai cộng dồn bằng số liệu cũ; test song song chỉ qua nhờ may mắn về thời điểm. Đã đảo thứ tự và kiểm chứng: đặt lại thứ tự cũ thì test hỏng 3/3 lần, thứ tự mới qua 3/3.
- Menu **Chi ngoài kế hoạch**: `GET /expenses?outOfPlan=true` (đã duyệt + bị cảnh báo), trả kèm `totalAmount` = tổng số tiền ghi nhận.

### 4. Tổng kết và trang chủ "ĐOÀN - HỘI PHÍ" (mục 4)

- `GET /admin/budget/summary?academicYearId=&unitId=` trả: tổng dự trù, **tổng tiền đã sử dụng**, **tổng tiền còn lại**, `percentSpent`, tách đã chi trong kế hoạch / chi ngoài kế hoạch, số đề nghị chờ duyệt, và theo từng đơn vị.
- **Định nghĩa "đã sử dụng"** (cách hiểu của tôi, cần chủ dự án xác nhận): tổng mọi đề nghị chi **đã duyệt**, **kể cả chi ngoài kế hoạch**, tính toàn bộ số tiền của lệnh. Đề nghị chờ duyệt và đã hủy không tính. "Tổng tiền" ở biểu đồ = tổng các dòng dự trù còn hiệu lực. Nếu chi ngoài kế hoạch vượt tổng dự trù thì **còn lại là số âm** và biểu đồ hiện "vượt dự trù" (vòng đỏ kín).
- Web (menu nhóm **Đoàn - Hội phí**, `/doan-hoi-phi`): Tổng kết kinh phí (4 ô số + **biểu đồ tròn** đã chi / tổng tiền + thanh theo đơn vị), Dự trù kinh phí, Đề nghị chi (lập, sửa, **Duyệt**, **Xuất Word**, hủy), Chi ngoài kế hoạch. Biểu đồ tròn là SVG tự vẽ (`components/PieChart.tsx`), không thêm thư viện.
- Quản lý khoa chỉ thấy số liệu đơn vị mình (và cấp dưới); xem đơn vị khác 404.

## File chính

- API: `apps/api/src/budget/` (`budget.controller.ts`, `budget-plans.service.ts`, `expenses.service.ts`, `budget-summary.service.ts`, `expense-docx.service.ts`, `budget-rules.ts`, `budget-common.ts`, `budget.entities.ts`, `dto/budget.dto.ts`); migration `1794500000000-add-budget.ts` (đã đăng ký trong `data-source.ts`).
- Web: `apps/web/src/pages/budget/*`, `components/PieChart.tsx`, route + menu trong `main.tsx` và `Layout.tsx`.

## Kiểm thử

- `apps/api/test/budget.e2e-spec.ts`: 37 ca trên MySQL 8.4 thật. Có cả ca thành công và ca bị từ chối: khoa không nhập / sửa / hủy dự trù và không duyệt (403), khoa khác 404 ở mọi đường (xem, sửa, hủy, xuất Word, lọc theo đơn vị), số tiền xấu (0, âm, lẻ, chuỗi, quá lớn), trường lạ (`status`, `outOfPlan`) bị 400, dự trù sai năm học / sai đơn vị, duyệt hai lần 409, sửa đề nghị đã duyệt 409, hủy thiếu lý do 400, năm học khóa sổ 409, chưa đăng nhập 401, file Word đọc lại được nội dung (số tiền, bằng chữ, tên).
- **Cố ý làm hỏng kiểm tra**: bỏ kiểm tra phạm vi đơn vị trong `ExpensesService.get`, bỏ `@Roles` của `approve` và bỏ kiểm tra vai trò ở service → 3 ca thất bại như mong đợi, rồi đã khôi phục.
- `route-sweep.e2e-spec.ts` tự quét route mới (401 khi chưa đăng nhập, 403 cho khoa với route chỉ-Đoàn-trường): qua.
- **Toàn bộ test API** (`npm test`, MySQL 8.4 trong Docker): 560/562 ca qua. Hai ca hỏng là **quá 30 giây** (không phải sai logic): hook `resetDb` của `event-qr.e2e-spec` và ca worker nền của `public-flags.e2e-spec`; cả hai file chạy 250-330 giây trong lượt chạy đầy đủ (DB Docker chậm, mỗi test xóa DB và chạy lại 14 migration). Chạy riêng hai file đó: **55/55 qua**. Chưa tìm nguyên nhân gốc của độ chậm; migration mới chỉ thêm hai bảng nhỏ nên không phải thủ phạm rõ ràng, nhưng tôi chưa đo.
- Web: `src/budget.test.tsx` (4 ca: biểu đồ tròn, nút Duyệt chỉ hiện cho Đoàn trường, cảnh báo trong hộp thoại duyệt, cảnh báo ở form lập đề nghị). Web 44/44, `npm run build` và `npm run lint` qua.

## Chưa kiểm chứng / còn lại

- **Giao diện mới chưa xem trên trình duyệt thật** (mới có test thành phần và build). Cần xem thử trang tổng kết, biểu đồ tròn, các hộp thoại ở màn hình máy tính và điện thoại.
- **File Word chưa mở thử bằng Microsoft Word / LibreOffice**; mới kiểm tra là zip hợp lệ và `word/document.xml` chứa đúng nội dung. Cần in thử một bản để xem bố cục.
- Phiếu Word làm theo **ảnh chụp** mẫu (không có file gốc), nên font, khoảng cách và gạch dưới là ước lượng; nếu có file .docx gốc thì đối chiếu lại. Cột "Người đề nghị" in tên người đề nghị (mẫu để trống) và dòng "Nội dung email" điền nội dung chi thay cho `[nội dung]`: cả hai là điều chỉnh của tôi.
- Cần chạy migration `1794500000000` trên server.
- Chưa làm (không có trong yêu cầu, nêu để chủ dự án quyết): xuất Excel danh sách dự trù / chi; nhập dự trù hàng loạt từ Excel; đính kèm chứng từ; chặn cứng thay vì chỉ cảnh báo khi vượt dự trù; thông báo trong hệ thống cho Đoàn trường khi khoa lập đề nghị mới (hiện chỉ hiện ở trang tổng kết dòng "đang chờ duyệt"); sửa số tiền dự trù xuống thấp hơn số đã chi (hiện cho phép, `remaining` sẽ âm, nhãn đã chốt của các lệnh cũ không đổi).
- Khoa không tự nhập dự trù cho đơn vị mình: đây là cách hiểu của tôi về "Khoa cũng tham gia" (khoa lập đề nghị chi, Đoàn trường nhập dự trù và duyệt). Nếu khoa cần tự nhập dự trù, phải đổi quyền ở `BudgetController` và `BudgetPlansService`.
