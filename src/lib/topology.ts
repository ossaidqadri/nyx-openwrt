export type TopoNode = {
	id: string;
	kind: 'internet' | 'router' | 'band' | 'wired' | 'device';
	label: string;
	detail?: string;
	children: TopoNode[];
};

export type TopoInput = {
	/** The up interface holding the default route, null when the internet is down. */
	uplink: { name: string; ip?: string } | null;
	routerName: string;
	radios: { ssid: string; band: string; mode: 'AP' | 'Uplink' }[];
	devices: { mac: string; name: string; ip: string; band?: string; signal?: number }[];
};

const device = (d: TopoInput['devices'][number]): TopoNode => ({
	id: d.mac,
	kind: 'device',
	label: d.name || 'Unknown device',
	detail: [d.ip, d.signal ? `${d.signal} dBm` : ''].filter(Boolean).join(', '),
	children: []
});

/**
 * Internet, then the router, then one node per Wi-Fi band that has a network, then the wired devices.
 * Devices sit under the band they are associated on; the rest are shown as wired.
 */
export function buildTopology(i: TopoInput): TopoNode {
	const bands = [...new Set(i.radios.filter((r) => r.mode === 'AP').map((r) => r.band))].filter(
		Boolean
	);
	// A device on a band with no listed network still has to appear somewhere.
	for (const d of i.devices) if (d.band && !bands.includes(d.band)) bands.push(d.band);
	const wifi: TopoNode[] = bands.map((b) => ({
		id: `band-${b}`,
		kind: 'band',
		label: b,
		detail: i.radios
			.filter((r) => r.mode === 'AP' && r.band === b)
			.map((r) => r.ssid)
			.filter(Boolean)
			.join(', '),
		children: i.devices.filter((d) => d.band === b).map(device)
	}));
	const wired = i.devices.filter((d) => !d.band);
	const viaWifi = i.radios.find((r) => r.mode === 'Uplink');
	return {
		id: 'internet',
		kind: 'internet',
		label: i.uplink ? 'Internet' : 'Internet (not connected)',
		detail: i.uplink
			? [viaWifi && i.uplink.name === 'wwan' ? `through Wi-Fi ${viaWifi.ssid}` : '', i.uplink.ip]
					.filter(Boolean)
					.join(', ')
			: undefined,
		children: [
			{
				id: 'router',
				kind: 'router',
				label: i.routerName || 'Router',
				children: [
					...wifi,
					...(wired.length
						? [
								{
									id: 'wired',
									kind: 'wired' as const,
									label: 'Wired or not on Wi-Fi',
									children: wired.map(device)
								}
							]
						: [])
				]
			}
		]
	};
}

export const countDevices = (n: TopoNode): number =>
	(n.kind === 'device' ? 1 : 0) + n.children.reduce((a, c) => a + countDevices(c), 0);
