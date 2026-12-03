import { list, uci } from './uci';
import { addSection, setOptions } from './uci-write';

export type NewNetwork = {
	device: string;
	mode: 'ap' | 'sta';
	ssid: string;
	encryption: string;
	key: string;
	network: string;
	enabled: boolean;
};

/** A client uplink needs its own DHCP interface in the wan zone, or the router would treat it as LAN. */
export async function ensureUplink(name: string) {
	if (!(await uci('network')).some((s) => s.name === name))
		await addSection('network', 'interface', { proto: 'dhcp' }, name);
	const wan = (await uci('firewall')).find((s) => s.type === 'zone' && s.v.name === 'wan');
	if (wan && !list(wan.v.network).includes(name))
		await setOptions('firewall', wan.name, { network: [...list(wan.v.network), name] });
}

export async function addNetwork(n: NewNetwork) {
	const network = n.mode === 'sta' ? 'wwan' : n.network;
	if (n.mode === 'sta') await ensureUplink(network);
	return addSection('wireless', 'wifi-iface', {
		device: n.device,
		mode: n.mode,
		ssid: n.ssid,
		network,
		encryption: n.encryption,
		...(n.encryption === 'none' ? {} : { key: n.key }),
		...(n.enabled ? {} : { disabled: '1' })
	});
}

/** The radio that covers a scanned network's band: 2.4 GHz networks need the 2.4 GHz radio. */
export async function radioForBand(band: number): Promise<string> {
	const radios = (await uci('wireless')).filter((s) => s.type === 'wifi-device');
	const want = band >= 5 ? '5g' : '2g';
	return (radios.find((r) => String(r.v.band) === want) ?? radios[0])?.name ?? '';
}

/** Points the router's Wi-Fi uplink at a network: updates the existing client section or adds one. */
export async function setUplinkNetwork(n: {
	device: string;
	ssid: string;
	encryption: string;
	key: string;
}) {
	const stas = (await uci('wireless')).filter((s) => s.type === 'wifi-iface' && s.v.mode === 'sta');
	const sta = stas[0];
	await ensureUplink('wwan');
	// Only one upstream can be joined at a time: switching routers must not leave the old one competing for the radio.
	for (const old of stas.slice(1)) await setOptions('wireless', old.name, { disabled: '1' });
	if (!sta) return addNetwork({ ...n, mode: 'sta', network: 'wwan', enabled: true });
	await setOptions('wireless', sta.name, {
		device: n.device,
		ssid: n.ssid,
		encryption: n.encryption,
		network: 'wwan',
		disabled: '0',
		...(n.encryption === 'none' ? {} : { key: n.key })
	});
}
