import { type Device, devices, services } from './api';
import { call } from './ubus.svelte';
import { uci } from './uci';

// meshkeeper rewrites this file every 5 s. /var is a symlink to /tmp and rpcd matches the real path.
const MESH_FILE = '/tmp/run/meshkeeper/mesh.json';

type Agent = {
	online: boolean;
	ifaces: string[];
	clients: { mac: string; rssi?: number | null; down_mbps?: number; up_mbps?: number }[];
};
export type MeshClient = { mac: string; name: string; on: string; signal?: number; speed: string };
export type Mesh = {
	installed: boolean;
	running: boolean;
	enabled: boolean;
	satellites: { name: string; online: boolean; link?: number; macs: string[] }[];
	clients: MeshClient[];
	autoWps: boolean;
	steering: string;
};

/** `known` skips a second Wi-Fi client read when the caller already has the device list. */
export async function mesh(known?: Device[]): Promise<Mesh> {
	const [svc, file, conf, devs] = await Promise.all([
		services(),
		call<{ data: string }>('file', 'read', { path: MESH_FILE }).catch(() => null),
		uci('meshkeeper').catch(() => []),
		known ?? devices().catch(() => [])
	]);
	const s = svc.find((x) => x.name === 'meshkeeper');
	let agents: Agent[] = [];
	try {
		agents = JSON.parse(file?.data || '{}').agents ?? [];
	} catch {}
	const backhaul = new Set(agents.flatMap((a) => a.ifaces.map((m) => m.toLowerCase())));
	const name = (mac: string) => devs.find((d) => d.mac === mac.toLowerCase())?.name || mac;
	const label = (i: number) => (agents.length > 1 ? `Satellite ${i + 1}` : 'Satellite');
	const main = conf.find((c) => c.type === 'controller')?.v;
	return {
		installed: !!s,
		running: s?.running ?? false,
		enabled: s?.enabled ?? false,
		satellites: agents.map((a, i) => ({
			name: label(i),
			online: a.online,
			macs: a.ifaces.map((m) => m.toLowerCase()),
			link: devs.find(
				(d) => backhaul.has(d.mac) && a.ifaces.map((m) => m.toLowerCase()).includes(d.mac)
			)?.signal
		})),
		clients: [
			// A satellite's own backhaul link shows up as a main router client; skip it.
			...devs
				.filter((d) => d.signal !== undefined && !backhaul.has(d.mac))
				.map((d) => ({
					mac: d.mac,
					name: d.name || d.mac,
					on: 'Main router',
					signal: d.signal,
					speed: `${Math.round((d.tx ?? 0) / 1000)} / ${Math.round((d.rx ?? 0) / 1000)} Mbit/s`
				})),
			// Offline satellites report stale clients, so skip them.
			...agents.flatMap((a, i) =>
				a.online
					? a.clients.map((c) => ({
							mac: c.mac.toLowerCase(),
							name: name(c.mac),
							on: label(i),
							signal: c.rssi ?? undefined,
							speed: c.rssi == null ? '-' : `${c.down_mbps} / ${c.up_mbps} Mbit/s`
						}))
					: []
			)
		],
		autoWps: String(main?.auto_wps ?? '1') === '1',
		steering: String(main?.steering ?? '0')
	};
}
