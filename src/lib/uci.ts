import { call } from './ubus.svelte';

export type Section = { name: string; type: string; v: Record<string, string | string[]> };

/** All sections of a uci config, in file order. */
export async function uci(config: string): Promise<Section[]> {
	const { values } = await call<{ values: Record<string, Record<string, string | string[]>> }>(
		'uci',
		'get',
		{ config }
	);
	return Object.values(values)
		.sort((a, b) => Number(a['.index']) - Number(b['.index']))
		.map((s) => ({
			name: String(s['.name']),
			type: String(s['.type']),
			v: Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith('.')))
		}));
}

/** uci options are a string or a list; always get a list. */
export const list = (x: string | string[] | undefined): string[] =>
	Array.isArray(x) ? x : x ? [x] : [];

export const ofType = (sections: Section[], type: string) =>
	sections.filter((s) => s.type === type);

/** uci booleans are written as 1/0, on/off, true/false, yes/no. */
export const isOn = (x: string | string[] | undefined, dflt = false) => {
	const v = list(x)[0]?.toLowerCase();
	return v === undefined ? dflt : ['1', 'on', 'true', 'yes', 'enabled'].includes(v);
};
