# Updates page design

Replaces the first cut (`2b2de96`). Checked against the live C6 on 2026-12-05 (read-only).

## What the router showed

- `apk list -u` reports **42 upgradable packages** (3.6 s on the C6), most of them libraries and LuCI parts. The first cut compared `rpc-sys packagelist all:false` (top-level only) with the feed, so it would have missed every dependency. Detection must use apk itself.
- 150 packages ship in the image: `/rom/lib/apk/db/installed` (115 KB, `P:` lines). Anything installed but not in that file is an add-on (Nyx, zerotier, zapret deps).
- The 42 include `ppp-mod-pppoe`, `wpad-mbedtls`, `dnsmasq`, `uhttpd`: upgrading them one by one restarts the internet link, Wi-Fi, DNS or the very server Nyx runs on. They belong to the firmware, not to one-click updates.
- Nyx 0.26.0 to 0.27.0 cost 28 KB of flash, but the package is 1.5 MB. A fresh-install room check would refuse it. Room for an upgrade is `new installed-size - old installed-size`.
- `package-manager-call` drops every `-flag`, so `apk list -u` needs its own read ACL entry.

## Page, top to bottom

1. **Status hero.** One line: "Everything is up to date" / "3 updates ready" / "Could not check". Last checked time, **Check now** (needs write: `apk update`). Sidebar item gets a dot when something is ready; the count is read once per session and cached 6 h.
2. **Nyx.** Its own card, first. `Nyx 0.27.0, 0.28.0 is ready`, what's new (GitHub release notes), **Update Nyx** upgrades `nyx-ui nyx-ui-write` together, then forces a page reload (the open page's lazy chunks are gone after the swap). Room check uses the delta.
3. **Add-ons.** Installed but not in the image. Rows `Now, New`, per-row Upgrade, **Update all** only when the summed delta leaves 1 MB free.
4. **Included with your firmware.** Collapsed, read-only: "38 parts have newer builds. They arrive together in a firmware update. Updating them one by one can cut Wi-Fi or internet partway." Advanced mode (existing toggle) unlocks per-row Upgrade with a warning naming what restarts.
5. **Router firmware.** Version and build, latest in the same series, new series notice. Steps instead of a flash button: 1 Download a backup (existing), 2 Open Attended Sysupgrade (link shown only if `luci-app-attendedsysupgrade` is installed). Snapshot or rc builds say "Development build, no check" instead of spinning.

## States to design, not leave to chance

- **Read-only install** (no `nyx-ui-write`): list from current lists, no buttons, one line saying updates need the write package.
- **Offline** (openwrt.org or feeds unreachable): hero says so, keeps the last list.
- **Upgrade in flight**: services restart and the session may drop; poll until rpcd answers, then refresh. Never leave a spinner.
- **Failure**: show apk's own error line, nothing is half-applied (apk is transactional).

## Not built, on purpose

One-click firmware flashing (TP-Link style). Hard rule: a bad image bricks the router. Lifting it is the owner's call; the ASU hand-off above is the safe version.

## Build order

1. Read ACL: `file exec /usr/bin/apk list -u`, read `/rom/lib/apk/db/installed`. Parser plus tests on the real output above.
2. Replace `upgradable()` with the apk parser; classify base vs add-on.
3. Nyx card, add-ons, firmware steps, hero, sidebar dot.
4. Mock and demo data, then check the page in a browser (light and dark) before any release.
