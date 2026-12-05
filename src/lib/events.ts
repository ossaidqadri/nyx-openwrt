export type EventKind = 'joined' | 'left' | 'up' | 'down' | 'login' | 'warn';
export type NetEvent = { time: number; kind: EventKind; text: string };

type Namers = { dev: (mac: string) => string; net: (iface: string) => string };
type Rule = { re: RegExp; kind: EventKind; text: (m: RegExpExecArray, n: Namers) => string };

const MAC = '([0-9a-f]{2}(?::[0-9a-f]{2}){5})';
/** Log lines worth telling a person about, in plain words. Everything else is noise for this card. */
const RULES: Rule[] = [
	{
		re: new RegExp(`AP-STA-CONNECTED ${MAC}`, 'i'),
		kind: 'joined',
		text: (m, n) => `${n.dev(m[1] ?? '')} joined the Wi-Fi`
	},
	{
		re: new RegExp(`AP-STA-DISCONNECTED ${MAC}`, 'i'),
		kind: 'left',
		text: (m, n) => `${n.dev(m[1] ?? '')} left the Wi-Fi`
	},
	{
		re: /Interface '([^']+)' is now up/,
		kind: 'up',
		text: (m, n) => `${n.net(m[1] ?? '')} came up`
	},
	{
		re: /Interface '([^']+)' is now down/,
		kind: 'down',
		text: (m, n) => `${n.net(m[1] ?? '')} went down`
	},
	{
		re: /Network device '([^']+)' link is up/,
		kind: 'up',
		text: (m) => `Cable plugged in on ${m[1]}`
	},
	{
		re: /Network device '([^']+)' link is down/,
		kind: 'down',
		text: (m) => `Cable unplugged on ${m[1]}`
	},
	{
		re: /(PAP|CHAP) authentication failed|AUTH_TOPEER_FAILED/,
		kind: 'warn',
		text: () => 'The provider rejected the internet login'
	},
	{
		re: /Timeout waiting for PADO/,
		kind: 'warn',
		text: () => 'The provider did not answer the internet login'
	},
	{
		re: /(Pubkey|Password) auth succeeded for '([^']+)'.* from ([\d.]+)/i,
		kind: 'login',
		text: (m) => `${m[2]} signed in over SSH from ${m[3]}`
	},
	{
		re: /Bad password attempt for '([^']+)' from ([\d.]+)/i,
		kind: 'warn',
		text: (m) => `Wrong SSH password for ${m[1]} from ${m[2]}`
	}
];

/** Newest first, at most `max`. `names` turn a MAC and an interface into what people call them. */
export function parseEvents(
	lines: { time: number; msg: string }[],
	names: Partial<Namers> = {},
	max = 8
): NetEvent[] {
	const out: NetEvent[] = [];
	for (const l of [...lines].sort((a, b) => b.time - a.time)) {
		for (const r of RULES) {
			const m = r.re.exec(l.msg);
			if (m) {
				out.push({
					time: l.time,
					kind: r.kind,
					text: r.text(m, {
						dev: names.dev ?? ((x) => x),
						net: names.net ?? ((x) => `Network ${x}`)
					})
				});
				break;
			}
		}
		if (out.length >= max) break;
	}
	return out;
}
