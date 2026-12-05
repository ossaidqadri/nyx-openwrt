export type Upgrade = { name: string; from: string; to: string };

/** `apk list -u` lines: `name-ver-r1 arch {origin} (licence) [upgradable from: name-oldver-r1]`. The name ends at the first hyphen followed by a digit. */
export function parseUpgradable(out: string): Upgrade[] {
	const split = (id: string) => /^(.+?)-(\d.*)$/.exec(id);
	const list: Upgrade[] = [];
	for (const line of out.split('\n')) {
		const m = /^(\S+) .*\[upgradable from: (\S+)\]/.exec(line);
		const [n, o] = m ? [split(m[1] ?? ''), split(m[2] ?? '')] : [];
		if (n?.[1] && n[2] && o?.[2]) list.push({ name: n[1], from: o[2], to: n[2] });
	}
	return list.sort((x, y) => x.name.localeCompare(y.name));
}

/** Names in an apk database (`P:` lines): the packages the firmware image shipped with. */
export const imagePackages = (db: string) =>
	new Set([...db.matchAll(/^P:(\S+)$/gm)].map((m) => m[1]));

type Sized = { name: string; sizeKb?: number };

/** Extra flash the upgrades need: new installed size minus old. undefined when a size is unknown, so the dialog says so. */
export function growthKb(names: string[], available: Sized[], installed: Sized[]) {
	let sum = 0;
	for (const n of names) {
		const [a, i] = [
			available.find((p) => p.name === n)?.sizeKb,
			installed.find((p) => p.name === n)?.sizeKb
		];
		if (a === undefined || i === undefined) return undefined;
		sum += Math.max(a - i, 0);
	}
	return sum;
}

/** Parts that carry the router's internet, Wi-Fi, DNS, login or web UI. Upgrading one alone restarts it mid-update, wherever it came from (a swapped wpad is not in the image). */
export const isCritical = (name: string) =>
	/^(wpad|hostapd|wpa-|ppp|dnsmasq|uhttpd|dropbear|netifd|firewall|nftables|rpcd|ubus|ubox|procd|odhcp|base-files|busybox|libc|musl|kernel|kmod-|luci|libubox|libubus|libmbed|mbedtls|apk|openwrt-keyring)/.test(
		name
	);

export const NYX = ['nyx-ui', 'nyx-ui-write'];

const triple = (v: string) => v.match(/\d+/g)?.slice(0, 3).map(Number) ?? [];

/** 1 when `a` is a newer x.y.z than `b`, -1 when older, 0 when equal or unreadable. */
export function compareRelease(a: string, b: string) {
	const [x, y] = [triple(a), triple(b)];
	for (let i = 0; i < 3; i++)
		if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0) ? 1 : -1;
	return 0;
}

/** First two numbers, e.g. "25.12" from "25.12.6", so a point release can be told from a new series. */
export const series = (v: string) => triple(v).slice(0, 2).join('.');

/** The version number inside a description like "OpenWrt 25.12.6 r33311-981c978eff". */
export const releaseVersion = (description: string) => /\d+\.\d+\.\d+/.exec(description)?.[0];

export type Latest = { stable_version: string; oldstable_version?: string };
export const fetchLatest = async (): Promise<Latest> => {
	const r = await fetch('https://downloads.openwrt.org/.versions.json');
	if (!r.ok) throw new Error(`HTTP ${r.status}`);
	return r.json();
};

export type Notes = { version: string; sections: { title: string; items: string[] }[] };

/** The "### New / Fixed" lists of a release body; the install line and changelog link below them are dropped. */
export function parseNotes(version: string, body: string): Notes {
	const sections: Notes['sections'] = [];
	for (const line of body.split('\n')) {
		const h = /^### (.+)$/.exec(line);
		const li = /^- (.+)$/.exec(line);
		if (h?.[1]) sections.push({ title: h[1], items: [] });
		else if (li?.[1]) sections.at(-1)?.items.push(li[1]);
	}
	return { version, sections: sections.filter((x) => x.items.length) };
}

export async function fetchNotes(): Promise<Notes> {
	const r = await fetch('https://api.github.com/repos/ossaidqadri/nyx-openwrt/releases/latest');
	if (!r.ok) throw new Error(`HTTP ${r.status}`);
	const j: { tag_name: string; body?: string } = await r.json();
	return parseNotes(j.tag_name.replace(/^v/, ''), j.body ?? '');
}
