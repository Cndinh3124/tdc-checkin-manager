#!/usr/bin/env bash
# Cau hinh Apache cho TDC QR Events. CHAY BANG ROOT (nguoi co sudo):
#   sudo bash /home/doanhoi/tdc-qr-events/ops/apply-apache.sh            # tu tim vhost
#   sudo bash /home/doanhoi/tdc-qr-events/ops/apply-apache.sh <file-vhost>   # chi dinh vhost HTTPS
# Lam:
#   1. bat module proxy, proxy_http, headers, rewrite
#   2. sao luu file vhost (/root/<ten>.bak-<ngay>)
#   3. chep apache-snippet.conf -> /etc/apache2/tdc-qr-events.conf va them 1 dong Include vao vhost HTTPS
#   4. apachectl configtest; neu loi thi KHOI PHUC ban sao luu, khong reload
#   5. reload Apache va tu kiem tra
#   6. (hoi y/N) cai PM2 tu chay lai sau reboot; cap quyen ghi web root cho user doanhoi
# Chay lai nhieu lan an toan (khong chen trung).
set -euo pipefail

DOMAIN="cdsdoanhoi.tdc.edu.vn"
APP_USER="doanhoi"
WEBROOT="/var/www/cdsdoanhoi/html"
DEST="/etc/apache2/tdc-qr-events.conf"
MARK="TDC-QR-EVENTS"

[ "$(id -u)" = 0 ] || { echo "LOI: can chay bang root (sudo bash $0)"; exit 1; }
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SNIP="$DIR/apache-snippet.conf"
[ -f "$SNIP" ] || { echo "LOI: khong thay $SNIP"; exit 1; }
command -v apachectl >/dev/null || { echo "LOI: khong thay apachectl (Apache chua cai?)"; exit 1; }

echo "== 1/6 Kiem tra backend"
CODE="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/healthz || true)"
[ "$CODE" = "200" ] || { echo "DUNG: backend 127.0.0.1:3000 tra '$CODE' (can 200). Chay: sudo -u $APP_USER pm2 list"; exit 1; }
echo "Backend OK"

echo "== 2/6 Tim vhost HTTPS cua $DOMAIN"
if [ -n "${1:-}" ]; then
  VHOST="$1"
else
  mapfile -t CAND < <(grep -rIil "$DOMAIN" /etc/apache2/sites-enabled/ 2>/dev/null | sort -u)
  if [ "${#CAND[@]}" -eq 0 ]; then
    echo "LOI: khong file nao trong /etc/apache2/sites-enabled/ nhac $DOMAIN."
    echo "     Liet ke vhost: apachectl -S    Roi chay lai: sudo bash $0 <file-vhost-https>"; exit 1
  fi
  # uu tien file co SSLEngine on
  VHOST=""
  for f in "${CAND[@]}"; do
    if grep -qiE 'SSLEngine[[:space:]]+on|:443' "$f"; then VHOST="$f"; break; fi
  done
  [ -n "$VHOST" ] || VHOST="${CAND[0]}"
fi
VHOST="$(readlink -f "$VHOST")"
[ -f "$VHOST" ] || { echo "LOI: khong thay file $VHOST"; exit 1; }
echo "Vhost: $VHOST"

if grep -q "BEGIN $MARK" "$VHOST"; then
  echo "Vhost da co cau hinh $MARK -> chi cap nhat noi dung $DEST"
  ALREADY=1
else
  ALREADY=0
fi

echo
echo "Se thuc hien: bat module Apache, sua $VHOST (co sao luu), reload Apache."
read -r -p "Tiep tuc? [y/N] " ans
[ "$ans" = "y" ] || [ "$ans" = "Y" ] || { echo "Huy."; exit 0; }

echo "== 3/6 Bat module + sao luu"
a2enmod proxy proxy_http headers rewrite >/dev/null
BAK="/root/$(basename "$VHOST").bak-$(date +%Y%m%d-%H%M%S)"
cp -p "$VHOST" "$BAK"
cp -p "$SNIP" "$DEST"
chmod 644 "$DEST"
echo "Da sao luu: $BAK"

if [ "$ALREADY" = "0" ]; then
  echo "== 4/6 Them dong Include vao vhost HTTPS"
  TMP="$(mktemp)"
  # chen truoc </VirtualHost> cua khoi HTTPS (SSLEngine on hoac :443) co ServerName/ServerAlias = domain
  awk -v domain="$DOMAIN" -v mark="$MARK" -v dest="$DEST" '
    function flush(   i, low, ok, ssl) {
      low = tolower(buf); ssl = (low ~ /sslengine[ \t]+on/ || tolower(head) ~ /:443/)
      ok = (low ~ ("server(name|alias)[ \t]+[^\n]*" domain))
      if (ssl && ok && !done) {
        n = split(buf, L, "\n")
        for (i = 1; i < n; i++) print L[i]
        print "    # BEGIN " mark
        print "    Include " dest
        print "    # END " mark
        print L[n]
        done = 1
      } else { print buf }
    }
    BEGIN { inv = 0; done = 0 }
    {
      if (!inv && tolower($0) ~ /^[ \t]*<virtualhost/) { inv = 1; head = $0; buf = $0 "\n"; next }
      if (inv) {
        if (tolower($0) ~ /^[ \t]*<\/virtualhost>/) { buf = buf $0; flush(); inv = 0; buf = ""; next }
        buf = buf $0 "\n"; next
      }
      print
    }
  ' "$VHOST" > "$TMP"
  if ! grep -q "BEGIN $MARK" "$TMP"; then
    rm -f "$TMP"
    echo "LOI: khong tim thay khoi <VirtualHost> HTTPS co ServerName/ServerAlias $DOMAIN trong $VHOST."
    echo "     Hay tu chen tay dong sau vao trong khoi HTTPS roi chay lai configtest:"
    echo "       Include $DEST"
    echo "     (file $DEST da duoc tao. Ban sao luu: $BAK)"
    exit 1
  fi
  cat "$TMP" > "$VHOST"
  rm -f "$TMP"
else
  echo "== 4/6 Vhost da co Include, bo qua"
fi

echo "== 5/6 apachectl configtest"
if ! apachectl configtest; then
  echo "LOI cau hinh. Khoi phuc ban sao luu, KHONG reload."
  cp -p "$BAK" "$VHOST"
  rm -f "$DEST"
  exit 1
fi
systemctl reload apache2
echo "Da reload Apache."

echo "== Kiem tra qua Apache (noi bo)"
for u in /api/healthz; do
  printf '%s -> ' "$u"
  curl -sk --resolve "$DOMAIN:443:127.0.0.1" -o /dev/null -w '%{http_code}\n' "https://$DOMAIN$u" || true
done
echo "Ky vong 200. (Trang / va /diem-danh/abc se 200 sau khi user $APP_USER chay ops/publish-web.sh)"

echo
echo "== 6/6 Tuy chon"
read -r -p "Cai PM2 tu chay lai sau khi reboot cho user $APP_USER? [y/N] " a1
if [ "$a1" = "y" ] || [ "$a1" = "Y" ]; then
  env PATH="$PATH:/usr/bin:/usr/local/bin" pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" || echo "pm2 startup that bai (pm2 co trong PATH cua root khong?)"
fi
if sudo -u "$APP_USER" test -w "$WEBROOT"; then
  echo "User $APP_USER da co quyen ghi $WEBROOT -> bo qua buoc cap quyen."
  a2="n"
else
  read -r -p "Cho user $APP_USER quyen ghi $WEBROOT (de chay publish-web.sh khong can root)? [y/N] " a2
fi
if [ "$a2" = "y" ] || [ "$a2" = "Y" ]; then
  if command -v setfacl >/dev/null; then
    setfacl -R -m "u:$APP_USER:rwX" "$WEBROOT" && setfacl -R -d -m "u:$APP_USER:rwX" "$WEBROOT"
    echo "Da cap ACL cho $APP_USER tren $WEBROOT"
  else
    chown -R "$APP_USER": "$WEBROOT"
    echo "Da chown $WEBROOT cho $APP_USER"
  fi
fi

echo
echo "XONG. Bao user $APP_USER chay: bash /home/$APP_USER/tdc-qr-events/ops/publish-web.sh"
echo "Hoan tac neu can: cp -p $BAK $VHOST && rm -f $DEST && apachectl configtest && systemctl reload apache2"
