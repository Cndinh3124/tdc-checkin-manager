#!/usr/bin/env bash
# Cai dat backend TDC QR Events. Chay bang user `doanhoi` (KHONG can root):
#   sudo -u doanhoi bash /home/doanhoi/tdc-qr-events/ops/install.sh
# Lam: kiem tra Node + .env, cai thu vien, tao bang (migration), (tuy chon) tao tai khoan admin dau tien.
# Tao admin: dat ADMIN_EMAIL va ADMIN_NAME (mat khau: dat ADMIN_PASSWORD hoac nhap tay khi duoc hoi), vi du:
#   ADMIN_EMAIL=a@tdc.edu.vn ADMIN_NAME="Nguyen Van A" sudo -E -u doanhoi bash ops/install.sh
# Chay lai nhieu lan an toan (npm ci va migration deu lap lai duoc).
set -euo pipefail

BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$BASE"

echo "== 1/4 Kiem tra moi truong"
command -v node >/dev/null || { echo "LOI: khong thay node trong PATH"; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] || { echo "LOI: can Node >= 22, dang la $(node -v)"; exit 1; }
echo "Node $(node -v)"
[ -f apps/api/.env ] || { echo "LOI: thieu apps/api/.env"; exit 1; }
[ "$(stat -c '%a' apps/api/.env)" = "600" ] || chmod 600 apps/api/.env
[ -f apps/api/dist/main.js ] || { echo "LOI: thieu apps/api/dist/main.js"; exit 1; }
# cong 3000 phai trong (neu app cua ta dang chay thi bo qua)
if ss -ltn 2>/dev/null | grep -q '127.0.0.1:3000\|0.0.0.0:3000\|\[::\]:3000'; then
  echo "CANH BAO: cong 3000 dang duoc dung (co the la service cua ta da chay, hoac dich vu khac)."
fi

echo "== 2/4 Cai thu vien (npm ci --omit=dev)"
npm ci --omit=dev

echo "== 3/4 Tao bang trong database (migration)"
cd apps/api
npm run migration:run

echo "== 4/4 Tai khoan admin dau tien"
if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_NAME:-}" ]; then
  node --env-file=.env dist/cli/create-admin.js --email "$ADMIN_EMAIL" --name "$ADMIN_NAME"
else
  echo "Bo qua (chua dat ADMIN_EMAIL va ADMIN_NAME). Tao sau bang:"
  echo "  cd $BASE/apps/api && node --env-file=.env dist/cli/create-admin.js --email <email> --name \"<Ho ten>\""
fi

echo
echo "XONG. Buoc tiep theo: khoi dong service (systemd/PM2), cau hinh Apache, roi chay ops/publish-web.sh"
