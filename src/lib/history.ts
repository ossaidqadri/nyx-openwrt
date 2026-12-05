export type Val = string | string[];

/** One applied change. Newest first in the file; old/new are null when the option was absent. */
export type Entry = {
	time: string;
	user: string;
	config: string;
	section: string;
	option?: string;
	kind: 'set' | 'unset' | 'add' | 'delete';
	old?: Val | null;
	new?: Val | null;
	/** Section type, for add and delete. */
	type?: string;
	/** Options of a deleted section, so Undo can put it back. */
	values?: Record<string, Val>;
	/** The value was a password or key: it is never written to the file, so Undo is not offered. */
	secret?: boolean;
	/** An unnamed section (`cfg0a92bd`): uci renames it when its options change, so Undo can't find it. */
	unnamed?: boolean;
	undoable: boolean;
};

export const CAP = 50;

/** Options whose values must not land in a history file. */
const SECRET =
	/^(key|password|psk|passphrase|sae_password|secret|privatekey|private_key|preshared_key|wpa_psk|auth_secret|multi_ap_backhaul_key)$/i;
export const isSecret = (option: string) => SECRET.test(option);

type Section = { type: string; values: Record<string, Val> };
/**
 * What the router held before this session staged anything. The first value seen wins, so a setting
 * edited twice before Apply still undoes to what is live now. Memory only: a page reload forgets it,
 * and those changes are logged without an Undo.
 */
export const journal = {
	opts: new Map<string, Val | null>(),
	removed: new Map<string, Section>()
};
const okey = (c: string, s: string, o: string) => `${c}\0${s}\0${o}`;
const skey = (c: string, s: string) => `${c}\0${s}`;

export const noteOption = (
	config: string,
	section: string,
	option: string,
	old: Val | undefined
) => {
	const k = okey(config, section, option);
	if (!journal.opts.has(k)) journal.opts.set(k, old ?? null);
};
export const noteSection = (config: string, section: string, sec: Section) => {
	const k = skey(config, section);
	if (!journal.removed.has(k)) journal.removed.set(k, sec);
};
export function forgetJournal(configs?: string[]) {
	const keep = (k: string) => configs && !configs.includes(k.split('\0')[0] ?? '');
	for (const k of [...journal.opts.keys()]) if (!keep(k)) journal.opts.delete(k);
	for (const k of [...journal.removed.keys()]) if (!keep(k)) journal.removed.delete(k);
}

/** The raw `uci changes` result: per config, rows like ["set","lan","ipaddr","10.0.0.1"]. */
export type RawChanges = Record<string, string[][]>;

/** Turns the pending changes into history entries, filling old values from the journal. */
export function diffEntries(changes: RawChanges, now: Date, user = 'root'): Entry[] {
	const out: Entry[] = [];
	const time = now.toISOString();
	for (const [config, rows] of Object.entries(changes)) {
		const added = new Map<string, Entry>();
		const lists = new Map<string, string[]>();
		const base = { time, user, config };
		for (const [op, section = '', a, b] of rows) {
			if (
				(op === 'add' || (op === 'set' && b === undefined && a !== undefined)) &&
				!added.has(section)
			) {
				// ["add", section, type] or ["set", section, type]: a new section
				const e: Entry = {
					...base,
					section,
					kind: 'add',
					type: a,
					new: null,
					undoable: true,
					values: {}
				};
				added.set(section, e);
				out.push(e);
			}
		}
		// rpcd stages a list replacement as `remove` of the option followed by `list-add` rows: one change.
		const listed = new Set(
			rows.filter(([op]) => op === 'list-add').map(([, section = '', a = '']) => `${section}\0${a}`)
		);
		for (const [op, section = '', a, b] of rows) {
			const add = added.get(section);
			if (op === 'set' && a !== undefined && b !== undefined) {
				if (add) add.values = { ...add.values, [a]: b };
				else out.push(optionEntry(base, section, a, b));
			} else if (op === 'list-add' && a !== undefined && b !== undefined) {
				const k = okey(config, section, a);
				lists.set(k, [...(lists.get(k) ?? []), b]);
			} else if (op === 'remove' && a === undefined) {
				const sec = journal.removed.get(skey(config, section));
				if (!add)
					out.push({
						...base,
						section,
						kind: 'delete',
						type: sec?.type,
						values: sec ? stripSecrets(sec.values) : undefined,
						undoable: !!sec && !Object.keys(sec.values).some(isSecret)
					});
			} else if (op === 'remove' && a !== undefined && !add && !listed.has(`${section}\0${a}`)) {
				out.push(optionEntry(base, section, a, null));
			}
		}
		for (const [k, v] of lists) {
			const [, section = '', option = ''] = k.split('\0');
			if (!added.has(section)) out.push(optionEntry(base, section, option, v));
		}
		// Removed and added again under the same name (a section moved to the end, a pause re-set): that is an
		// edit, not a new section, so log what changed and keep an Undo that edits instead of deleting.
		for (const [section, e] of added) {
			const was = journal.removed.get(skey(config, section));
			if (!was) continue;
			out.splice(out.indexOf(e), 1);
			added.delete(section);
			const now = e.values ?? {};
			for (const k of new Set([...Object.keys(was.values), ...Object.keys(now)])) {
				const a = was.values[k] ?? null;
				const b = now[k] ?? null;
				if (JSON.stringify(a) === JSON.stringify(b)) continue;
				const secret = isSecret(k);
				out.push({
					...base,
					section,
					option: k,
					kind: b === null ? 'unset' : 'set',
					...(secret ? { secret: true } : { old: a, new: b }),
					undoable: !secret
				});
			}
		}
		for (const e of added.values()) e.values = stripSecrets(e.values ?? {});
	}
	for (const e of out)
		if (UNNAMED.test(e.section)) {
			e.unnamed = true;
			// A removed one can still come back as a new unnamed section; anything else would target a stale name.
			if (e.kind !== 'delete') e.undoable = false;
		}
	return out;
}

/** libuci names unnamed sections from their position and a hash of their options. */
const UNNAMED = /^cfg[0-9a-f]{6}$/;

const stripSecrets = (v: Record<string, Val>) =>
	Object.fromEntries(Object.entries(v).filter(([k]) => !isSecret(k)));

function optionEntry(
	base: { time: string; user: string; config: string },
	section: string,
	option: string,
	now: Val | null
): Entry {
	const k = okey(base.config, section, option);
	if (isSecret(option))
		return {
			...base,
			section,
			option,
			kind: now === null ? 'unset' : 'set',
			secret: true,
			undoable: false
		};
	const known = journal.opts.has(k);
	return {
		...base,
		section,
		option,
		kind: now === null ? 'unset' : 'set',
		old: known ? journal.opts.get(k) : undefined,
		new: now,
		undoable: known
	};
}

export type UndoOp =
	| { op: 'set'; config: string; section: string; option: string; value: Val }
	| { op: 'unset'; config: string; section: string; option: string }
	| { op: 'delete'; config: string; section: string }
	| { op: 'restore'; config: string; section?: string; type: string; values: Record<string, Val> };

/** The change that puts things back, or null when the old value was not kept. */
export function inverse(e: Entry): UndoOp | null {
	if (!e.undoable) return null;
	const { config, section } = e;
	if (e.kind === 'add') return { op: 'delete', config, section };
	if (e.kind === 'delete')
		return e.type && e.values
			? {
					op: 'restore',
					config,
					section: e.unnamed ? undefined : section,
					type: e.type,
					values: e.values
				}
			: null;
	if (!e.option) return null;
	return e.old === null || e.old === undefined
		? { op: 'unset', config, section, option: e.option }
		: { op: 'set', config, section, option: e.option, value: e.old };
}

/** Why an entry has no Undo, in plain words. */
export const noUndoReason = (e: Entry) =>
	e.secret
		? 'Passwords and keys are never stored, so they cannot be put back.'
		: e.unnamed
			? 'This item has no fixed name: the router renames it when it changes, so Undo could hit the wrong one.'
			: 'The old value was not known when this was applied (the page had been reloaded).';

/** New entries go first; the file keeps the latest `cap`. */
export const appendCapped = (existing: Entry[], added: Entry[], cap = CAP) =>
	[...added, ...existing].slice(0, cap);

export function parseHistory(text: string): Entry[] {
	try {
		const v = JSON.parse(text);
		return Array.isArray(v) ? v : [];
	} catch {
		return [];
	}
}
