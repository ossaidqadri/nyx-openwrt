<h1 align="center">Nyx</h1>
<p align="center">A fast, plain-language admin UI for <a href="https://openwrt.org">OpenWrt</a>.<br>Static files, no extra daemon, runs alongside LuCI.</p>

<p align="center"><b><a href="https://nyx-openwrt.ossaid.workers.dev/nyx/">Try the live demo</a></b> (a simulated router in your browser, nothing leaves the tab)</p>

<p align="center">
  <img src="docs/screenshots/quick-setup.webp" alt="Nyx Quick setup wizard, dark theme" width="900">
</p>

- **Plain labels, raw values on demand.** "Drop silently" instead of `DROP`; switch on **Advanced mode** in the sidebar and every page and the router's own names appear. Basic mode keeps the menu short.
- **Safe edits.** Changes are staged, applied with an automatic rollback, and only after you confirm do they stick.
- **Light on the router.** About 2 MB on flash, no backend of its own: it talks to the built-in `/ubus` JSON-RPC API.
- **Built from standard parts.** SvelteKit (static adapter, hash router), Tailwind v4 and [shadcn-svelte](https://shadcn-svelte.com).

<table>
  <tr>
    <td><img src="docs/screenshots/login.webp" alt="Nyx sign-in page: a line-drawn router on a night sky, its status lights and the router model" width="440"></td>
    <td><img src="docs/screenshots/overview.webp" alt="Nyx overview with the detected router" width="440"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/realtime-graphs.webp" alt="Nyx realtime graphs, dark theme" width="440"></td>
    <td><img src="docs/screenshots/firewall-light.webp" alt="Nyx firewall page, light theme" width="440"></td>
  </tr>
</table>

Screenshots come from the mock backend, not a real network.

Developed against OpenWrt 25.12 on an ath79 device. Nothing is hardcoded to a board, but other targets are untested. Issues and reports welcome.

I run an Archer C6 on OpenWrt with a TP-Link AX12 as a wireless satellite, kept in the mesh by [meshkeeper](https://github.com/ossaidqadri/meshkeeper). Nyx is the calmer view of the same router I wanted instead of living in LuCI.

## What it shows

- **Fixes:** a connection check that stops at the first thing wrong, a settings check with staged one-click fixes, a shared-address (carrier-grade NAT) warning, a package room check.
- **Everyday:** a one-click guest network, a QR code to join each Wi-Fi network, pause a device or set a bedtime, a Wi-Fi schedule, DMZ, a live network map, a details panel per device, recent events, a change history with undo.
- **Setup:** a Quick setup wizard that starts from the router's current settings and applies in one click with automatic rollback.
- **Status:** overview with the detected router, realtime graphs, connections, processes, system and kernel logs, Wi-Fi channel analysis, routing.
- **Network:** internet connection (PPPoE, cable DHCP, fixed address, or join another router over Wi-Fi), interfaces, Wi-Fi (add, remove, scan, join, tuning), devices, DHCP and DNS, static routes, firewall (zones, rules, port forwards, NAT, IP sets, custom nftables rules), switch VLANs, diagnostics.
- **Services:** init scripts, HTTPS DNS proxy, per-device bandwidth (needs nlbwmon).
- **System:** board info, administration, packages, scheduled tasks, mount points, repository keys, backup and restore, LEDs.

Optional cards appear only when the router has the matching software, such as ZeroTier. Firmware flashing is left out on purpose: a bad image bricks the router.

## Install on a router

Each tagged release is a signed apk feed. Check `df -h /overlay` first: the UI takes about 2 MB.

```sh
wget -O /etc/apk/keys/nyx.rsa.pub https://ossaidqadri.github.io/nyx-openwrt/nyx.rsa.pub
echo https://ossaidqadri.github.io/nyx-openwrt/packages.adb >> /etc/apk/repositories.d/customfeeds.list
apk update && apk add nyx-ui nyx-ui-write
```

Then open `https://<router>/nyx/`. `apk upgrade` picks up new releases and `apk del nyx-ui-write nyx-ui` removes it. The package is `nyx-ui` because OpenWrt's own repo has an unrelated `nyx`.

`nyx-ui-write` is the opt-in write ACL (`router/nyx-write.json`). Without it every page still loads, but anything that edits fails with a toast. Edits are staged in uci first, and a banner offers Apply or Discard. Apply rolls back by itself if the router stops answering.

`router/nyx.json` grants the extra read calls Nyx needs beyond LuCI's own. Without it some cards show "n/a".

## Develop

Needs [Bun](https://bun.sh).

```sh
bun install
cp .env.example .env.local   # set ROUTER to your router's address
bun run dev                  # http://localhost:5173/nyx/, proxies /ubus to the router
bun run dev:mock             # fake ubus with made-up data, sign in with any password
```

Run `bun run check` and `bunx biome check .` before sending changes. To put a dev build on a router, `bun run build && sh scripts/install.sh` (`WRITE=1` adds the write ACL, `scripts/uninstall.sh` removes it). Set `SSH_KEY` and `SSH_HOST_KEY_ALIAS` in `.env.local` if needed; Dropbear has no sftp, so the scripts use `scp -O`. Releases are built and signed on the maintainer's machine with `scripts/release.sh` and `scripts/publish.sh`.

## Demo and project page

`bun run build:demo` builds the demo (a simulated router in the browser, `build-demo/`). `bun run build:site` builds the project page from `site/` and puts the demo under `/nyx/` in `build-site/`. `bun run deploy:site` builds and publishes it to Cloudflare as static assets (`wrangler.jsonc` runs the build). A push to `main` does the same through Cloudflare Workers Builds when the repo is connected. Nothing from the demo is in the router build.

## License

MIT, see [LICENSE](LICENSE).
