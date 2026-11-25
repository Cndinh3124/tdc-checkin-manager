#!/usr/bin/env bash
# Dua giao dien web len web root. Chay bang user `doanhoi` SAU KHI service backend va Apache da xong:
#   sudo -u doanhoi bash /home/doanhoi/tdc-qr-events/ops/publish-web.sh
# Ghi de trang placeholder hien tai trong /var/www/cdsdoanhoi/html. Se tu dung neu backend chua tra loi.
set -euo pipefail

BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEBROOT="/var/www/cdsdoanhoi/html"

echo "== Kiem tra backend"
CODE="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/healthz || true)"
if [ "$CODE" != "200" ]; then
  echo "DUNG: http://127.0.0.1:3000/api/healthz tra '$CODE' (can 200). Khoi dong service va kiem tra DB truoc."
  exit 1
fi
echo "Backend OK"

[ -f "$BASE/apps/web/dist/index.html" ] || { echo "LOI: thieu $BASE/apps/web/dist/index.html"; exit 1; }

echo "== Chep giao dien vao $WEBROOT"
cp -R "$BASE/apps/web/dist/." "$WEBROOT/"
# Apache chay bang www-data (khac chu so huu): cho phep doc, neu khong se bi 403
chmod -R a+rX "$WEBROOT"

echo "== Kiem tra qua Apache"
for u in /api/healthz / /diem-danh/abc; do
  printf '%s -> ' "$u"; curl -s -o /dev/null -w '%{http_code}\n' "https://cdsdoanhoi.tdc.edu.vn$u" || true
done
echo "Ky vong ca ba la 200. Neu /diem-danh/abc la 404: SPA fallback trong Apache chua dung (xem ops/apache-snippet.conf)."
