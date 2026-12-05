import { list, ofType, type Section } from './uci-values';

/** One uci change that applies a fix: set options and/or remove options on one section. */
export type FixOp = {
	config: string;
	section: string;
	set?: Record<string, string>;
	unset?: string[];
};
export type HealthFinding = {
	id: string;
	title: string;
	detail: string;
	/** Absent when a safe fix needs the owner's input (a new password, say). */
	fix?: { label: string; ops: FixOp[] };
};
export type Facts = {
	firewall: Section[];
	wireless: Section[];
	/** zapret installed (its nfqueue rules break when flows are offloaded). */
	zapret: boolean;
	/** sqm has an enabled queue (flow offloading bypasses it). */
	sqm: boolean;
};

const ADMIN_PORTS = new Set(['22', '80', '443']);
const opensPort = (ports: string | string[] | undefined) =>
	list(ports).some((p) => p.split(/[\s,]+/).some((x) => ADMIN_PORTS.has(x)));
const on = (s: Section) => s.v.enabled !== '0';

/** Passwords that are in every cracking list. Case-insensitive. */
export const WEAK_PASSWORDS = new Set([
	'12345678',
	'123456789',
	'1234567890',
	'87654321',
	'11111111',
	'00000000',
	'12341234',
	'password',
	'password1',
	'password123',
	'qwertyui',
	'qwerty123',
	'abcd1234',
	'admin123',
	'admin1234',
	'iloveyou',
	'letmein1',
	'welcome1',
	'internet',
	'wifi1234'
]);

const weakCrypto = (e: string) =>
	e === 'none' || /^wep/.test(e) || /^psk(-mixed)?(\+|$)/.test(e) || /tkip/.test(e);

const aps = (f: Facts) =>
	ofType(f.wireless, 'wifi-iface').filter((s) => (s.v.mode ?? 'ap') === 'ap');
const ssid = (s: Section) => String(s.v.ssid ?? s.name);

const rules: ((f: Facts) => HealthFinding[])[] = [
	// Admin services reachable from the internet side.
	(f) => {
		const wan = ofType(f.firewall, 'zone').find((z) => z.v.name === 'wan');
		const out: HealthFinding[] = [];
		if (wan && list(wan.v.input)[0] === 'ACCEPT')
			out.push({
				id: 'wan-input',
				title: 'The router accepts every connection from the internet side',
				detail:
					"The internet zone is set to accept incoming traffic, so the router's own admin pages and SSH are open to anyone who can reach it.",
				fix: {
					label: 'Reject incoming',
					ops: [{ config: 'firewall', section: wan.name, set: { input: 'REJECT' } }]
				}
			});
		for (const r of ofType(f.firewall, 'rule'))
			if (
				on(r) &&
				r.v.src === 'wan' &&
				!r.v.dest &&
				r.v.target === 'ACCEPT' &&
				opensPort(r.v.dest_port)
			)
				out.push({
					id: `wan-admin-${r.name}`,
					title: `A rule opens an admin port to the internet${r.v.name ? `: ${r.v.name}` : ''}`,
					detail:
						'Port 22 (SSH), 80 or 443 (web admin) is reachable from outside. Switch the rule off unless you set it up on purpose.',
					fix: {
						label: 'Switch rule off',
						ops: [{ config: 'firewall', section: r.name, set: { enabled: '0' } }]
					}
				});
		return out;
	},
	// WPS push button on an access point.
	(f) =>
		aps(f)
			.filter((s) => s.v.wps_pushbutton === '1')
			.map((s) => ({
				id: `wps-${s.name}`,
				title: `WPS is on for ${ssid(s)}`,
				detail:
					'Anyone who can press the button, or guess the WPS exchange, can join without the password. Keep it only if you pair a mesh satellite this way.',
				fix: {
					label: 'Turn WPS off',
					ops: [{ config: 'wireless', section: s.name, unset: ['wps_pushbutton'] }]
				}
			})),
	// Open, WEP, WPA1 or TKIP.
	(f) =>
		aps(f)
			.filter((s) => s.v.disabled !== '1' && weakCrypto(String(s.v.encryption ?? 'none')))
			.map((s) => {
				const open = !s.v.encryption || s.v.encryption === 'none';
				// psk2 reuses `key` as the passphrase: safe only when it already is one (WEP keeps an index there).
				const key = String(s.v.key ?? '');
				const swappable =
					/^psk(2|-mixed)?(\+|$)/.test(String(s.v.encryption)) &&
					key.length >= 8 &&
					key.length <= 63;
				return {
					id: `crypto-${s.name}`,
					title: open ? `${ssid(s)} has no password` : `${ssid(s)} uses an outdated security mode`,
					detail: open
						? 'Anyone nearby can join and see your traffic. Pick a security mode and a password on the Wi-Fi page.'
						: `WPA1, WEP and TKIP can be broken in minutes. WPA2 is the safe minimum; older devices that cannot do it need replacing.${swappable ? '' : ' This one needs a new password: set WPA2 and a password on the Wi-Fi page.'}`,
					fix: !swappable
						? undefined
						: {
								label: 'Use WPA2',
								ops: [{ config: 'wireless', section: s.name, set: { encryption: 'psk2' } }]
							}
				};
			}),
	// Passwords from the common lists.
	(f) =>
		aps(f)
			.filter(
				(s) => s.v.disabled !== '1' && WEAK_PASSWORDS.has(String(s.v.key ?? '').toLowerCase())
			)
			.map((s) => ({
				id: `weak-${s.name}`,
				title: `${ssid(s)} has a password that is on every guess list`,
				detail:
					'Change it on the Wi-Fi page. Several words with a number is easy to type and hard to guess.'
			})),
	// Guest network allowed into the main network.
	(f) =>
		ofType(f.firewall, 'forwarding')
			.filter((fw) => on(fw) && fw.v.dest === 'lan' && /guest/i.test(String(fw.v.src ?? '')))
			.map((fw) => ({
				id: `guest-${fw.name}`,
				title: 'The guest network can reach your main network',
				detail:
					'Guests should only get internet. Remove this forwarding so their devices cannot see your printer, NAS or computers.',
				fix: {
					label: 'Block guest to main',
					ops: [{ config: 'firewall', section: fw.name, set: { enabled: '0' } }]
				}
			})),
	// Flow offloading skips the packet paths that zapret and sqm hook into.
	(f) => {
		const d = ofType(f.firewall, 'defaults')[0];
		if (!d || d.v.flow_offloading !== '1' || !(f.zapret || f.sqm)) return [];
		const who = [f.zapret && 'zapret', f.sqm && 'SQM'].filter(Boolean).join(' and ');
		return [
			{
				id: 'offload',
				title: `Flow offloading is on while ${who} runs`,
				detail: `Offloaded connections skip ${who}, so it silently stops working for them. Turn offloading off.`,
				fix: {
					label: 'Turn offloading off',
					ops: [
						{
							config: 'firewall',
							section: d.name,
							set: { flow_offloading: '0', flow_offloading_hw: '0' }
						}
					]
				}
			}
		];
	}
];

export const healthCheck = (f: Facts): HealthFinding[] => rules.flatMap((r) => r(f));
