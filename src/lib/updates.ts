type Pkg = { name: string; version: string };

/** Installed packages whose version differs from the feed's (an apk index holds one version per name). */
export function upgradable<T extends Pkg>(installed: Pkg[], available: T[]) {
	const have = new Map(installed.map((p) => [p.name, p.version]));
	return available
		.filter((a) => have.has(a.name) && have.get(a.name) !== a.version)
		.map((a) => ({ ...a, from: have.get(a.name) as string }));
}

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
