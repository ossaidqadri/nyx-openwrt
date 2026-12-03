#!/bin/sh
# Packs build/ and router/*.json into nyx-ui and nyx-ui-write .apk files (not `nyx`: OpenWrt's official repo has an unrelated nyx). Needs apk-tools v3 (Alpine edge:
# `apk add apk-tools`), run by release.yml in a container. Usage: scripts/mkapk.sh <version> <outdir>
set -eu
cd "$(dirname "$0")/.."
v=$1 out=$2
tmp=$(mktemp -d)
mkdir -p "$out" "$tmp/nyx/www" "$tmp/nyx/usr/share/rpcd/acl.d" "$tmp/write/usr/share/rpcd/acl.d"
cp -r build "$tmp/nyx/www/nyx"
cp router/nyx.json "$tmp/nyx/usr/share/rpcd/acl.d/"
cp router/nyx-write.json "$tmp/write/usr/share/rpcd/acl.d/"
# apk takes file owners from <root>/etc/passwd; map whoever runs this to root so installs own files as root.
mkdir -p "$tmp/fakeroot/etc"
echo "root:x:$(id -u):$(id -g):::" > "$tmp/fakeroot/etc/passwd"
echo "root:x:$(id -g):" > "$tmp/fakeroot/etc/group"
printf '#!/bin/sh\n/etc/init.d/rpcd reload\nexit 0\n' > "$tmp/reload.sh"
chmod +x "$tmp/reload.sh"
mk() { # name root description depends
	apk --root "$tmp/fakeroot" mkpkg --info "name:$1" --info "version:$v-r1" --info "arch:noarch" --info "license:MIT" \
		--info "description:$3" --info "url:https://github.com/ossaidqadri/nyx-openwrt" \
		${4:+--info "depends:$4"} --files "$tmp/$2" \
		--script "post-install:$tmp/reload.sh" --script "post-deinstall:$tmp/reload.sh" \
		--output "$out/$1-$v-r1.apk"
}
mk nyx-ui nyx "Nyx, a modern admin UI for OpenWrt" "luci-base rpcd-mod-rpcsys rpcd-mod-iwinfo rpcd-mod-file"
mk nyx-ui-write write "Nyx write access: uci edits, service control, reboot" "nyx-ui"
