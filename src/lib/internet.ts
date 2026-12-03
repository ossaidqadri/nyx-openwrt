import { uci } from './uci';
import { addSection, deleteOption, setOptions } from './uci-write';
import { ipv4, ipv4Cidr } from './validate';
import { ensureUplink } from './wifi-write';

export type WiredProto = 'dhcp' | 'pppoe' | 'static';
const keys: Record<WiredProto, string[]> = {
	dhcp: ['hostname'],
	pppoe: ['username', 'password'],
	static: ['ipaddr', 'netmask', 'gateway', 'dns']
};
/** Returns what is wrong with the entered wired settings, or null. */
export function wiredProblem(proto: WiredProto, v: Record<string, string>): string | null {
	const s = (k: string) => (v[k] ?? '').trim();
	if (proto === 'pppoe' && (!s('username') || !s('password')))
		return 'Enter the username and password from your provider';
	if (
		proto === 'static' &&
		(!ipv4Cidr.test(s('ipaddr')) || (s('gateway') && !ipv4.test(s('gateway'))))
	)
		return 'Check the address and gateway';
	if (s('macaddr') && !/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(s('macaddr')))
		return 'MAC address looks like aa:bb:cc:dd:ee:ff';
	return null;
}

const allKeys = [...new Set(Object.values(keys).flat())];

/** Cloned MAC lives on the device section of the WAN port (OpenWrt 25.12 ignores it on the interface). */
async function setMac(device: string, mac: string) {
	if (!mac) return;
	const dev = (await uci('network')).find((s) => s.type === 'device' && s.v.name === device);
	if (dev) await setOptions('network', dev.name, { macaddr: mac });
	else await addSection('network', 'device', { name: device, macaddr: mac });
}

/** Makes the wired port the internet connection and switches the Wi-Fi uplink off, so only one default route competes. */
export async function useWired(proto: WiredProto, v: Record<string, string>, mac: string) {
	const net = await uci('network');
	const wan = net.find((s) => s.name === 'wan');
	if (!wan) await addSection('network', 'interface', { proto, auto: '1' }, 'wan');
	else await setOptions('network', 'wan', { proto, auto: '1' });
	for (const k of allKeys) {
		const val = (v[k] ?? '').trim();
		if (keys[proto].includes(k) && val)
			await setOptions('network', 'wan', { [k]: k === 'dns' ? val.split(/\s+/) : val });
		else if (wan) await deleteOption('network', 'wan', k).catch(() => {});
	}
	await setMac(String(wan?.v.device ?? ''), mac.trim());
	if (net.some((s) => s.name === 'wwan')) await setOptions('network', 'wwan', { auto: '0' });
}

/** Makes the Wi-Fi client the internet connection and parks the wired WAN. */
export async function useWifiUplink() {
	await ensureUplink('wwan');
	await setOptions('network', 'wwan', { auto: '1' });
	if ((await uci('network')).some((s) => s.name === 'wan'))
		await setOptions('network', 'wan', { auto: '0' });
}
