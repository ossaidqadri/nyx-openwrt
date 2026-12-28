import { classifyWan, type WanKind } from './connection';

export type Quality = 'great' | 'good' | 'weak';
/** Signal in dBm to a plain word: -60 and up streams anything, below -70 drops and slows. */
export const quality = (dbm: number): Quality =>
	dbm >= -60 ? 'great' : dbm >= -70 ? 'good' : 'weak';

export type MapDevice = {
	mac: string;
	name: string;
	ip: string;
	signal?: number;
	/** Link rates in kbit/s, router to device and back. */
	rx?: number;
	tx?: number;
	quality?: Quality;
	/** Router LAN port it was last seen on, when the switch reports it. */
	port?: string;
};
export type MapBand = { band: string; channel?: number; ssids: string[]; devices: MapDevice[] };
export type MapWired = { network: string; devices: MapDevice[] };
export type MapSatellite = { name: string; online: boolean; link?: number; devices: MapDevice[] };
/** A plain access point or extender on a cable: the router can't see into its Wi-Fi, only what its port carries. */
export type MapAccessPoint = {
	mac: string;
	name: string;
	ip: string;
	port?: string;
	/** Seen on the access point's port. */
	devices: MapDevice[];
	/** Port not seen, only when it is the only access point: its Wi-Fi or a cable, the router can't tell. */
	unsure: MapDevice[];
};

export type NetworkMap = {
	internet: {
		/** The line is connected; `online` also needs something beyond it to answer. */
		up: boolean;
		online: boolean;
		via: string;
		address?: string;
		kind: WanKind;
		/** Set when the router reaches the internet by joining another Wi-Fi. */
		wifi?: { ssid: string; signal?: number };
	};
	router: { name: string; model: string; firmware: string; uptime?: number; memPct?: number };
	bands: MapBand[];
	wired: MapWired[];
	satellites: MapSatellite[];
	accessPoints: MapAccessPoint[];
	total: number;
};

export type MapInput = {
	uplink: { name: string; proto?: string; ip?: string; device?: string } | null;
	/** The router's own check failed: the line is up but nothing beyond it answers. */
	noInternet?: boolean;
	router: NetworkMap['router'];
	radios: {
		dev?: string;
		ssid: string;
		band: string;
		mode: 'AP' | 'Uplink';
		channel?: number;
		signal?: number;
	}[];
	devices: {
		mac: string;
		name: string;
		ip: string;
		band?: string;
		signal?: number;
		rx?: number;
		tx?: number;
	}[];
	/** The router's own networks, `lan` = 192.168.1.1/24, to group devices that are not on its Wi-Fi. */
	networks: { name: string; cidr: string }[];
	satellites: { name: string; online: boolean; link?: number; macs: string[] }[];
	/** Devices a satellite reports, by satellite name. */
	satelliteDevices: { mac: string; name: string; on: string; signal?: number }[];
	/** Devices the owner marked as access points (fixed addresses with `nyx_ap`). */
	accessPoints?: { mac: string; name: string; ip: string }[];
	/** LAN port by lowercase MAC from the switch's address table; partial, so a missing MAC means unknown. */
	ports?: Map<string, string>;
};

const PROTO: Record<string, string> = {
	pppoe: 'PPPoE',
	dhcp: 'cable',
	static: 'fixed address',
	dhcpv6: 'cable (IPv6)'
};

const toNum = (ip: string) => ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
export function inCidr(ip: string, cidr: string): boolean {
	const [base, bits] = cidr.split('/');
	if (!ip || !base) return false;
	const size = 2 ** (32 - Number(bits ?? 32));
	return Math.floor(toNum(ip) / size) === Math.floor(toNum(base) / size);
}

const byName = (a: MapDevice, b: MapDevice) =>
	(a.name || a.mac).localeCompare(b.name || b.mac, undefined, { sensitivity: 'base' });

const mapDevice = (d: MapInput['devices'][number]): MapDevice => ({
	mac: d.mac,
	name: d.name,
	ip: d.ip,
	signal: d.signal,
	rx: d.rx,
	tx: d.tx,
	quality: d.signal === undefined ? undefined : quality(d.signal)
});

/** Internet, router, then Wi-Fi bands, wired networks and mesh satellites with their devices. */
export function buildMap(i: MapInput): NetworkMap {
	const backhaul = new Set(i.satellites.flatMap((s) => s.macs.map((m) => m.toLowerCase())));
	const sats = new Set(i.satellites.map((s) => s.name));
	// A satellite's clients get their lease from this router too; show them under the satellite only.
	const onSatellite = new Map(
		i.satelliteDevices.filter((d) => sats.has(d.on)).map((d) => [d.mac.toLowerCase(), d])
	);
	const lease = new Map(i.devices.map((d) => [d.mac.toLowerCase(), d]));
	const apMacs = new Set((i.accessPoints ?? []).map((a) => a.mac.toLowerCase()));
	const portOf = (mac: string) => i.ports?.get(mac.toLowerCase());
	const devs = i.devices.filter(
		(d) =>
			!backhaul.has(d.mac.toLowerCase()) &&
			!apMacs.has(d.mac.toLowerCase()) &&
			(d.band || !onSatellite.has(d.mac.toLowerCase()))
	);
	const aps = i.radios.filter((r) => r.mode === 'AP');

	const bandNames = [
		...new Set([...aps.map((r) => r.band), ...devs.map((d) => d.band ?? '')])
	].filter(Boolean);
	// 2.4 GHz first, the way the radios are usually listed.
	bandNames.sort();
	const bands = bandNames.map((band) => {
		const own = aps.filter((r) => r.band === band);
		return {
			band,
			channel: own.find((r) => r.channel)?.channel,
			ssids: [...new Set(own.map((r) => r.ssid).filter(Boolean))],
			devices: devs
				.filter((d) => d.band === band)
				.map(mapDevice)
				.sort(byName)
		};
	});

	const uplinkName = i.uplink?.name;
	const nets = i.networks.filter((n) => n.name !== uplinkName);
	const netOf = (ip: string) => nets.find((n) => inCidr(ip, n.cidr))?.name ?? '';
	const accessPoints: MapAccessPoint[] = (i.accessPoints ?? []).map((a) => ({
		mac: a.mac.toLowerCase(),
		name: a.name,
		ip: a.ip,
		port: portOf(a.mac),
		devices: [],
		unsure: []
	}));
	const apOnPort = new Map(accessPoints.filter((a) => a.port).map((a) => [a.port, a]));
	// A seen port always wins. With a single access point, a device on its network whose port wasn't seen is
	// shown under it as unconfirmed; with several, there is no telling which, so it stays with cable.
	const only = accessPoints.length === 1 ? accessPoints[0] : undefined;
	const groups = new Map<string, MapDevice[]>();
	for (const d of devs.filter((x) => !x.band)) {
		const md = { ...mapDevice(d), port: portOf(d.mac) };
		const net = netOf(d.ip);
		const ap = md.port ? apOnPort.get(md.port) : undefined;
		if (ap) ap.devices.push(md);
		else if (!md.port && only && net && net === netOf(only.ip)) only.unsure.push(md);
		else groups.set(net, [...(groups.get(net) ?? []), md]);
	}
	for (const a of accessPoints) {
		a.devices.sort(byName);
		a.unsure.sort(byName);
	}
	const wired = [...groups]
		.map(([network, ds]) => ({ network, devices: ds.sort(byName) }))
		.sort((a, b) =>
			a.network === 'lan' || b.network === ''
				? -1
				: b.network === 'lan' || a.network === ''
					? 1
					: a.network.localeCompare(b.network)
		);

	const satellites = i.satellites.map((s) => ({
		name: s.name,
		online: s.online,
		link: s.link,
		devices: s.online
			? i.satelliteDevices
					.filter((d) => d.on === s.name)
					.map((d) => ({
						mac: d.mac.toLowerCase(),
						name: d.name,
						ip: lease.get(d.mac.toLowerCase())?.ip ?? '',
						signal: d.signal,
						quality: d.signal === undefined ? undefined : quality(d.signal)
					}))
					.sort(byName)
			: []
	}));

	const sta = i.radios.find((r) => r.mode === 'Uplink');
	const viaWifi = !!sta?.dev && i.uplink?.device === sta.dev;
	return {
		internet: {
			up: !!i.uplink,
			online: !!i.uplink && !i.noInternet,
			via: !i.uplink
				? 'not connected'
				: viaWifi
					? 'Wi-Fi'
					: (PROTO[i.uplink.proto ?? ''] ?? i.uplink.proto ?? i.uplink.name),
			address: i.uplink?.ip,
			kind: classifyWan(i.uplink?.ip),
			wifi: viaWifi && sta ? { ssid: sta.ssid, signal: sta.signal } : undefined
		},
		router: i.router,
		bands,
		wired,
		satellites,
		accessPoints,
		total:
			bands.reduce((n, b) => n + b.devices.length, 0) +
			wired.reduce((n, w) => n + w.devices.length, 0) +
			satellites.reduce((n, s) => n + s.devices.length, 0) +
			accessPoints.reduce((n, a) => n + a.devices.length + a.unsure.length, 0)
	};
}
