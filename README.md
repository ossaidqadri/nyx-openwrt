<h1 align="center">Nyx</h1>
<p align="center">A fast, plain-language admin UI for <a href="https://openwrt.org">OpenWrt</a>.<br>Static files, no extra daemon, runs alongside LuCI.</p>

<p align="center">
  <img src="docs/screenshots/quick-setup.png" alt="Nyx Quick setup wizard, dark theme" width="900">
</p>

- **Plain labels, raw values on demand.** "Drop silently" instead of `DROP`; switch on **Advanced mode** in the sidebar and every page and the router's own names appear. Basic mode keeps the menu short.
- **Safe edits.** Changes are staged, applied with an automatic rollback, and only after you confirm do they stick.
- **Light on the router.** About 1.5 MB on flash, no backend of its own: it talks to the built-in `/ubus` JSON-RPC API.
- **Built from standard parts.** SvelteKit (static adapter, hash router), Tailwind v4 and [shadcn-svelte](https://shadcn-svelte.com).

<table>
  <tr>
    <td><img src="docs/screenshots/login.png" alt="Nyx sign-in page showing the router model" width="440"></td>
    <td><img src="docs/screenshots/overview.png" alt="Nyx overview with the detected router" width="440"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/realtime-graphs.png" alt="Nyx realtime graphs, dark theme" width="440"></td>
    <td><img src="docs/screenshots/firewall-light.png" alt="Nyx firewall page, light theme" width="440"></td>
  </tr>
</table>

Screenshots come from the mock backend (`bun run dev:mock`), not a real network.

**Status:** reads out of the box; editing, service control, reboot and restore need `nyx-ui-write`, the opt-in write ACL (see Permissions). Developed against OpenWrt 25.12 on an ath79 device; nothing is hardcoded to a board, but other targets are untested. Issues and reports welcome.

## How this came about

I'm Ossaid. I run an Archer C6 on OpenWrt as my main router, with a TP-Link AX12 on stock firmware as a wireless satellite, since the AX12 can't run OpenWrt. Getting the two to work as one mesh took more than a config change: the AX12 would not rejoin after a power cut without someone pressing its WPS button. So I explored how EasyMesh actually works and wrote [meshkeeper](https://github.com/ossaidqadri/meshkeeper), a tiny controller that keeps a stock satellite in the mesh on its own.

Doing that meant living in LuCI: checking radios, clients, logs and services every few minutes. I wanted a faster, calmer view of the same data, one I could open from my phone. Nyx is that. It is the second project from the same setup, and the two are meant to sit side by side on a small router.

## What it shows

- **Setup:** a Quick setup wizard that starts from the router's current settings and applies in one click with automatic rollback.
- **Status:** overview (with the detected router model), realtime graphs (traffic, load, connections), connections, processes, system log, kernel log, Wi-Fi channel analysis, routing.
- **Network:** internet connection (PPPoE, cable DHCP, fixed address, or join another router over Wi-Fi), interfaces (add, delete, switch protocol), Wi-Fi (add or remove networks, scan and join), connected devices, DHCP and DNS (pools, static leases), static routes, firewall, NAT rules, IP sets, diagnostics.
- **Services:** init scripts and their state, HTTPS DNS proxy, per-device bandwidth (needs nlbwmon).
- **System:** board info, administration, installed packages, scheduled tasks, mount points, package repository keys, configuration backup and restore, LEDs.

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

Flash space matters: the UI is about 1.4 MB on disk. Check `df -h /overlay` first.

```sh
bun run build
sh scripts/install.sh      # copies build/ to /www/nyx and the ACL file to rpcd
sh scripts/uninstall.sh    # removes both
```

Then open `https://<router>/nyx/`. The scripts use SSH and `scp -O` (Dropbear has no sftp); set `ROUTER`, `SSH_KEY` and `SSH_HOST_KEY_ALIAS` in `.env.local` if you need to.

### Permissions

`router/nyx.json` is an rpcd ACL file that grants the read-only calls Nyx needs beyond LuCI's own (mainly `file exec` for the ZeroTier and bandwidth cards). It never grants a write. Without it those cards show "n/a" or stay hidden; everything else works.

### As an apk

Each tagged release is signed and published as an apk feed. Add the key and the repository once, then install and upgrade like any other package:

```sh
wget -O /etc/apk/keys/nyx.rsa.pub https://ossaidqadri.github.io/nyx-openwrt/nyx.rsa.pub
echo https://ossaidqadri.github.io/nyx-openwrt/packages.adb >> /etc/apk/repositories.d/customfeeds.list
apk update && apk add nyx-ui          # nyx-ui-write is the optional write ACL
```

`apk upgrade` picks up new releases; `apk del nyx-ui-write nyx-ui` removes it. The package is `nyx-ui` because OpenWrt's own repo has an unrelated `nyx`; if you installed 0.2.x as `nyx`, run `apk del nyx-write nyx` first. The release page also attaches the signed `.apk` files. Built by `scripts/mkapk.sh` and `scripts/sign-feed.sh` by `scripts/publish.sh` on the maintainer's machine.

### As a buildroot package

`openwrt/nyx/` is a package Makefile that installs the prebuilt UI and the ACL file, then reloads rpcd. Copy it into a feed or `package/` of a buildroot or SDK and build with `make package/nyx/compile`. It downloads the tarball a tagged release publishes , so set `PKG_HASH` to the sha256 `scripts/publish.sh` prints. _The package definition has not been built yet; treat it as a starting point and send fixes._

### Optional: editing

`router/nyx-write.json` grants the writes below. It is not installed unless you ask: `WRITE=1 scripts/install.sh`. Without it every page still loads and the buttons fail with a toast.

Wi-Fi (name, security, password, hidden, isolation, on/off, channel, width, power), interfaces (current protocol's fields), DHCP static leases, firewall zones, rules, port forwards, NAT rules and IP sets, package repository keys, hostname, timezone, description, notes, log size, NTP servers, LEDs, crontab, SSH access and keys, root password, service start/stop/restart/reload/enable, reboot.

uci changes are staged first. A banner offers Apply or Discard. Apply uses rpcd's apply with rollback: Nyx confirms once the router still answers, and if a change cuts the connection (a radio restart) the router reverts it on its own. Crontab, SSH keys and password are written directly after a confirm dialog.

No router needed to try it: `bun run dev:mock` starts a fake ubus with made-up data. Sign in with any password.

## Not included (yet)

Firmware flashing stays out on purpose: a bad image bricks the router. Backup restore is there but locked until you download the current settings, and only accepts a plain config archive (files under `/etc`). Custom firewall rules are nftables in `/etc/nftables.d/30-nyx-custom.nft`: the router tests them with `fw4 check` and a helper (`/usr/libexec/nyx-fw-apply`) undoes an unconfirmed apply by itself. The Switch page edits swconfig VLANs (staged, with the usual apply rollback). Mount points are read-only because editing them needs `block-mount`.

## License

MIT, see [LICENSE](LICENSE).
