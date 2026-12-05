/** Flash the router needs to keep free so it can still save settings. */
export const RESERVE_KB = 1024;

export type Room = { ok: boolean; message: string };

/**
 * Whether a package fits. `freeKb` is the free flash, `sizeKb` the installed size when the package list
 * says (it does not on every router). With no size nothing is refused, only the free space is shown.
 */
export function roomCheck(freeKb: number, sizeKb?: number): Room {
	const free = `${(freeKb / 1024).toFixed(1)} MB free`;
	if (sizeKb === undefined)
		return {
			ok: true,
			message: `${free}. The size of this package is not known, so keep at least 1 MB free after it.`
		};
	const size = `${(sizeKb / 1024).toFixed(1)} MB`;
	return freeKb - sizeKb < RESERVE_KB
		? {
				ok: false,
				message: `Not enough room: it needs ${size} and the router has ${free}. Installing it would leave too little space to save settings. Remove something first.`
			}
		: { ok: true, message: `It needs ${size} and the router has ${free}, so it fits.` };
}

type Row = { name: string; version: string; desc: string; sizeKb?: number };

/** apk query prints JSON with sizes; older formats are `name - version - description` lines, with no size. */
export function parseAvailable(out: string, validName: (n: string) => boolean): Row[] {
	const t = out.trim();
	if (t.startsWith('[') || t.startsWith('{')) {
		try {
			const v = JSON.parse(t);
			const items: Record<string, unknown>[] = Array.isArray(v) ? v : (v.packages ?? []);
			return items
				.filter((p) => typeof p.name === 'string' && validName(p.name))
				.map((p) => {
					const size = Number(p['installed-size'] ?? p.installed_size ?? p.size);
					return {
						name: String(p.name),
						version: String(p.version ?? ''),
						desc: String(p.description ?? ''),
						sizeKb: Number.isFinite(size) && size > 0 ? Math.ceil(size / 1024) : undefined
					};
				});
		} catch {
			return [];
		}
	}
	return t
		.split('\n')
		.map((l) => l.split(' - '))
		.filter((p) => p[0] && validName(p[0].trim()))
		.map(([name = '', version = '', desc = '']) => ({
			name: name.trim(),
			version: version.trim(),
			desc: desc.trim()
		}));
}
