#!/bin/sh
# Usage: scripts/release.sh [minor|major]   (default minor; patch is never used)
# Bumps package.json and the OpenWrt Makefile, commits, and tags. Push the tag to release:
#   git push origin main vX.Y.0
set -eu
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }
cur=$(sed -n 's/^\t"version": "\(.*\)",$/\1/p' package.json)
new=$(echo "$cur" | awk -F. -v l="${1:-minor}" '{ if (l=="major") print $1+1".0.0"; else print $1"."$2+1".0" }')
sed -i.bak "s/^\t\"version\": \"$cur\",/\t\"version\": \"$new\",/" package.json
sed -i.bak "s/^PKG_VERSION:=$cur\$/PKG_VERSION:=$new/" openwrt/nyx/Makefile
rm -f package.json.bak openwrt/nyx/Makefile.bak
grep -q "\"version\": \"$new\"" package.json && grep -q "^PKG_VERSION:=$new\$" openwrt/nyx/Makefile \
  || { git checkout package.json openwrt/nyx/Makefile; echo "bump failed" >&2; exit 1; }
git commit -qam "chore: release v$new"
git tag "v$new"
echo "v$new tagged. Release with: git push origin main v$new"
