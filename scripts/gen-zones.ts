// Builds src/lib/zones.json (zone name -> POSIX rule) from the host's tz database.
// Run `bun scripts/gen-zones.ts` when you want newer rules; the output is committed.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/usr/share/zoneinfo';
const out: Record<string, string> = {};
const walk = (dir: string) => {
	for (const f of readdirSync(dir)) {
		const p = join(dir, f);
		if (statSync(p).isDirectory()) walk(p);
		else if (
			!/^(posix|right|SystemV|Etc|US|Brazil|Canada|Chile|Mexico)\//.test(
				p.slice(root.length + 1)
			) &&
			/^[A-Z][A-Za-z_+\-0-9]*(\/[A-Za-z_+\-0-9]+)+$/.test(p.slice(root.length + 1))
		) {
			const buf = readFileSync(p);
			if (buf.subarray(0, 4).toString() !== 'TZif') continue;
			const rule = buf.toString('latin1').trimEnd().split('\n').pop() ?? '';
			if (rule) out[p.slice(root.length + 1)] = rule;
		}
	}
};
walk(root);
out.UTC = 'UTC0';
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
await Bun.write('src/lib/zones.json', `${JSON.stringify(sorted)}\n`);
console.log(Object.keys(sorted).length, 'zones');
