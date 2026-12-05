import { forgetJournal, noteOption, noteSection } from './history';
import { call } from './ubus.svelte';
import type { UciOp } from './uci-values';

type Values = Record<string, string | string[]>;

type Current = Record<string, string | string[]>;
/** The section as it is right now (staged view). Null when it does not exist or cannot be read. */
const current = (config: string, section: string) =>
	call<{ values: Current }>('uci', 'get', { config, section })
		.then((r) => r.values)
		.catch(() => null);

// The history page needs the old values, and uci only keeps the new ones once staged, so the
// first value seen for each option is noted here before every write.
export async function setOptions(config: string, section: string, values: Values) {
	const cur = await current(config, section);
	if (cur) for (const k of Object.keys(values)) noteOption(config, section, k, cur[k]);
	return call('uci', 'set', { config, section, values });
}

export const addSection = (config: string, type: string, values: Values, name?: string) =>
	call<{ section: string }>('uci', 'add', { config, type, values, ...(name ? { name } : {}) });

export async function deleteSection(config: string, section: string) {
	const cur = await current(config, section);
	if (cur) {
		const values = Object.fromEntries(Object.entries(cur).filter(([k]) => !k.startsWith('.')));
		noteSection(config, section, { type: String(cur['.type'] ?? ''), values });
	}
	return call('uci', 'delete', { config, section });
}

export async function deleteOption(config: string, section: string, option: string) {
	const cur = await current(config, section);
	if (cur) noteOption(config, section, option, cur[option]);
	return call('uci', 'delete', { config, section, option });
}

/** Stages a new section order: `sections` in the order they should be written. */
export const orderSections = (config: string, sections: string[]) =>
	call('uci', 'order', { config, sections });

/** Stages `ops` in order. */
export async function runOps(ops: UciOp[]) {
	for (const o of ops)
		if (o.op === 'set') await setOptions(o.config, o.section, o.values);
		else if (o.op === 'unset') await deleteOption(o.config, o.section, o.option);
		else if (o.op === 'add') await addSection(o.config, o.type, o.values, o.section);
		else await deleteSection(o.config, o.section);
}

/** Configs that have staged (unapplied) changes in this session. */
export const pendingConfigs = async () =>
	Object.keys((await call<{ changes: Record<string, unknown[]> }>('uci', 'changes')).changes);

export const discard = (configs: string[]) => {
	forgetJournal(configs);
	return Promise.all(configs.map((config) => call('uci', 'revert', { config })));
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Network, Wi-Fi and DNS applies can drop the connection for a while (radio restart, tunnel rejoin), so give them LuCI's longer window. */
export const rollbackSeconds = (configs: string[]) =>
	configs.some((c) => ['network', 'wireless', 'firewall', 'https-dns-proxy'].includes(c)) ? 90 : 20;

/** The router can answer ubus while DNS is dead, which a rollback never notices. Returns false when a lookup fails. */
export async function dnsWorks(): Promise<boolean> {
	try {
		const r = await call<{ code?: number; stdout?: string }>('file', 'exec', {
			command: '/usr/bin/nslookup',
			params: ['openwrt.org', '127.0.0.1']
		});
		return (r.code ?? 1) === 0 && /Address/.test(r.stdout ?? '');
	} catch {
		return true; // exec not granted: nothing to check, do not cry wolf
	}
}

/**
 * Applies staged changes with rollback, the way LuCI does: if we can still reach the router
 * and confirm within `timeout` seconds the change stays; if the change cut us off (a radio
 * restart, a new LAN address) rpcd reverts it on its own. That is the lock-out protection.
 */
export async function apply(timeout = 20): Promise<void> {
	await call('uci', 'apply', { rollback: true, timeout });
	const end = Date.now() + (timeout - 3) * 1000;
	let last: unknown;
	while (Date.now() < end) {
		await sleep(2000);
		try {
			await call('uci', 'confirm');
			return;
		} catch (e) {
			last = e;
		}
	}
	throw last instanceof Error
		? last
		: new Error('Router did not answer; the change was rolled back');
}
