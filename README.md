# Nyx

A modern admin UI for [OpenWrt](https://openwrt.org). It runs in your browser, talks to the router's built-in `/ubus` JSON-RPC API, and is served as plain static files from `/www/nyx/`. LuCI stays untouched and keeps working.

Built with SvelteKit (static adapter, hash router), Tailwind v4 and [shadcn-svelte](https://shadcn-svelte.com).

**Status: v0.1, read-only.** It shows data; it does not change your router. Developed against OpenWrt 25.12 on an ath79 device. Other targets should work because nothing is hardcoded to a board, but they are untested. Issues and reports welcome.

## What it shows

- **Status:** overview, realtime graphs (traffic, load, connections), connections, processes, system log, Wi-Fi channel analysis, routing, firewall.
- **Network:** interfaces, Wi-Fi, connected devices, DHCP and DNS.
- **Services:** init scripts and their state, HTTPS DNS proxy, per-device bandwidth (needs nlbwmon).
- **System:** board info, administration, installed packages, scheduled tasks, LEDs.

Optional cards appear only when the router has the matching software (for example ZeroTier).

## Develop

Needs [Bun](https://bun.sh).

```sh
bun install
cp .env.example .env.local   # set ROUTER to your router's address
bun run dev                  # http://localhost:5173/nyx/
```

The dev server proxies `/ubus` to your router, so there is no CORS setup. Sign in with the router's root password. Use `bun run check` (svelte-check on TypeScript 7) and `bunx biome check .` before sending changes.

## Install on a router

Flash space matters: the build is about 1.4 MB on disk. Check `df -h /overlay` first.

```sh
bun run build
sh scripts/install.sh      # copies build/ to /www/nyx and the ACL file to rpcd
sh scripts/uninstall.sh    # removes both
```

Then open `https://<router>/nyx/`. The scripts use SSH and `scp -O` (Dropbear has no sftp); set `ROUTER`, `SSH_KEY` and `SSH_HOST_KEY_ALIAS` in `.env.local` if you need to.

### Permissions

`router/nyx.json` is an rpcd ACL file that grants the read-only calls Nyx needs beyond LuCI's own (mainly `file exec` for the ZeroTier and bandwidth cards). It never grants a write. Without it those cards show "n/a" or stay hidden; everything else works.

### As an OpenWrt package

`openwrt/nyx/` is a package Makefile that installs the prebuilt UI and the ACL file, then reloads rpcd. Copy it into a feed or `package/` of a buildroot or SDK and build with `make package/nyx/compile`. It downloads the tarball a tagged release publishes (`.github/workflows/release.yml`), so set `PKG_HASH` to the sha256 shown in that release's job summary. *The package definition has not been built yet; treat it as a starting point and send fixes.*

## Not included (yet)

Anything that changes the router: Wi-Fi, DHCP and firewall editing, service control, reboot, package install, backup and firmware flashing. These need write grants and confirmation dialogs and are planned for later.

## Related projects

- [meshkeeper](https://github.com/ossaidqadri/meshkeeper): a tiny EasyMesh controller for OpenWrt that keeps a stock-firmware satellite (like a TP-Link AX12) in your mesh, even after a power cut. Same author; the two work well side by side on a small router.

## License

MIT, see [LICENSE](LICENSE).
