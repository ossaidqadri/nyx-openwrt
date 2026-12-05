import { ofType, type Section } from './uci-values';

/** A firewall rule to add: section name plus its options. */
export type NewRule = { name: string; values: Record<string, string> };

/** uci section names allow letters, digits and underscores only, so a MAC becomes 12 hex digits. */
export const macKey = (mac: string) => mac.toLowerCase().replace(/[^0-9a-f]/g, '');
const base = (mac: string) => `nyx_pause_${macKey(mac)}`;
/** Every section name Nyx may have made for this device. `_a`/`_b` are from older versions' split pauses. */
export const ownedNames = (mac: string) => [
	base(mac),
	`${base(mac)}_a`,
	`${base(mac)}_b`,
	`${base(mac)}_bed`,
	`${base(mac)}_bed2`
];
export const isBedtime = (name: string) => /_bed2?$/.test(name);

const rule = (mac: string, label: string, extra: Record<string, string>) => ({
	name: `Nyx ${label} ${mac.toLowerCase()}`,
	src: 'lan',
	dest: 'wan',
	src_mac: mac.toLowerCase(),
	proto: 'all',
	target: 'REJECT',
	...extra
});

const pad = (n: number) => String(n).padStart(2, '0');
/**
 * `wall` is the router's local clock: system info's `localtime` read with UTC getters. fw4 hands dates
 * to nft as router local time (its `utc_time` option is parsed but never used).
 */
const stamp = (wall: Date) =>
	`${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(wall.getUTCDate())}T${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}:${pad(wall.getUTCSeconds())}`;

/** Pause now, for `minutes` or (null) until resumed: one rule over the whole stretch, midnight included. */
export function pauseRules(mac: string, minutes: number | null, wall: Date): NewRule[] {
	if (minutes === null) return [{ name: base(mac), values: rule(mac, 'pause', {}) }];
	const end = new Date(wall.getTime() + minutes * 60_000);
	return [
		{
			name: base(mac),
			values: rule(mac, 'pause', { start_date: stamp(wall), stop_date: stamp(end) })
		}
	];
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** The weekday after `d` (`Sun` gives `Mon`). */
export const nextDay = (d: string) =>
	WEEKDAYS[(WEEKDAYS.indexOf(d as (typeof WEEKDAYS)[number]) + 1) % 7] ?? d;

/**
 * Block internet between `start` and `stop` (router local time) on the chosen nights. nft matches the
 * weekday of the moment itself, so a night that crosses midnight on some days only is two rules: the
 * evening on the picked days and the early morning on the day after each.
 */
export function bedtimeRules(mac: string, days: string[], start: string, stop: string): NewRule[] {
	const picked = WEEKDAYS.filter((d) => days.includes(d));
	const every = !picked.length || picked.length === 7;
	const on = (list: string[]): Record<string, string> =>
		every ? {} : { weekdays: list.join(' ') };
	if (start <= stop || every)
		return [
			{
				name: `${base(mac)}_bed`,
				values: rule(mac, 'bedtime', {
					start_time: `${start}:00`,
					stop_time: `${stop}:00`,
					...on(picked)
				})
			}
		];
	return [
		{
			name: `${base(mac)}_bed`,
			values: rule(mac, 'bedtime', {
				start_time: `${start}:00`,
				stop_time: '23:59:59',
				...on(picked)
			})
		},
		{
			name: `${base(mac)}_bed2`,
			values: rule(mac, 'bedtime', {
				start_time: '00:00:00',
				stop_time: `${stop}:00`,
				...on(WEEKDAYS.filter((d) => picked.some((p) => nextDay(p) === d)))
			})
		}
	];
}

export type PauseState = {
	pause?: 'until-resumed' | { until: Date } | 'expired';
	bedtime?: { days: string[]; start: string; stop: string };
};

/** Reads the device's pause and bedtime back from the staged firewall rules. `now` is the router's wall clock. */
export function pauseState(rules: Section[], mac: string, now: Date): PauseState {
	const mine = new Map(ofType(rules, 'rule').map((r) => [r.name, r]));
	const on = (r: Section | undefined) => (r && r.v.enabled !== '0' ? r : undefined);
	const out: PauseState = {};
	const last = on(mine.get(`${base(mac)}_b`)) ?? on(mine.get(base(mac)));
	if (last) {
		if (!last.v.stop_date) out.pause = 'until-resumed';
		else {
			const v = String(last.v.stop_date);
			// Older split pauses kept the clock in stop_time.
			const until = new Date(`${v.includes('T') ? v : `${v}T${last.v.stop_time ?? '00:00:00'}`}Z`);
			out.pause = until > now ? { until } : 'expired';
		}
	}
	const bed = on(mine.get(`${base(mac)}_bed`));
	const morning = on(mine.get(`${base(mac)}_bed2`));
	if (bed)
		out.bedtime = {
			days: bed.v.weekdays ? String(bed.v.weekdays).split(/\s+/) : [...WEEKDAYS],
			start: String(bed.v.start_time).slice(0, 5),
			stop: String((morning ?? bed).v.stop_time).slice(0, 5)
		};
	return out;
}
