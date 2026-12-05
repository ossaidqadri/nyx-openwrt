import { call } from './ubus.svelte';
import type { Section } from './uci-values';

export { isOn, list, ofType, type Section, type UciOp } from './uci-values';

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
