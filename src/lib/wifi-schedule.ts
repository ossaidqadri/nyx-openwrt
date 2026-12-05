import { nextDay, WEEKDAYS } from './pause';
import { list, type Section } from './uci-values';

/** Marks the crontab lines Nyx owns, so the rest of the crontab is left as it is. */
export const TAG = '# nyx-wifi-schedule';
export type Schedule = { radios: string[]; days: string[]; off: string; on: string };

/** cron counts weekdays from Sunday = 0; WEEKDAYS starts on Monday. */
const cronDay = (d: string) => (WEEKDAYS.indexOf(d as (typeof WEEKDAYS)[number]) + 1) % 7;
const dow = (days: string[]) =>
	days.length === 7 || !days.length ? '*' : days.map(cronDay).sort().join(',');

/** Crontab lines: radios go off at `off` on the chosen days and back on at `on` (the next morning if earlier). */
export function scheduleLines(s: Schedule): string[] {
	const days = WEEKDAYS.filter((d) => s.days.includes(d));
	const onDays = s.on <= s.off ? days.map(nextDay) : days;
	const at = (t: string) => {
		const [h = '0', m = '0'] = t.split(':');
		return `${Number(m)} ${Number(h)}`;
	};
	return s.radios.flatMap((r) => [
		`${at(s.off)} * * ${dow(days)} /sbin/wifi down ${r} ${TAG}`,
		`${at(s.on)} * * ${dow(onDays)} /sbin/wifi up ${r} ${TAG}`
	]);
}

/** The schedule Nyx wrote earlier, or null. */
export function readSchedule(crontab: string): Schedule | null {
	const lines = crontab.split('\n').filter((l) => l.includes(TAG));
	const parse = (l: string) => /^(\d+) (\d+) \* \* (\S+) \/sbin\/wifi (down|up) (\S+)/.exec(l);
	const down = lines.map(parse).filter((m) => m?.[4] === 'down');
	const up = lines.map(parse).find((m) => m?.[4] === 'up');
	const first = down[0];
	if (!first || !up) return null;
	const t = (m: RegExpExecArray) => `${m[2]?.padStart(2, '0')}:${m[1]?.padStart(2, '0')}`;
	return {
		radios: down.map((m) => m?.[5] ?? '').filter(Boolean),
		days:
			first[3] === '*'
				? [...WEEKDAYS]
				: (first[3] ?? '').split(',').map((n) => WEEKDAYS[(Number(n) + 6) % 7] ?? n),
		off: t(first),
		on: t(up)
	};
}

/** The crontab with Nyx's lines replaced by `s` (or removed when null); other jobs keep their order. */
export function withSchedule(crontab: string, s: Schedule | null): string {
	const kept = crontab.split('\n').filter((l) => l.trim() && !l.includes(TAG));
	const out = [...kept, ...(s ? scheduleLines(s) : [])];
	return out.length ? `${out.join('\n')}\n` : '';
}

/**
 * Radios that must stay on, with the reason: one that joins another network for internet, or carries
 * a mesh link, would take the internet or the satellites down with it.
 */
export function busyRadios(wireless: Section[]): Map<string, string> {
	const out = new Map<string, string>();
	for (const s of wireless.filter((x) => x.type === 'wifi-iface' && x.v.disabled !== '1')) {
		const radio = list(s.v.device)[0] ?? '';
		const mode = String(s.v.mode ?? 'ap');
		if (mode === 'sta') out.set(radio, 'it connects this router to the internet');
		else if (mode === 'mesh' || String(s.v.multi_ap ?? '0') !== '0')
			out.set(radio, out.get(radio) ?? 'it carries the mesh link');
	}
	return out;
}
