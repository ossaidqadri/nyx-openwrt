#!/bin/sh
# Reverses install.sh.
set -eu
cd "$(dirname "$0")/.."
. scripts/_common.sh
rsh "rm -rf /www/nyx /www/nyx.new /usr/libexec/rpcd/nyx /usr/share/rpcd/acl.d/nyx.json /usr/share/rpcd/acl.d/nyx-write.json && /etc/init.d/rpcd reload && sed -i '\\#^/www/nyx\$#d; \\#^/usr/libexec/rpcd/nyx\$#d; \\#^/usr/share/rpcd/acl.d/nyx.*json\$#d' /etc/sysupgrade.conf"
echo "uninstalled"
