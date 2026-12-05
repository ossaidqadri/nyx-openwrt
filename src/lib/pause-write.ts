import { bedtimeRule, type NewRule, ownedNames, pauseRules } from './pause';
import { addSection, deleteSection } from './uci-write';

const drop = (names: string[]) =>
	// A name that is not there is fine: only its removal matters.
	Promise.all(names.map((n) => deleteSection('firewall', n).catch(() => {})));
const add = (rules: NewRule[]) =>
	Promise.all(rules.map((r) => addSection('firewall', 'rule', r.values, r.name)));

/** Stages a pause (minutes, or null until resumed) for one device, replacing an earlier pause. */
export async function pauseDevice(mac: string, minutes: number | null) {
	await drop(ownedNames(mac).filter((n) => !n.endsWith('_bed')));
	await add(pauseRules(mac, minutes, new Date()));
}

export const resumeDevice = (mac: string) =>
	drop(ownedNames(mac).filter((n) => !n.endsWith('_bed')));

export async function setBedtime(mac: string, days: string[], start: string, stop: string) {
	await drop(ownedNames(mac).filter((n) => n.endsWith('_bed')));
	await add([bedtimeRule(mac, days, start, stop)]);
}

export const clearBedtime = (mac: string) =>
	drop(ownedNames(mac).filter((n) => n.endsWith('_bed')));
