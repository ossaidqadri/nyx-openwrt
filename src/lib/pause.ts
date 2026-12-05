import { ofType, type Section } from './uci-values';

/** A firewall rule to add: section name plus its options. */
export type NewRule = { name: string; values: Record<string, string> };

/** uci section names allow letters, digits and underscores only, so a MAC becomes 12 hex digits. */
export const macKey = (mac: string) => mac.toLowerCase().replace(/[^0-9a-f]/g, '');
const base = (mac: string) => `nyx_pause_${macKey(mac)}`;
/** Every section name Nyx may have made for this device: pause now/until, its second half, bedtime. */
export const ownedNames = (mac: string) => [
	base(mac),
	`${base(mac)}_a`,
	`${base(mac)}_b`,
	`${base(mac)}_bed`
];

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
const day = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const clock = (d: Date) =>
	`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;

/**
 * Pause now. `minutes` null means until the owner resumes it. fw4 matches a date range AND a time-of-day
 * range, not one stretch of time, so a pause that crosses midnight (UTC) becomes two rules, one per day.
 */
export function pauseRules(mac: string, minutes: number | null, now: Date): NewRule[] {
	if (minutes === null) return [{ name: base(mac), values: rule(mac, 'pause', {}) }];
	const end = new Date(now.getTime() + minutes * 60_000);
	const win = (name: string, a: Date, b: Date, from: string, to: string): NewRule => ({
		name,
		values: rule(mac, 'pause', {
			utc_time: '1',
			start_date: day(a),
			stop_date: day(b),
			start_time: from,
			stop_time: to
		})
	});
	return day(now) === day(end)
		? [win(base(mac), now, end, clock(now), clock(end))]
		: [
				win(`${base(mac)}_a`, now, now, clock(now), '23:59:59'),
				win(`${base(mac)}_b`, end, end, '00:00:00', clock(end))
			];
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** Block internet between `start` and `stop` (local router time, may cross midnight) on the chosen days. */
export function bedtimeRule(mac: string, days: string[], start: string, stop: string): NewRule {
	const picked = WEEKDAYS.filter((d) => days.includes(d));
	return {
		name: `${base(mac)}_bed`,
		values: rule(mac, 'bedtime', {
			utc_time: '0',
			start_time: `${start}:00`,
			stop_time: `${stop}:00`,
			...(picked.length && picked.length < 7 ? { weekdays: picked.join(' ') } : {})
		})
	};
}

export type PauseState = {
	pause?: 'until-resumed' | { until: Date } | 'expired';
	bedtime?: { days: string[]; start: string; stop: string };
};

/** Reads the device's pause and bedtime back from the staged firewall rules. */
export function pauseState(rules: Section[], mac: string, now: Date): PauseState {
	const mine = new Map(ofType(rules, 'rule').map((r) => [r.name, r]));
	const on = (r: Section | undefined) => (r && r.v.enabled !== '0' ? r : undefined);
	const out: PauseState = {};
	const whole = on(mine.get(base(mac)));
	const second = on(mine.get(`${base(mac)}_b`));
	const last = second ?? whole;
	if (last) {
		if (!last.v.stop_date) out.pause = 'until-resumed';
		else {
			const until = new Date(`${last.v.stop_date}T${last.v.stop_time}Z`);
			out.pause = until > now ? { until } : 'expired';
		}
	}
	const bed = on(mine.get(`${base(mac)}_bed`));
	if (bed)
		out.bedtime = {
			days: bed.v.weekdays ? String(bed.v.weekdays).split(/\s+/) : [...WEEKDAYS],
			start: String(bed.v.start_time).slice(0, 5),
			stop: String(bed.v.stop_time).slice(0, 5)
		};
	return out;
}
