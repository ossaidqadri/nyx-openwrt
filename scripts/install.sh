#!/bin/sh
# Copies build/ to /www/nyx and the read-only ACL to rpcd. Needs `bun run build` first.
# WRITE=1 also installs router/nyx-write.json (service control, reboot).
set -eu
cd "$(dirname "$0")/.."
. scripts/_common.sh
[ -f build/index.html ] || { echo "run 'bun run build' first" >&2; exit 1; }

need_kb=$(( $(du -sk build | cut -f1) + 1024 ))
free_kb=$(rsh "df -k /overlay | awk 'NR==2{print \$4}'")
[ "$free_kb" -ge "$need_kb" ] || { echo "overlay has ${free_kb} KB free, need ${need_kb}" >&2; exit 1; }

rsh "rm -rf /www/nyx.new && mkdir -p /www/nyx.new"
scp -O -r $SSH_OPTS build/. "root@$ROUTER:/www/nyx.new/"
scp -O $SSH_OPTS router/nyx.json "root@$ROUTER:/usr/share/rpcd/acl.d/nyx.json"
[ "${WRITE:-}" = 1 ] && scp -O $SSH_OPTS router/nyx-write.json "root@$ROUTER:/usr/share/rpcd/acl.d/nyx-write.json"
rsh "rm -rf /www/nyx && mv /www/nyx.new /www/nyx && /etc/init.d/rpcd reload"
# Survive sysupgrade, once.
rsh "for p in /www/nyx /usr/share/rpcd/acl.d/nyx.json /usr/share/rpcd/acl.d/nyx-write.json; do [ -e \$p ] && { grep -qxF \$p /etc/sysupgrade.conf || echo \$p >> /etc/sysupgrade.conf; }; done"
echo "installed: https://$ROUTER/nyx/"
