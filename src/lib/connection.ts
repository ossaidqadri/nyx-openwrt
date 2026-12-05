/** Where the router's own internet address sits: tells a real public line from a shared or double-NAT one. */
export type WanKind = 'public' | 'cgnat' | 'private' | 'none';

const octets = (ip: string) => {
	const p = ip.split('.').map(Number);
	return p.length === 4 && p.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? p : null;
};

export function classifyWan(ip: string | undefined): WanKind {
	const o = ip ? octets(ip) : null;
	if (!o) return 'none';
	const [a = 0, b = 0] = o;
	if (a === 100 && b >= 64 && b <= 127) return 'cgnat'; // 100.64.0.0/10
	if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'private';
	return 'public';
}

export const wanNotice = (kind: WanKind) =>
	kind === 'cgnat'
		? {
				title: 'Your provider shares one public address between customers',
				text: 'Port forwards and remote access from outside will not reach this router. A relay service such as a VPN with a relay, or asking your provider for a public address, gets around it.'
			}
		: kind === 'private'
			? {
					title: 'Another router sits in front of this one',
					text: 'This router got a private address from it, so internet traffic is translated twice. Port forwards need the same forward on the router in front, or put that one in bridge mode.'
				}
			: null;

export type StepId = 'wifi' | 'link' | 'address' | 'gateway' | 'internet' | 'dns';
export type Step = { id: StepId; label: string; ok: boolean; detail?: string; advice?: string };

/** What to do when each step fails, in the order the check runs them. */
export const ADVICE: Record<StepId, string> = {
	wifi: 'The router is not connected to the Wi-Fi it joins for internet. Check that network is on and in range, and its password on the Internet connection page.',
	link: 'The router sees no cable on its internet port. Check the cable and that the modem or wall socket is on.',
	address:
		'The router has no internet address. Restart the modem for a minute, then check the username and password on the Internet connection page.',
	gateway:
		'The router has an address but cannot reach the device in front of it. Restart that modem or router, and check which port the cable is in.',
	internet:
		'The device in front answers, but nothing beyond it does. The problem is on the provider side: wait a few minutes, restart the modem, or call the provider.',
	dns: 'The internet works but names do not resolve. Open HTTPS DNS proxy or DHCP and DNS and check the DNS servers.'
};

/** Used when nothing beyond the router answers and the device in front could not be tested. */
export const OFFLINE =
	'Nothing beyond the router answers. Restart the modem or the router in front for a minute; if it stays down, the problem is on the provider side.';

export const STEPS: { id: StepId; label: string }[] = [
	{ id: 'wifi', label: 'Joined the Wi-Fi uplink' },
	{ id: 'link', label: 'Cable connected' },
	{ id: 'address', label: 'Router has an internet address' },
	{ id: 'gateway', label: 'Device in front answers' },
	{ id: 'internet', label: 'Internet reachable' },
	{ id: 'dns', label: 'Names resolve' }
];

export type Probe = {
	/** The up interface holding the default route, or null. */
	uplink: () => Promise<{ device?: string; ip?: string; gateway?: string } | null>;
	carrier: (device: string) => Promise<boolean>;
	/** How the router normally reaches the internet: an enabled Wi-Fi client (its network name), else a port. */
	wanPort: () => Promise<{ wifi?: string; device?: string }>;
	/** Exit code and output of a command, or null when it may not run. */
	exec: (cmd: string, args: string[]) => Promise<{ code: number; stdout?: string } | null>;
};

const PING = ['-c', '2', '-W', '2'];
export const pingOk = async (p: Probe, host: string) =>
	(await p.exec('/bin/ping', [...PING, host]))?.code === 0;
export const dnsOk = (r: { code: number; stdout?: string } | null) =>
	r === null || (r.code === 0 && /Address/.test(r.stdout ?? ''));

/** Runs the checks in order and stops at the first failure. `onStep` gets each result as it arrives. */
export async function checkConnection(p: Probe, onStep?: (s: Step) => void): Promise<Step[]> {
	const out: Step[] = [];
	const done = (id: StepId, ok: boolean, detail?: string, advice = ADVICE[id]) => {
		const label = STEPS.find((s) => s.id === id)?.label ?? id;
		const s: Step = { id, label, ok, detail, advice: ok ? undefined : advice };
		out.push(s);
		onStep?.(s);
		return ok;
	};
	const up = await p.uplink().catch(() => null);
	// No uplink at all: the cable may be unplugged or the line down; report the link first if we know the port.
	if (!up) {
		const port = await p.wanPort().catch(() => ({}) as { wifi?: string; device?: string });
		// A Wi-Fi uplink has no cable to check: a configured but unplugged wan port would mislead.
		if (port.wifi) {
			done('wifi', false, port.wifi);
			return out;
		}
		const wan = port.device ? await p.carrier(port.device).catch(() => true) : true;
		if (port.device) done('link', wan, port.device);
		if (wan) done('address', false);
		return out;
	}
	if (up.device && !done('link', await p.carrier(up.device).catch(() => true))) return out;
	if (!done('address', !!up.ip, up.ip)) return out;
	// Many provider gateways ignore ping, so it only narrows down a failure, never causes one.
	if (!(await pingOk(p, '1.1.1.1'))) {
		// Only a gateway that answers tells us anything: many drop ping even when healthy.
		if (up.gateway && (await pingOk(p, up.gateway))) {
			done('gateway', true, up.gateway);
			done('internet', false, '1.1.1.1');
		} else done('internet', false, '1.1.1.1', OFFLINE);
		return out;
	}
	done('internet', true, '1.1.1.1');
	done(
		'dns',
		dnsOk(await p.exec('/usr/bin/nslookup', ['openwrt.org', '127.0.0.1'])),
		'openwrt.org'
	);
	return out;
}
