/** What the router says about one radio. Everything is read from the router, nothing is board-specific. */
export type RadioFacts = {
	/** uci wifi-device section, e.g. radio0 */
	section: string;
	band: '2g' | '5g' | '6g' | '';
	cfg: { htmode?: string; txpower?: string; cell_density?: string };
	/** The radio also carries a client uplink, so its channel and width follow the upstream network. */
	uplink: boolean;
	/** Widths the hardware supports (iwinfo info). */
	htmodes: string[];
	/** Highest transmit power in dBm the hardware and country allow (last iwinfo txpowerlist entry). */
	maxPower?: number;
	/** Share of time the current channel was busy, 0 to 1 (iwinfo survey). */
	busy?: number;
};

export type Finding = {
	id: string;
	/** fix: safe, do it. tradeoff: a choice, not a clear win. info: nothing to change here. */
	kind: 'fix' | 'tradeoff' | 'info';
	title: string;
	detail: string;
	/** uci changes on the wifi-device section that apply it. */
	fix?: { label: string; set?: Record<string, string>; unset?: string[] };
};

const BUSY = 0.4;

const rules: ((r: RadioFacts) => Finding | undefined)[] = [
	(r) =>
		r.uplink
			? {
					id: 'uplink',
					kind: 'info',
					title: 'This radio also carries your internet uplink',
					detail:
						'Its channel and width follow the network it connects to, and the uplink shares its airtime with your devices. Use the other band for fast devices.'
				}
			: undefined,
	(r) =>
		r.maxPower && r.cfg.txpower && Number(r.cfg.txpower) < r.maxPower
			? {
					id: 'power',
					kind: 'fix',
					title: `Transmit power is set to ${r.cfg.txpower} dBm`,
					detail: `This radio can do ${r.maxPower} dBm. Clearing the setting uses the maximum.`,
					fix: { label: 'Use maximum power', unset: ['txpower'] }
				}
			: undefined,
	(r) =>
		Number(r.cfg.cell_density) > 0
			? {
					id: 'density',
					kind: 'fix',
					title: 'Slow, long-range speeds are switched off',
					detail:
						'Devices at the edge of the coverage need them to stay connected. Only useful in very crowded places to turn off.',
					fix: { label: 'Allow long range', set: { cell_density: '0' } }
				}
			: undefined,
	(r) =>
		r.band === '2g' &&
		!r.uplink &&
		/(40|80|160)$/.test(r.cfg.htmode ?? '') &&
		r.htmodes.includes('HT20')
			? {
					id: 'width-2g',
					kind: 'fix',
					title: 'Channel width is above 20 MHz',
					detail:
						'On 2.4 GHz a wide channel overlaps neighbours and there is room for only one. 20 MHz is more reliable.',
					fix: { label: 'Use 20 MHz', set: { htmode: 'HT20' } }
				}
			: undefined,
	(r) => {
		const h = r.cfg.htmode ?? '';
		const narrow = h.replace(/(80|160)$/, '40');
		return r.band === '5g' && !r.uplink && narrow !== h && r.htmodes.includes(narrow)
			? {
					id: 'width-5g',
					kind: 'tradeoff',
					title: 'Channel width is 80 MHz or wider',
					detail:
						'Wide is fastest up close. 40 MHz holds up better far from the router, and is still faster than most internet lines.',
					fix: { label: 'Use 40 MHz', set: { htmode: narrow } }
				}
			: undefined;
	},
	(r) =>
		!r.uplink && (r.busy ?? 0) >= BUSY
			? {
					id: 'busy',
					kind: 'info',
					title: `The channel is busy ${Math.round((r.busy ?? 0) * 100)}% of the time`,
					detail: 'Scan nearby networks on the Channel analysis page and move to a quieter channel.'
				}
			: undefined
];

export const tune = (r: RadioFacts): Finding[] =>
	rules.map((rule) => rule(r)).filter((f): f is Finding => f !== undefined);
