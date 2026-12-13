#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
bin=$HOME/.local/bin
units=$HOME/.config/systemd/user
mkdir -p "$bin" "$units"
install -d -m 700 "$HOME/.config/cage-phone"
if [[ -n ${1:-} ]]; then
  install -m 755 "$1" "$bin/cage-phone-vpn.next"
else
  CGO_ENABLED=0 go build -trimpath -buildvcs=false -o "$bin/cage-phone-vpn.next" .
fi
mv "$bin/cage-phone-vpn.next" "$bin/cage-phone-vpn"
"$bin/cage-phone-vpn" init
install -m 644 cage-phone-vpn.service "$units/cage-phone-vpn.service"
systemctl --user daemon-reload
systemctl --user enable cage-phone-vpn.service
systemctl --user restart cage-phone-vpn.service
