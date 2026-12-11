import { call } from './ubus.svelte';
import { isOn, list, ofType, type Section, uci } from './uci';

type Route = { target: string; mask: number; nexthop?: string; source?: string; metric?: number };
type RawIface = {
	interface: string;
	proto: string;
	up: boolean;
	uptime?: number;
	device?: string;
	l3_device?: string;
	'ipv4-address'?: { address: string; mask: number }[];
	'ipv6-address'?: { address: string; mask: number }[];
	'dns-server'?: string[];
	route?: Route[];
};

const dump = async () =>
	(await call<{ interface: RawIface[] }>('network.interface', 'dump')).interface.filter(
		(i) => i.interface !== 'loopback'
	);

export type NetIface = {
	name: string;
	proto: string;
	up: boolean;
	uptime?: number;
	device?: string;
	ipv4: string[];
	ipv6: string[];
	dns: string[];
	gateway?: string;
	rx?: number;
	tx?: number;
};

export async function interfaces(): Promise<NetIface[]> {
	return Promise.all(
		(await dump()).map(async (i) => {
			const st = i.l3_device
				? await call<{ statistics?: { rx_bytes: number; tx_bytes: number } }>(
						'network.device',
						'status',
						{ name: i.l3_device }
					).catch(() => null)
				: null;
			return {
				name: i.interface,
				proto: i.proto,
				up: i.up,
				uptime: i.uptime,
				device: i.l3_device ?? i.device,
				ipv4: (i['ipv4-address'] ?? []).map((a) => `${a.address}/${a.mask}`),
				ipv6: (i['ipv6-address'] ?? []).map((a) => `${a.address}/${a.mask}`),
				dns: i['dns-server'] ?? [],
				gateway: i.route?.find((r) => r.mask === 0)?.nexthop,
				rx: st?.statistics?.rx_bytes,
				tx: st?.statistics?.tx_bytes
			};
		})
	);
}

/** Every IPv4 address the router itself holds, whatever the interfaces are called. */
export const ownAddresses = async () =>
	new Set((await dump()).flatMap((i) => (i['ipv4-address'] ?? []).map((a) => a.address)));

export type RouteRow = { iface: string; target: string; via: string; source: string };
export async function routes(): Promise<RouteRow[]> {
	return (await dump()).flatMap((i) => [
		...(i['ipv4-address'] ?? []).map((a) => ({
			iface: i.interface,
			target: `${a.address}/${a.mask}`,
			via: 'connected',
			source: ''
		})),
		...(i.route ?? []).map((r) => ({
			iface: i.interface,
			target: `${r.target}/${r.mask}`,
			via: r.nexthop ?? '',
			source: r.source ?? ''
		}))
	]);
}

export type StaticRoute = {
	id: string;
	on: boolean;
	iface: string;
	target: string;
	gateway: string;
	metric: string;
};
/** Routes the user configured (uci network `route`), as opposed to the kernel's live table above. */
export async function staticRoutes(): Promise<StaticRoute[]> {
	return ofType(await uci('network'), 'route').map((r) => ({
		id: r.name,
		on: !isOn(r.v.disabled),
		iface: str(r.v.interface),
		target: str(r.v.netmask) ? `${str(r.v.target)}/${str(r.v.netmask)}` : str(r.v.target),
		gateway: str(r.v.gateway),
		metric: str(r.v.metric)
	}));
}

export type Firewall = {
	nat: NatRule[];
	defaults: Record<string, string>;
	zones: {
		id: string;
		name: string;
		input: string;
		output: string;
		forward: string;
		networks: string;
		masq: boolean;
	}[];
	forwardings: { src: string; dest: string }[];
	rules: {
		id: string;
		on: boolean;
		name: string;
		src: string;
		dest: string;
		proto: string;
		port: string;
		target: string;
	}[];
	redirects: {
		id: string;
		name: string;
		src: string;
		dest: string;
		port: string;
		to: string;
		on: boolean;
	}[];
};
const str = (x: string | string[] | undefined) => list(x).join(', ');
export async function firewall(): Promise<Firewall> {
	const s = await uci('firewall');
	return {
		nat: natFrom(s),
		defaults: Object.fromEntries(
			Object.entries(ofType(s, 'defaults')[0]?.v ?? {}).map(([k, v]) => [k, str(v)])
		),
		zones: ofType(s, 'zone').map((z) => ({
			id: z.name,
			name: str(z.v.name),
			input: str(z.v.input),
			output: str(z.v.output),
			forward: str(z.v.forward),
			networks: str(z.v.network),
			masq: isOn(z.v.masq)
		})),
		forwardings: ofType(s, 'forwarding').map((f) => ({ src: str(f.v.src), dest: str(f.v.dest) })),
		rules: ofType(s, 'rule').map((r) => ({
			id: r.name,
			on: isOn(r.v.enabled, true),
			name: str(r.v.name),
			src: str(r.v.src),
			dest: str(r.v.dest),
			proto: str(r.v.proto),
			port: str(r.v.dest_port),
			target: str(r.v.target)
		})),
		redirects: ofType(s, 'redirect').map((r) => ({
			id: r.name,
			on: isOn(r.v.enabled, true),
			name: str(r.v.name),
			src: str(r.v.src),
			dest: str(r.v.dest),
			port: str(r.v.src_dport),
			to: `${str(r.v.dest_ip)}:${str(r.v.dest_port)}`
		}))
	};
}

export type NatRule = {
	id: string;
	on: boolean;
	name: string;
	src: string;
	proto: string;
	srcIp: string;
	destIp: string;
	destPort: string;
	target: string;
	snatIp: string;
};
const natFrom = (s: Section[]): NatRule[] =>
	ofType(s, 'nat').map((r) => ({
		id: r.name,
		on: isOn(r.v.enabled, true),
		name: str(r.v.name),
		src: str(r.v.src),
		proto: str(r.v.proto),
		srcIp: str(r.v.src_ip),
		destIp: str(r.v.dest_ip),
		destPort: str(r.v.dest_port),
		target: str(r.v.target).toUpperCase() || 'MASQUERADE',
		snatIp: str(r.v.snat_ip)
	}));

export type IpSet = { id: string; name: string; family: string; match: string; entries: string };
export async function ipsets(): Promise<IpSet[]> {
	return ofType(await uci('firewall'), 'ipset').map((r) => ({
		id: r.name,
		name: str(r.v.name),
		family: str(r.v.family) || 'ipv4',
		match: str(r.v.match),
		entries: list(r.v.entry).join(' ')
	}));
}

export type DhcpCfg = {
	pools: { name: string; start: string; limit: string; leasetime: string; ignore: boolean }[];
	statics: { id: string; name: string; mac: string; ip: string; leasetime: string; ap: boolean }[];
	dnsmasq: [string, string][];
};
export async function dhcpConfig(): Promise<DhcpCfg> {
	const s = await uci('dhcp');
	// Managed by https-dns-proxy; hidden even with raw values on.
	const skip = new Set(['doh_backup_noresolv', 'doh_backup_server', 'doh_server']);
	return {
		pools: ofType(s, 'dhcp').map((p) => ({
			name: p.name,
			start: str(p.v.start),
			limit: str(p.v.limit),
			leasetime: str(p.v.leasetime),
			ignore: isOn(p.v.ignore)
		})),
		statics: ofType(s, 'host').map((h) => ({
			id: h.name,
			leasetime: str(h.v.leasetime),
			name: str(h.v.name),
			mac: str(h.v.mac),
			ip: str(h.v.ip),
			ap: isOn(h.v.nyx_ap)
		})),
		dnsmasq: Object.entries(ofType(s, 'dnsmasq')[0]?.v ?? {})
			.filter(([k]) => !skip.has(k))
			.map(([k, v]) => [k, str(v)])
	};
}

export type Doh = {
	running: boolean | null;
	version?: string;
	forceDns: boolean;
	mainId: string;
	instances: { id: string; resolver: string; port: string; bootstrap: string }[];
};
export async function doh(): Promise<Doh> {
	const [s, st] = await Promise.all([
		uci('https-dns-proxy'),
		call<Record<string, { running: boolean; version?: string }>>(
			'luci.https-dns-proxy',
			'getInitStatus',
			{ name: 'https-dns-proxy' }
		).catch(() => null)
	]);
	const mainSection = ofType(s, 'main')[0];
	const main = mainSection?.v ?? {};
	return {
		running: st?.['https-dns-proxy']?.running ?? null,
		version: st?.['https-dns-proxy']?.version,
		forceDns: isOn(main.force_dns),
		mainId: mainSection?.name ?? '',
		instances: ofType(s, 'https-dns-proxy').map((i) => ({
			id: i.name,
			resolver: str(i.v.resolver_url),
			port: str(i.v.listen_port),
			bootstrap: str(i.v.bootstrap_dns)
		}))
	};
}

export type { Section };

/** Whether a cable is plugged into the WAN port (null when it cannot be told). Read only; no probing. */
export async function wanCarrier(): Promise<boolean | null> {
	const wan = (await dump()).find((i) => i.interface === 'wan');
	const dev = wan?.l3_device ?? wan?.device;
	if (!dev) return null;
	const st = await call<{ carrier?: boolean }>('network.device', 'status', { name: dev }).catch(
		() => null
	);
	return st?.carrier ?? null;
}
