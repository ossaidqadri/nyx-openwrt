import {
	appendCapped,
	diffEntries,
	type Entry,
	forgetJournal,
	parseHistory,
	type RawChanges
} from './history';
import { call } from './ubus.svelte';

const PATH = '/etc/nyx/history.json';

export async function loadHistory(): Promise<Entry[]> {
	const r = await call<{ data?: string }>('file', 'read', { path: PATH }).catch(() => null);
	return parseHistory(r?.data ?? '');
}

/** The staged changes as the router lists them, read just before Apply so the log knows what went live. */
export const pendingChanges = async (): Promise<RawChanges> =>
	(await call<{ changes: RawChanges }>('uci', 'changes')).changes;

/**
 * Appends the applied changes to the history file (newest first, 50 kept). Best effort: a router
 * without the folder or the write grant just has no history, and Apply must not fail because of it.
 * Mode 0600 because the file lives in /etc.
 */
export async function recordHistory(changes: RawChanges) {
	try {
		const added = diffEntries(changes, new Date());
		if (added.length) {
			const next = appendCapped(await loadHistory(), added);
			await call('file', 'write', { path: PATH, data: JSON.stringify(next), mode: 0o600 });
		}
	} catch {
		// history is a convenience
	} finally {
		forgetJournal(Object.keys(changes));
	}
}
