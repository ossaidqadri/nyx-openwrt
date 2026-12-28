#!/bin/sh
# Packs build/ and router/*.json into nyx-ui and nyx-ui-write .apk files (not `nyx`: OpenWrt's official repo has an unrelated nyx). Needs apk-tools v3 (Alpine edge:
# `apk add apk-tools`), run by scripts/publish.sh in a container. Usage: scripts/mkapk.sh <version> <outdir>
set -eu
cd "$(dirname "$0")/.."
v=$1 out=$2
tmp=$(mktemp -d)
mkdir -p "$out" "$tmp/nyx/www" "$tmp/nyx/usr/share/rpcd/acl.d" "$tmp/nyx/usr/libexec/rpcd" "$tmp/write/usr/share/rpcd/acl.d" "$tmp/write/usr/libexec"
cp -r build "$tmp/nyx/www/nyx"
cp router/nyx.json "$tmp/nyx/usr/share/rpcd/acl.d/"
install -m 755 router/nyx-internet "$tmp/nyx/usr/libexec/rpcd/nyx"
cp router/nyx-write.json "$tmp/write/usr/share/rpcd/acl.d/"
install -m 755 router/nyx-fw-apply "$tmp/write/usr/libexec/nyx-fw-apply"
# apk takes file owners from <root>/etc/passwd; map whoever runs this to root so installs own files as root.
mkdir -p "$tmp/fakeroot/etc"
echo "root:x:$(id -u):$(id -g):::" > "$tmp/fakeroot/etc/passwd"
echo "root:x:$(id -g):" > "$tmp/fakeroot/etc/group"
printf '#!/bin/sh\n/etc/init.d/rpcd reload\nexit 0\n' > "$tmp/reload.sh"
# the custom firewall file and the change history must survive sysupgrade; rpcd cannot create /etc/nyx itself
printf '#!/bin/sh\n/etc/init.d/rpcd reload\nmkdir -p /etc/nyx\nfor f in /etc/nftables.d/30-nyx-custom.nft /etc/nyx/history.json; do grep -qx $f /etc/sysupgrade.conf || echo $f >> /etc/sysupgrade.conf; done\nexit 0\n' > "$tmp/write-install.sh"
chmod +x "$tmp/reload.sh" "$tmp/write-install.sh"
mk() { # name root description depends
	apk --root "$tmp/fakeroot" mkpkg --info "name:$1" --info "version:$v-r1" --info "arch:noarch" --info "license:MIT" \
		--info "description:$3" --info "url:https://github.com/ossaidqadri/nyx-openwrt" \
		${4:+--info "depends:$4"} --files "$tmp/$2" \
		--script "post-install:$tmp/${5:-reload.sh}" --script "post-upgrade:$tmp/${5:-reload.sh}" --script "post-deinstall:$tmp/reload.sh" \
		--output "$out/$1-$v-r1.apk"
}
mk nyx-ui nyx "Nyx, a modern admin UI for OpenWrt" "luci-base rpcd-mod-rpcsys rpcd-mod-iwinfo rpcd-mod-file"
mk nyx-ui-write write "Nyx write access: uci edits, service control, reboot, custom firewall rules, restore" "nyx-ui" write-install.sh
