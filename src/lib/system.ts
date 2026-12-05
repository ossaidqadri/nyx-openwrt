import { call } from './ubus.svelte';
import { isOn, list, ofType, uci } from './uci';
import { serviceAction, writeFile } from './write';

type Board = {
	hostname: string;
	kernel: string;
	system: string;
	model: string;
	board_name: string;
};

export async function systemInfo() {
	const [b, sys] = await Promise.all([call<Board>('system', 'board'), uci('system')]);
	const main = ofType(sys, 'system')[0]?.v ?? {};
	return {
		rows: [
			['Hostname', b.hostname],
			['Model', b.model],
			['Board ID', b.board_name],
			['CPU', b.system],
			['Kernel', b.kernel],
			['Timezone', `${list(main.zonename)[0] ?? ''} (${list(main.timezone)[0] ?? ''})`],
			['System log size', `${list(main.log_size)[0] ?? 'default'} KB`],
			['NTP servers', list(ofType(sys, 'timeserver')[0]?.v.server).join(', ')]
		] as [string, string][]
	};
}

export type Mount = { device: string; mount: string; size: number; avail: number };
export const mounts = async () =>
	(await call<{ result: Mount[] }>('luci', 'getMountPoints')).result
		.filter((m) => m.size > 0)
		.sort((a, b) => a.mount.localeCompare(b.mount));

export type RepoKey = { name: string; size: number };
export async function repoKeys(): Promise<RepoKey[]> {
	const { entries } = await call<{ entries: { name: string; type: string; size: number }[] }>(
		'file',
		'list',
		{
			path: '/etc/apk/keys'
		}
	);
	return entries.filter((e) => e.type === 'file').map((e) => ({ name: e.name, size: e.size }));
}

export async function packages() {
	const { packages: p } = await call<{ packages: Record<string, string> }>(
		'rpc-sys',
		'packagelist',
		{
			all: false
		}
	);
	return Object.entries(p)
		.map(([name, version]) => ({ name, version }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

const CRONTAB = '/etc/crontabs/root';
/** The root crontab as written; empty when there is none yet. */
export const crontab = () =>
	call<{ data: string }>('file', 'read', { path: CRONTAB })
		.then((r) => r.data)
		.catch(() => '');
/** Replaces the root crontab and restarts cron so it takes effect. */
export async function saveCrontab(text: string) {
	await writeFile(CRONTAB, text.endsWith('\n') || !text ? text : `${text}\n`);
	await serviceAction('cron', 'restart');
}

export async function cron() {
	return (await crontab())
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l && !l.startsWith('#'));
}

export type Led = {
	id: string;
	dev: string;
	mode: string;
	name: string;
	sysfs: string;
	trigger: string;
	detail: string;
};
export async function leds(): Promise<Led[]> {
	return ofType(await uci('system'), 'led').map((l) => ({
		id: l.name,
		dev: list(l.v.dev)[0] ?? '',
		mode: list(l.v.mode).join(' '),
		name: list(l.v.name)[0] ?? l.name,
		sysfs: list(l.v.sysfs)[0] ?? '',
		trigger: list(l.v.trigger)[0] ?? '',
		detail: [l.v.dev && `dev ${list(l.v.dev)[0]}`, l.v.mode && `mode ${list(l.v.mode).join('+')}`]
			.filter(Boolean)
			.join(', ')
	}));
}

export async function admin() {
	const [db, ui, keys] = await Promise.all([
		uci('dropbear'),
		uci('uhttpd'),
		call<{ data: string }>('file', 'read', { path: '/etc/dropbear/authorized_keys' }).catch(
			() => null
		)
	]);
	const d = ofType(db, 'dropbear')[0]?.v ?? {};
	const u = ofType(ui, 'uhttpd')[0]?.v ?? {};
	return {
		keys: keys ? keys.data : null,
		dropbear: {
			id: ofType(db, 'dropbear')[0]?.name ?? '',
			port: list(d.Port)[0] ?? '22',
			passwordAuth: isOn(d.PasswordAuth, true),
			rootPasswordAuth: isOn(d.RootPasswordAuth, true),
			interface: list(d.Interface).join(' ')
		},
		ssh: [
			['Port', list(d.Port).join(', ')],
			['Password login', isOn(d.PasswordAuth, true) ? 'on' : 'off'],
			['Root password login', isOn(d.RootPasswordAuth, true) ? 'on' : 'off'],
			['Listens on', list(d.Interface).join(', ') || 'all interfaces'],
			[
				'Allowed SSH keys',
				keys ? String(keys.data.split('\n').filter((l) => l.trim()).length) : 'n/a'
			]
		] as [string, string][],
		web: [
			['HTTPS', list(u.listen_https).join(', ')],
			['HTTP', list(u.listen_http).join(', ')],
			['Redirect HTTP to HTTPS', isOn(u.redirect_https) ? 'yes' : 'no']
		] as [string, string][]
	};
}

export type Usage = { mac: string; ip: string; rx: number; tx: number };
/** nlbwmon totals per device. Needs the file-exec ACL, so null until nyx.json is installed. */
export async function bandwidth(): Promise<Usage[] | null> {
	const r = await call<{ code: number; stdout?: string }>('file', 'exec', {
		command: '/usr/sbin/nlbw',
		params: ['-c', 'json', '-g', 'mac,ip']
	}).catch(() => null);
	if (!r?.stdout) return null;
	try {
		const j = JSON.parse(r.stdout) as { columns: string[]; data: (string | number)[][] };
		const col = (n: string) => j.columns.indexOf(n);
		return j.data
			.map((row) => ({
				mac: String(row[col('mac')]),
				ip: String(row[col('ip')]),
				rx: Number(row[col('rx_bytes')]),
				tx: Number(row[col('tx_bytes')])
			}))
			.sort((a, b) => b.rx + b.tx - (a.rx + a.tx));
	} catch {
		return null;
	}
}
