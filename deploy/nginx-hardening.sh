#!/usr/bin/env bash
# bahodirbek.uz nginx sozlamasini mustahkamlash. Serverda sudo bilan ishga tushiriladi:
#   sudo bash ~/portfolio/deploy/nginx-hardening.sh
# Faqat bahodirbek.uz sayti fayliga tegadi (boshqa saytlarga emas):
#   1) server_tokens off — javoblarda nginx versiyasi ko'rinmaydi;
#   2) Cloudflare orqali kelgan so'rovlarda haqiqiy foydalanuvchi IP manzili olinadi (CF-Connecting-IP),
#      faqat Cloudflare'ning rasmiy IP manzillaridan kelganda. Cloudflare proxy yoqilganda kerak bo'ladi:
#      aks holda kirish cheklovi (rate limit) hammani bitta Cloudflare IP'si deb hisoblaydi.
# nginx -t tekshiruvidan o'tmasa, hech narsa o'zgarmaydi (avvalgi fayl qaytariladi). Faqat reload qilinadi.
set -euo pipefail

SITE="$(readlink -f /etc/nginx/sites-enabled/bahodirbek.uz)"
SNIPPET=/etc/nginx/snippets/bahodirbek-hardening.conf
BACKUP="$SITE.bak-$(date +%Y%m%d-%H%M%S)"

[ "$(id -u)" -eq 0 ] || { echo "sudo bilan ishga tushiring"; exit 1; }
[ -f "$SITE" ] || { echo "$SITE topilmadi"; exit 1; }

v4="$(curl -fsS https://www.cloudflare.com/ips-v4)"
v6="$(curl -fsS https://www.cloudflare.com/ips-v6)"
[ -n "$v4" ] && [ -n "$v6" ] || { echo "Cloudflare IP ro'yxatini olib bo'lmadi"; exit 1; }

{
  echo "# bahodirbek.uz: deploy/nginx-hardening.sh yozgan. $(date '+%F %T')"
  echo "server_tokens off;"
  echo "# Cloudflare'dan kelgan so'rovlarda haqiqiy foydalanuvchi IP manzili"
  for ip in $v4 $v6; do echo "set_real_ip_from $ip;"; done
  echo "real_ip_header CF-Connecting-IP;"
} > "$SNIPPET"

cp -a "$SITE" "$BACKUP"
if ! grep -q 'snippets/bahodirbek-hardening.conf' "$SITE"; then
  # birinchi (HTTPS) server blokidagi server_name qatoridan keyin qo'shiladi
  sed -i '0,/server_name bahodirbek.uz www.bahodirbek.uz;/s//&\n    include snippets\/bahodirbek-hardening.conf;/' "$SITE"
fi

if nginx -t; then
  systemctl reload nginx
  echo "Tayyor: nginx qayta yuklandi (reload). Zaxira: $BACKUP"
else
  echo "nginx -t xato berdi: o'zgarish bekor qilindi"
  cp -a "$BACKUP" "$SITE"
  rm -f "$SNIPPET"
  exit 1
fi
