# Shared by install.sh and uninstall.sh. Settings come from .env.local (gitignored) or the environment:
#   ROUTER=192.168.1.1  SSH_KEY=~/.ssh/id_ed25519  SSH_HOST_KEY_ALIAS=router.lan
[ -f .env.local ] && . ./.env.local
ROUTER=${ROUTER:-192.168.1.1}
SSH_OPTS=""
[ -n "${SSH_KEY:-}" ] && SSH_OPTS="-i $SSH_KEY"
[ -n "${SSH_HOST_KEY_ALIAS:-}" ] && SSH_OPTS="$SSH_OPTS -o HostKeyAlias=$SSH_HOST_KEY_ALIAS"
rsh() { ssh $SSH_OPTS "root@$ROUTER" "$@"; }
