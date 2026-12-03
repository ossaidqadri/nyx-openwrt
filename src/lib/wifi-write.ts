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
async function ensureUplink(name: string) {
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
