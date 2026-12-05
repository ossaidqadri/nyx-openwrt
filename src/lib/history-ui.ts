import type { Entry, UndoOp, Val } from './history';
import { stage } from './stage';
import { addSection, deleteOption, deleteSection, setOptions } from './uci-write';

/** Plain names for the configs the log can mention; anything else shows as is. */
export const CONFIG_LABEL: Record<string, string> = {
	wireless: 'Wi-Fi',
	network: 'Network',
	dhcp: 'DHCP and DNS',
	firewall: 'Firewall',
	system: 'System',
	dropbear: 'Administration',
	'https-dns-proxy': 'HTTPS DNS proxy',
	meshkeeper: 'Mesh'
};

const show = (v: Val | null | undefined) =>
	v === undefined
		? '?'
		: v === null
			? 'not set'
			: Array.isArray(v)
				? v.join(', ') || 'empty'
				: v || 'empty';

/** One line saying what changed. Passwords never have a value to show. */
export function describe(e: Entry): string {
	const where = `${e.section}${e.option ? ` ${e.option}` : ''}`;
	if (e.kind === 'add') return `Added ${e.type ?? 'item'} ${e.section}`;
	if (e.kind === 'delete') return `Removed ${e.type ?? 'item'} ${e.section}`;
	if (e.secret) return `${where} changed (value not kept)`;
	return `${where}: ${show(e.old)} to ${show(e.new)}`;
}

/** Stages the undo; the usual Apply (with rollback) puts it live. */
export const stageUndo = (op: UndoOp) =>
	stage(async () => {
		if (op.op === 'set') await setOptions(op.config, op.section, { [op.option]: op.value });
		else if (op.op === 'unset') await deleteOption(op.config, op.section, op.option);
		else if (op.op === 'delete') await deleteSection(op.config, op.section);
		else await addSection(op.config, op.type, op.values, op.section);
	}, 'Undo staged. Press Apply to make it live.');
