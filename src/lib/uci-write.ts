import { call } from './ubus.svelte';

type Values = Record<string, string | string[]>;

export const setOptions = (config: string, section: string, values: Values) =>
	call('uci', 'set', { config, section, values });

export const addSection = (config: string, type: string, values: Values) =>
	call<{ section: string }>('uci', 'add', { config, type, values });

export const deleteSection = (config: string, section: string) =>
	call('uci', 'delete', { config, section });

export const deleteOption = (config: string, section: string, option: string) =>
	call('uci', 'delete', { config, section, option });

/** Configs that have staged (unapplied) changes in this session. */
export const pendingConfigs = async () =>
	Object.keys((await call<{ changes: Record<string, unknown[]> }>('uci', 'changes')).changes);

export const discard = (configs: string[]) =>
	Promise.all(configs.map((config) => call('uci', 'revert', { config })));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
