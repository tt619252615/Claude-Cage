#!/bin/bash
set -euo pipefail

candidate=${1:?pass the path to the patched Herdr 0.9.5 binary}
launcher_source=${2:?pass the path to herdr-guest-launch}
stock="$HOME/.local/lib/cage-herdr/herdr"
client_dir="$HOME/.local/lib/cage-herdr/workbench"
launcher="$HOME/.local/bin/herdr"

[[ $("$stock" --version) == 'herdr 0.9.5' ]]
[[ $("$candidate" --version) == 'herdr 0.9.5' ]]
status=$("$candidate" status server)
if grep -Fxq 'status: running' <<< "$status"; then
    grep -Fxq 'endpoint_compatible: yes' <<< "$status"
    grep -Fxq 'private_protocol_compatible: yes' <<< "$status"
fi
bash -n "$launcher_source"
install -d "$client_dir" "$(dirname "$launcher")"
next_client=$(mktemp "$client_dir/.herdr.XXXXXXXX")
next_launcher=$(mktemp "$(dirname "$launcher")/.herdr.XXXXXXXX")
trap 'rm -f "$next_client" "$next_launcher"' EXIT
install -m 755 "$candidate" "$next_client"
install -m 755 "$launcher_source" "$next_launcher"
if [[ -e "$launcher" && ! -e "$launcher.before-workbench" ]]; then
    cp -pL "$launcher" "$launcher.before-workbench"
fi
mv -f "$next_client" "$client_dir/herdr"
mv -f "$next_launcher" "$launcher"
