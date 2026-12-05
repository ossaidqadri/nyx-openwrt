# install Nyx (for AI agents)

> Instructions for an AI agent installing Nyx on someone's OpenWrt router. The person may have given you only the repo link. Find out what you can yourself; ask them only for what you can't.

OBJECTIVE: Nyx (`nyx-ui`, and `nyx-ui-write` if they want to edit settings from it) installed from the signed feed on the person's router, without ever locking them out.

DONE WHEN: `https://<router>/nyx/` shows the Nyx sign-in page, `apk info -e nyx-ui` succeeds, and nothing you added is left in `/tmp`.

## Rules

- Before every command that changes anything, show it and wait for the person's yes. Read-only commands need no confirmation.
- Never reboot, restart the network, run `firstboot` or `sysupgrade`, or change the root password or dropbear/SSH settings. Any of these can lock the person out.
- Never ask for the router password in chat. They sign in to Nyx themselves in the browser.
- If a check fails or anything looks unexpected, stop and explain.
- Chat-only assistant (no shell)? Give the person one command at a time to paste, and read back their output.

## Steps

1. **Their computer.** Work out the OS (Windows, macOS, Linux) and use matching commands from here on. Windows has `ssh` built in.
2. **Find the router.** It's the default gateway: Windows `Get-NetRoute 0.0.0.0/0` (or `ipconfig`), macOS `route -n get default`, Linux `ip route`. Confirm it's OpenWrt with `ssh root@<gw> cat /etc/openwrt_release`, or by http://<gw>/ showing LuCI. Not OpenWrt: stop; installing OpenWrt is out of scope, point them to the [Table of Hardware](https://openwrt.org/toh/start).
3. **SSH access.** Try key login (`ssh -o BatchMode=yes root@<gw> true`). If it needs a password, you can't type it: ask the person to add their public key in LuCI (System, Administration, SSH-Keys), creating one first with `ssh-keygen -t ed25519` if they have none, then retry.
4. **Read-only checks**, in one ssh call:
   `cat /etc/openwrt_release; df -k /overlay; free; apk info -e luci-base nyx-ui nyx-ui-write`
   - Release `25.12` or later (Nyx is built for the apk package manager), else stop.
   - At least 3 MB free in `/overlay` (the UI is about 2 MB). Less: stop and tell them what's using it (`du -sk /overlay/upper/* | sort -n | tail`); don't delete anything for them.
   - Already installed: this is an upgrade, `apk update && apk upgrade nyx-ui nyx-ui-write`.
5. **Ask what they want.** Read-only Nyx (`nyx-ui`) or one that can also change settings, restart services and reboot (`nyx-ui-write`, opt-in). Default to read-only.
6. **Show findings and the plan** (the exact commands from steps 7 and 8), and wait for a go-ahead.
7. **Add the feed** (it is architecture independent, one feed for every router):
   `wget -O /etc/apk/keys/nyx.rsa.pub https://ossaidqadri.github.io/nyx-openwrt/nyx.rsa.pub`
   `grep -qxF 'https://ossaidqadri.github.io/nyx-openwrt/packages.adb' /etc/apk/repositories.d/customfeeds.list 2>/dev/null || echo 'https://ossaidqadri.github.io/nyx-openwrt/packages.adb' >> /etc/apk/repositories.d/customfeeds.list`
8. **Install:** `apk update && apk add nyx-ui` (add `nyx-ui-write` if chosen). Nothing restarts and Wi-Fi is not touched. If `apk update` doesn't list the new feed or the package is missing, wait a minute (GitHub Pages lags after a release) and retry once.
9. **Verify.** `apk info -e nyx-ui`, then have them open `https://<gw>/nyx/` (self-signed certificate warning is normal) and sign in with the router's root password. If cards show "n/a" the read ACL didn't load: `/etc/init.d/rpcd reload`, then sign out and in.
10. **Clean up:** nothing was left in `/tmp`; confirm with `ls /tmp/*.apk 2>/dev/null`.

## Rollback

`apk del nyx-ui-write nyx-ui` (drop `nyx-ui-write` from the list if it wasn't installed). LuCI is untouched and still works at `/cgi-bin/luci/`. To also drop the feed, remove its line from `/etc/apk/repositories.d/customfeeds.list` and delete `/etc/apk/keys/nyx.rsa.pub`.
