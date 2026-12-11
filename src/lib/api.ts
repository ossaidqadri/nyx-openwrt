import { lanPorts, parseArl } from './switch-ports';
import { call } from './ubus.svelte';

export type SysInfo = {
	uptime: number;
	/** Epoch seconds shifted by the router's timezone: read with UTC getters it is the router's wall clock. */
	localtime?: number;
	load: [number, number, number];
	memory: { total: number; available: number };
	root: { total: number; used: number; free: number };
	tmp: { total: number; used: number; free: number };
};
export type Board = {
	hostname: string;
	model: string;
	board_name?: string;
	system?: string;
	kernel?: string;
	release: { description: string; target?: string };
};
export type Iface = {
	up: boolean;
	uptime?: number;
	l3_device?: string;
	'ipv4-address'?: { address: string }[];
	route?: { mask: number; nexthop?: string }[];
};
type ExecResult = { code: number; stdout?: string };

export const sysInfo = () => call<SysInfo>('system', 'info');
export const board = () => call<Board>('system', 'board');

/** The up interface that carries the default route (the internet uplink), whatever its name. */
export async function uplink(): Promise<(Iface & { name: string }) | null> {
	// `dump` is allowed for every session; per-interface `status` is not.
	const { interface: all } = await call<{ interface: (Iface & { interface: string })[] }>(
		'network.interface',
		'dump'
	);
	const s = all.find((i) => i.up && i.route?.some((r) => r.mask === 0));
	return s ? { ...s, name: s.interface } : null;
}

/** null means the call or its ACL is not available, shown as "n/a". */
export async function exec(command: string, params: string[]): Promise<ExecResult | null> {
	return call<ExecResult>('file', 'exec', { command, params }).catch(() => null);
}

export type ZtNetwork = { id: string; name?: string; status: string; assignedAddresses?: string[] };
export async function zerotier(): Promise<ZtNetwork[] | null> {
	const r = await exec('/usr/bin/zerotier-cli', ['-j', 'listnetworks']);
	if (!r?.stdout) return null;
	try {
		return JSON.parse(r.stdout);
	} catch {
		return null;
	}
}

export type WIface = {
	ifname: string;
	section: string;
	config: {
		mode?: string;
		encryption?: string;
		key?: string;
		hidden?: string;
		multi_ap?: number | string;
	};
	iwinfo?: { ssid?: string; channel?: number; frequency?: number; signal?: number };
};
export type Band = '5 GHz' | '2.4 GHz' | '';
/** shortcut: 6 GHz channels reuse numbers 1-233, so Wi-Fi 6E would read as 5 GHz when frequency is missing. */
export const bandOf = (i: WIface): Band => {
	const f = i.iwinfo?.frequency;
	if (f) return f >= 5000 ? '5 GHz' : '2.4 GHz';
	const c = i.iwinfo?.channel;
	return c === undefined ? '' : c > 14 ? '5 GHz' : '2.4 GHz';
};
/** Every wireless interface with config and live info (iwinfo.devices is not allowed for LuCI sessions). */
export const wireless = async (): Promise<WIface[]> =>
	Object.values(
		await call<Record<string, { interfaces: WIface[] }>>('luci-rpc', 'getWirelessDevices')
	).flatMap((r) => r.interfaces);

export type Device = {
	mac: string;
	name: string;
	ip: string;
	band?: Band;
	signal?: number;
	rx?: number;
	tx?: number;
};
type Lease = { hostname?: string; ipaddr: string; macaddr: string };
type Assoc = { mac: string; signal: number; rx: { rate: number }; tx: { rate: number } };

export async function devices(): Promise<Device[]> {
	const [leases, rawHints, ifaces] = await Promise.all([
		call<{ dhcp_leases: Lease[] }>('luci-rpc', 'getDHCPLeases', { family: 4 }),
		call<Record<string, { name?: string }>>('luci-rpc', 'getHostHints'),
		wireless()
	]);
	// rpcd keys hints by upper-case MAC; everything here is lower case.
	const hints = Object.fromEntries(Object.entries(rawHints).map(([k, v]) => [k.toLowerCase(), v]));
	const byMac = new Map<string, Device>();
	for (const l of leases.dhcp_leases ?? []) {
		const mac = l.macaddr.toLowerCase();
		byMac.set(mac, { mac, name: l.hostname || hints[mac]?.name || '', ip: l.ipaddr });
	}
	const aps = ifaces.filter((i) => i.config.mode === 'ap');
	const assoc = await Promise.all(
		aps.map(async (d) => ({
			d,
			r: await call<{ results: Assoc[] }>('iwinfo', 'assoclist', { device: d.ifname })
		}))
	);
	for (const { d, r } of assoc) {
		for (const a of r.results) {
			const mac = a.mac.toLowerCase();
			const dev = byMac.get(mac) ?? { mac, name: hints[mac]?.name ?? '', ip: '' };
			byMac.set(mac, {
				...dev,
				band: bandOf(d) || undefined,
				signal: a.signal,
				rx: a.rx.rate,
				tx: a.tx.rate
			});
		}
	}
	return [...byMac.values()].sort((a, b) => a.ip.localeCompare(b.ip, undefined, { numeric: true }));
}

export type Radio = {
	dev: string;
	section: string;
	ssid: string;
	band: Band;
	mode: 'AP' | 'Uplink';
	channel?: number;
	encryption: string;
	clients?: number;
	signal?: number;
	key?: string;
	hidden?: boolean;
};
export async function radios(): Promise<Radio[]> {
	const ifaces = (await wireless()).filter((i) => String(i.config.multi_ap) !== '1'); // hide mesh backhaul BSS
	return Promise.all(
		ifaces.map(async (i): Promise<Radio> => {
			const uplink = i.config.mode === 'sta';
			const clients = uplink
				? undefined
				: (await call<{ results: unknown[] }>('iwinfo', 'assoclist', { device: i.ifname })).results
						.length;
			return {
				dev: i.ifname,
				section: i.section,
				ssid: i.iwinfo?.ssid ?? '',
				band: bandOf(i),
				mode: uplink ? 'Uplink' : 'AP',
				channel: i.iwinfo?.channel,
				encryption: i.config.encryption ?? 'none',
				clients,
				signal: uplink ? i.iwinfo?.signal : undefined,
				key: i.config.key,
				hidden: i.config.hidden === '1'
			};
		})
	);
}

export type InitScript = {
	name: string;
	start: number | null;
	enabled: boolean;
	running: boolean | null;
};
type Rc = Record<string, { start?: number; enabled: boolean; running?: boolean }>;

/** Every init script, in boot order. Nothing is hardcoded, so it fits any OpenWrt setup. */
export async function services(): Promise<InitScript[]> {
	return Object.entries(await call<Rc>('rc', 'list'))
		.map(([name, r]) => ({
			name,
			start: r.start ?? null,
			enabled: r.enabled,
			running: r.running ?? null
		}))
		.sort((a, b) => (a.start ?? 999) - (b.start ?? 999) || a.name.localeCompare(b.name));
}

/**
 * The LAN port each device was last seen on, by MAC, read from the switch chip's address table. Partial by nature:
 * the driver lists at most 100 entries (a busy WAN side can fill most of them), so a missing MAC means unknown,
 * never "not cabled". null on routers without swconfig (DSA targets) or without the ACL.
 */
export async function switchPorts(): Promise<Map<string, string> | null> {
	const raw = await call<{ data: string }>('file', 'read', { path: '/etc/board.json' }).catch(
		() => null
	);
	let sw: ReturnType<typeof lanPorts> = [];
	try {
		sw = lanPorts(JSON.parse(raw?.data || '{}')).filter((s) => s.labels.size);
	} catch {}
	if (!sw.length) return null;
	const out = new Map<string, string>();
	for (const s of sw) {
		const r = await exec('/sbin/swconfig', ['dev', s.name, 'get', 'arl_table']);
		if (!r?.stdout) continue;
		// CPU and WAN ports are not in `labels`, so the router's own Wi-Fi clients and the ISP side drop out here.
		for (const [mac, port] of parseArl(r.stdout)) {
			const label = s.labels.get(port);
			if (label) out.set(mac, label);
		}
	}
	return out;
}
