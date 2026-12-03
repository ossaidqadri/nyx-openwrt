import { bandOf, type WIface, wireless } from './api';
import { interfaces } from './network';
import { tag } from './raw.svelte';
import { list, ofType, uci } from './uci';

/**
 * Plain names for the router's interfaces and devices, worked out from the router's own firewall zones, Wi-Fi
 * config and interface list. Nothing here knows a board: an interface keeps its raw name when no role fits.
 */
export const names = $state<{ net: Record<string, string>; dev: Record<string, string> }>({
	net: {},
	dev: {}
});

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function loadNames() {
	const [fw, wl, ifs, wif] = (await Promise.all([
		uci('firewall'),
		uci('wireless'),
		interfaces(),
		wireless()
	]).catch(() => null)) ?? [[], [], [], [] as WIface[]];
	const zoneOf = new Map<string, string>();
	for (const z of ofType(fw, 'zone'))
		for (const n of list(z.v.network)) zoneOf.set(n, String(z.v.name));
	const uplinks = new Set(
		ofType(wl, 'wifi-iface')
			.filter((s) => s.v.mode === 'sta')
			.flatMap((s) => list(s.v.network))
	);

	const net: Record<string, string> = {};
	const dev: Record<string, string> = {};
	for (const i of ifs) {
		const zone = zoneOf.get(i.name);
		net[i.name] =
			i.name === 'loopback'
				? 'Loopback'
				: uplinks.has(i.name)
					? 'Wi-Fi uplink'
					: zone === 'wan'
						? i.proto === 'pppoe'
							? 'Internet (PPPoE)'
							: i.proto === 'dhcpv6'
								? 'Internet (IPv6)'
								: 'Internet'
						: zone === 'lan'
							? 'Home network'
							: /^zt/.test(i.name)
								? 'ZeroTier'
								: zone
									? cap(zone)
									: i.name;
		if (i.device) dev[i.device] = net[i.name] ?? i.device;
	}
	// Wi-Fi radios: say which network and band, never which phy number.
	for (const w of wif) {
		const ssid = w.iwinfo?.ssid;
		const band = bandOf(w);
		const sta = w.config.mode === 'sta';
		dev[w.ifname] =
			`${sta ? 'Wi-Fi uplink' : 'Wi-Fi'}${ssid ? ` "${ssid}"` : ''}${band ? ` · ${band}` : ''}`;
	}
	names.net = net;
	names.dev = dev;
}

/** Plain name of a network interface (uci name such as `wan`), or its raw name. Raw is appended when "raw values" is on. */
export const netName = (name: string) => tag(names.net[name] ?? name, name);
/** Plain name of a device (`br-lan`, `eth0.2`, `phy1-sta0`). */
export function devName(device: string) {
	const plain =
		names.dev[device] ??
		(/^eth\d+\.(\d+)$/.test(device)
			? `Ethernet, VLAN ${/\.(\d+)$/.exec(device)?.[1]}`
			: /^eth\d+$/.test(device)
				? 'Ethernet port'
				: device);
	return tag(plain, device);
}
/** `Internet` for `wan`, with the device in muted text when raw values are on, as one plain string for charts and selects. */
export const netWithDevice = (name: string, device?: string) => {
	const plain = names.net[name] ?? name;
	return tag(plain, device ? `${name}, ${device}` : name);
};
