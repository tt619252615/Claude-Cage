#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
bin=$HOME/.local/bin
units=$HOME/.config/systemd/user
mkdir -p "$bin" "$units"
if [[ -n ${1:-} ]]; then
  install -m 755 "$1" "$bin/cage-phone-server.next"
else
  CGO_ENABLED=0 go build -trimpath -buildvcs=false -o "$bin/cage-phone-server.next" .
fi
mv "$bin/cage-phone-server.next" "$bin/cage-phone-server"
install -m 755 cage-phone "$bin/cage-phone"
install -m 644 cage-phone.service "$units/cage-phone.service"
systemctl --user daemon-reload
systemctl --user enable cage-phone.service
systemctl --user restart cage-phone.service
