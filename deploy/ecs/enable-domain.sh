#!/usr/bin/env bash
set -euo pipefail

domain=psychotes.me
config_dir=/opt/moye/deploy/letsencrypt
active=$config_dir/psychotes-site.conf
cert_dir=$config_dir/psychotes-certbot/live/$domain
source_dir=$(dirname "$(realpath "$0")")

umask 077
exec 9>"$config_dir/psychotes-certbot/install.lock"
flock 9
openssl verify -purpose sslserver -verify_hostname "$domain" \
  -untrusted "$cert_dir/chain.pem" "$cert_dir/cert.pem"

previous=$(mktemp "$config_dir/psychotes-previous.XXXXXXXX")
next=$(mktemp "$config_dir/psychotes-next.XXXXXXXX")
trap 'rm -f "$previous" "$next"' EXIT

cp -p "$active" "$previous"
install -m 0644 "$source_dir/nginx-live.conf" "$next"
mv -f "$next" "$active"

update_proxy() {
  docker exec moye-nginx-1 nginx -t && docker exec moye-nginx-1 nginx -s reload
}
if ! update_proxy; then
  mv -f "$previous" "$active"
  update_proxy
  exit 1
fi
openssl x509 -in "$cert_dir/cert.pem" -noout -subject -issuer -enddate
