#!/bin/sh
# Signs the packages in <dir> and builds a signed index (packages.adb) next to them. Needs apk-tools v3.
# Usage: scripts/sign-feed.sh <dir> <private-key> <public-key>   (run inside Alpine edge, see scripts/publish.sh)
set -eu
dir=$1 key=$2 pub=$3
keys=$(mktemp -d)
cp "$pub" "$keys/nyx.pub"
for f in "$dir"/*.apk; do apk adbsign --allow-untrusted --sign-key "$key" "$f"; done
apk --keys-dir "$keys" mkndx --sign-key "$key" --description "Nyx" -o "$dir/packages.adb" "$dir"/*.apk
apk --keys-dir "$keys" verify "$dir"/*.apk
cp "$pub" "$dir/nyx.rsa.pub"
