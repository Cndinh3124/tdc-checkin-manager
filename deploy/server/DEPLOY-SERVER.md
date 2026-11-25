# Cài đặt TDC QR Events trên cdsdoanhoi.tdc.edu.vn (dành cho IT)

Gói đã **build sẵn** và đã đặt tại `/home/doanhoi/tdc-qr-events` (ngoài web root). File cấu hình `apps/api/.env` đã được điền sẵn, quyền 600, **không** chứa trong gói gốc. Không có thao tác nào cần sửa code.

Cấu trúc:
```
tdc-qr-events/
  apps/api/dist, assets, package.json   backend đã build
  apps/api/.env                         cấu hình (đã điền sẵn)
  apps/web/dist                         giao diện tĩnh
  package.json, package-lock.json
  ops/                                  các file bên dưới
```

Backend nghe `127.0.0.1:3000` (không ra ngoài). Cần HTTPS (đã có). Mọi thay đổi ở `/etc` và Apache đều **không** nằm trong gói, mời anh/chị tự áp dụng theo thứ tự dưới.

## Trước khi làm (1 phút)
```bash
which node && node -v          # cần Node >= 22
ss -ltnp | grep 3000           # cổng 3000 phải trống
dpkg -l build-essential python3 | grep ^ii   # cần cho thư viện argon2; thiếu thì: apt install build-essential python3
```

## 3 việc, theo thứ tự

**1. Cài thư viện + tạo bảng DB** (user `doanhoi`, không cần root):
```bash
sudo -u doanhoi bash /home/doanhoi/tdc-qr-events/ops/install.sh
```
Tạo luôn admin đầu tiên: thêm `ADMIN_EMAIL=<email> ADMIN_NAME="<Họ tên>"` ở đầu lệnh (và `sudo -E`). Mật khẩu admin sẽ được hỏi, nhập tay (không hiện ký tự). Nếu bỏ qua, tạo sau bằng lệnh script in ra.

**2. Chạy backend thường trực** — chọn **một** trong hai:
- systemd: sửa `ExecStart` trong `ops/tdc-qr-api.service` cho đúng đường dẫn `which node`, rồi
  ```bash
  cp ops/tdc-qr-api.service /etc/systemd/system/
  systemctl daemon-reload && systemctl enable --now tdc-qr-api
  ```
- hoặc PM2 (user `doanhoi`): `cd ops && pm2 start ecosystem.config.cjs && pm2 save`

Kiểm tra: `curl -s http://127.0.0.1:3000/api/healthz` → `{"status":"ok"}`.
Nếu lỗi: `journalctl -u tdc-qr-api -n 50` (hoặc `pm2 logs tdc-qr-api`). Lỗi thường gặp: thiếu biến trong `.env`, DB không kết nối được.

**3. Apache**: dán nội dung `ops/apache-snippet.conf` vào vhost HTTPS (giữ nguyên cấu hình sẵn có, kể cả `/quanly-db-tdc`), rồi:
```bash
a2enmod proxy proxy_http headers rewrite
cp /etc/apache2/sites-available/<vhost>.conf /root/<vhost>.conf.bak   # sao lưu
apachectl configtest && systemctl reload apache2
```

## Cuối cùng: đưa giao diện lên
```bash
sudo -u doanhoi bash /home/doanhoi/tdc-qr-events/ops/publish-web.sh
```
Script dừng nếu backend chưa trả 200. Nó ghi đè trang placeholder trong `/var/www/cdsdoanhoi/html` và kiểm tra `/api/healthz`, `/`, `/diem-danh/abc` (cả ba phải là 200).

## Kiểm tra
- https://cdsdoanhoi.tdc.edu.vn/ hiện giao diện đăng nhập.
- Đăng nhập admin, nhấn F5 vẫn còn phiên.
- phpMyAdmin (`/quanly-db-tdc`) vẫn mở bình thường.
- Header bảo mật có mặt trên trang chủ: `curl -sI https://cdsdoanhoi.tdc.edu.vn/ | grep -iE 'strict-transport|content-security|x-frame|referrer'` phải ra đủ 4 dòng. Trang `/quanly-db-tdc` **không** được có `Content-Security-Policy` (nếu có, phpMyAdmin sẽ hỏng).
- Nên giới hạn `/quanly-db-tdc` theo IP mạng trường / VPN: bỏ dấu `#` khối `<Location "/quanly-db-tdc">` cuối phần header trong `apache-snippet.conf` và thay dải IP thật.

## Cần anh/chị cho biết
1. Phía trước Apache có load balancer/proxy khác xử lý HTTPS không (trang lỗi 503 ghi `Port 80` dù truy cập https)? Nếu có, xem ghi chú `mod_remoteip` trong `apache-snippet.conf`.
2. Database `cdsdoanhoi_db` có dùng cho việc khác không? `migration` sẽ tạo thêm bảng trong đó.

## Sau khi chạy ổn
Đổi mật khẩu database và mật khẩu tài khoản `doanhoi`, rồi cập nhật `DB_PASSWORD` trong `apps/api/.env` và restart service.
