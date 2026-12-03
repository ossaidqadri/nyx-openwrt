import { call } from './ubus.svelte';
import { writeFile } from './write';

const FILE = '/etc/nftables.d/30-nyx-custom.nft';
const TOOL = '/usr/libexec/nyx-fw-apply';
type Exec = { code: number; stdout?: string; stderr?: string };
const run = (...params: string[]) => call<Exec>('file', 'exec', { command: TOOL, params });
const message = (r: Exec) => (r.stderr || r.stdout || '').trim();

export const readRules = async () =>
	(await call<{ data: string }>('file', 'read', { path: FILE }).catch(() => ({ data: '' }))).data;

/** Stages the text, then lets the router test it with `fw4 check`. Returns the error text, or null when it is valid. */
export async function checkRules(text: string): Promise<string | null> {
	await writeFile('/tmp/nyx-fw.new', text);
	const r = await run('check');
	return r.code === 0 ? null : message(r) || 'The firewall rejected these rules';
}

/** Installs the rules and reloads the firewall; the router undoes it by itself after `seconds` unless confirmed. */
export async function applyRules(text: string, seconds = 60): Promise<string | null> {
	await writeFile('/tmp/nyx-fw.new', text);
	const r = await run('apply', String(seconds));
	return r.code === 0 ? null : message(r) || 'The firewall rejected these rules';
}
export const confirmRules = () => run('confirm');
export const revertRules = () => run('revert');
