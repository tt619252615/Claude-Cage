#!/usr/bin/env bash
set -euo pipefail

source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
config_dir="$HOME/.config/cage-launcher"
unit_dir="$HOME/.config/systemd/user"
bin_dir="$HOME/.local/lib/cage-launcher"

if [[ ! -f "$config_dir/lan.json" ]]; then
    printf 'Create %s/lan.json with your LAN address and allowed subnets first.\n' "$config_dir" >&2
    exit 1
fi

install -d "$bin_dir" "$unit_dir" "$HOME/.local/bin"
next=$(mktemp "$bin_dir/.cage-lan.XXXXXXXX")
trap 'rm -f "$next"' EXIT
(cd "$source_dir" && CGO_ENABLED=0 go build -buildvcs=false -trimpath -o "$next" .)
mv -f "$next" "$bin_dir/cage-lan"
if [[ ! -e "$unit_dir/cage-lan.service" ]]; then
    install -m 644 "$source_dir/../examples/cage-lan.service" "$unit_dir/cage-lan.service"
fi
install -m 755 "$source_dir/../examples/cage-lan-entry" "$HOME/.local/bin/cage-lan-entry"
systemctl --user daemon-reload
printf 'Start with systemctl --user enable --now cage-lan.service.\n'
printf 'For an existing entry, run systemctl --user restart cage-lan.service when ready.\n'
