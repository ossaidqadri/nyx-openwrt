export type GraphDevice = { name: string; dev: string; uplink: boolean };

/** One entry per device: a line with IPv4 and IPv6 is two interfaces (wan, wan_6) on one device. */
export function graphDevices(
	ifaces: { name: string; up: boolean; device?: string; gateway?: string }[]
): GraphDevice[] {
	const byDev = new Map<string, GraphDevice>();
	for (const { name, up, device: dev, gateway } of ifaces)
		if (up && dev && !byDev.has(dev)) byDev.set(dev, { name, dev, uplink: !!gateway });
	return [...byDev.values()];
}
