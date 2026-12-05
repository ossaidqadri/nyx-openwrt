import { inCidr } from './topology';
import { list, ofType, type Section } from './uci-values';

/** Every section Nyx adds for the guest network has a fixed name, so removal finds them again. */
export const GUEST = 'guest';
export type GuestOp =
	| {
			op: 'add';
			config: string;
			type: string;
			name: string;
			values: Record<string, string | string[]>;
	  }
	| { op: 'set'; config: string; name: string; values: Record<string, string | string[]> }
	| { op: 'delete'; config: string; name: string };

/** The first 192.168.N.1 (N from 2) that no interface uses yet. */
export function freeSubnet(used: string[]): string | null {
	for (let n = 2; n < 255; n++) {
		const ip = `192.168.${n}.1`;
		if (!used.some((c) => inCidr(ip, c.includes('/') ? c : `${c}/24`))) return ip;
	}
	return null;
}

export type GuestInput = {
	network: Section[];
	firewall: Section[];
	radios: string[];
	ssid: string;
	key: string;
	/** Addresses the router holds right now (`10.0.0.5/24`), DHCP uplinks included: uci has none for those. */
	live: string[];
};

/**
 * A Wi-Fi-only guest network: its own bridge and subnet, a firewall zone that reaches the internet and
 * nothing else on the router except DHCP and DNS, and clients that cannot see each other.
 */
export function guestPlan(i: GuestInput): GuestOp[] {
	const used = ofType(i.network, 'interface')
		.flatMap((s) => {
			const ip = list(s.v.ipaddr)[0];
			return ip ? [ip.includes('/') ? ip : `${ip}/24`] : [];
		})
		.concat(i.live);
	const ip = freeSubnet(used);
	if (!ip) throw new Error('No free 192.168.x.0/24 subnet');
	const zones = ofType(i.firewall, 'zone');
	const wan = zones.find((z) => z.v.name === 'wan');
	const existing = zones.find((z) => z.v.name === GUEST);
	const ops: GuestOp[] = [
		{
			op: 'add',
			config: 'network',
			type: 'device',
			name: 'guest_dev',
			values: { type: 'bridge', name: 'br-guest', bridge_empty: '1' }
		},
		{
			op: 'add',
			config: 'network',
			type: 'interface',
			name: GUEST,
			values: { proto: 'static', device: 'br-guest', ipaddr: ip, netmask: '255.255.255.0' }
		},
		{
			op: 'add',
			config: 'dhcp',
			type: 'dhcp',
			name: GUEST,
			values: { interface: GUEST, start: '100', limit: '150', leasetime: '1h' }
		},
		...i.radios.map(
			(r): GuestOp => ({
				op: 'add',
				config: 'wireless',
				type: 'wifi-iface',
				name: `guest_${r}`,
				values: {
					device: r,
					mode: 'ap',
					network: GUEST,
					ssid: i.ssid,
					encryption: 'sae-mixed',
					key: i.key,
					isolate: '1'
				}
			})
		)
	];
	if (existing) {
		// A zone that was already there may let guests in: make it internet-only like a new one.
		ops.push({
			op: 'set',
			config: 'firewall',
			name: existing.name,
			values: {
				network: [...new Set([...list(existing.v.network), GUEST])],
				input: 'REJECT',
				forward: 'REJECT'
			}
		});
		for (const f of ofType(i.firewall, 'forwarding').filter(
			(f) => f.v.src === GUEST && f.v.dest !== 'wan'
		))
			ops.push({ op: 'delete', config: 'firewall', name: f.name });
	} else
		ops.push({
			op: 'add',
			config: 'firewall',
			type: 'zone',
			name: 'guest_zone',
			values: {
				name: GUEST,
				network: [GUEST],
				input: 'REJECT',
				output: 'ACCEPT',
				forward: 'REJECT'
			}
		});
	if (wan && !ofType(i.firewall, 'forwarding').some((f) => f.v.src === GUEST && f.v.dest === 'wan'))
		ops.push({
			op: 'add',
			config: 'firewall',
			type: 'forwarding',
			name: 'guest_wan',
			values: { src: GUEST, dest: 'wan' }
		});
	ops.push(
		{
			op: 'add',
			config: 'firewall',
			type: 'rule',
			name: 'guest_dns',
			values: {
				name: 'Allow-Guest-DNS',
				src: GUEST,
				dest_port: '53',
				proto: ['tcp', 'udp'],
				target: 'ACCEPT'
			}
		},
		{
			op: 'add',
			config: 'firewall',
			type: 'rule',
			name: 'guest_dhcp',
			values: {
				name: 'Allow-Guest-DHCP',
				src: GUEST,
				dest_port: '67',
				proto: 'udp',
				family: 'ipv4',
				target: 'ACCEPT'
			}
		}
	);
	return ops;
}

/** Sections to delete to take the guest network away again: only the ones Nyx named. */
export const guestSections = (radios: string[]): [string, string][] => [
	['network', 'guest_dev'],
	['network', GUEST],
	['dhcp', GUEST],
	...radios.map((r): [string, string] => ['wireless', `guest_${r}`]),
	['firewall', 'guest_zone'],
	['firewall', 'guest_wan'],
	['firewall', 'guest_dns'],
	['firewall', 'guest_dhcp']
];
