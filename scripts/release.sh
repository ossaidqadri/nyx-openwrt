#!/bin/sh
# Usage: scripts/release.sh [minor|major]   (default minor; patch is never used)
# Checks, bumps package.json and the OpenWrt Makefile, commits, and tags. Local only; to go public:
#   scripts/publish.sh vX.Y.0
set -eu
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }
bun install --frozen-lockfile
bunx biome check .
bun run check
cur=$(sed -n 's/^\t"version": "\(.*\)",$/\1/p' package.json)
new=$(echo "$cur" | awk -F. -v l="${1:-minor}" '{ if (l=="major") print $1+1".0.0"; else print $1"."$2+1".0" }')
sed -i.bak "s/^\t\"version\": \"$cur\",/\t\"version\": \"$new\",/" package.json
sed -i.bak "s/^PKG_VERSION:=$cur\$/PKG_VERSION:=$new/" openwrt/nyx/Makefile
rm -f package.json.bak openwrt/nyx/Makefile.bak
grep -q "\"version\": \"$new\"" package.json && grep -q "^PKG_VERSION:=$new\$" openwrt/nyx/Makefile \
  || { git checkout package.json openwrt/nyx/Makefile; echo "bump failed" >&2; exit 1; }
git commit -qam "chore: release v$new"
git tag "v$new"
echo "v$new tagged. Publish with: scripts/publish.sh v$new"
