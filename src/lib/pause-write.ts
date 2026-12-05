import { sysInfo } from './api';
import { bedtimeRules, isBedtime, type NewRule, ownedNames, pauseRules } from './pause';
import { uci } from './uci';
import { addSection, deleteSection } from './uci-write';

/** How far the router's wall clock (system info's `localtime`, read as UTC) is from real UTC, in ms. */
export const routerOffset = async () => {
	const t = (await sysInfo()).localtime;
	return t === undefined ? 0 : Math.round((t * 1000 - Date.now()) / 60000) * 60000;
};
/** The router's local clock now, read with UTC getters. */
export const routerClock = async () => new Date(Date.now() + (await routerOffset()));

/** Removes those of `names` that exist; a failed removal is reported, not swallowed. */
async function drop(names: string[]) {
	const have = new Set((await uci('firewall')).map((s) => s.name));
	await Promise.all(names.filter((n) => have.has(n)).map((n) => deleteSection('firewall', n)));
}
const add = (rules: NewRule[]) =>
	Promise.all(rules.map((r) => addSection('firewall', 'rule', r.values, r.name)));

/** Stages a pause (minutes, or null until resumed) for one device, replacing an earlier pause. */
export async function pauseDevice(mac: string, minutes: number | null) {
	await drop(ownedNames(mac).filter((n) => !isBedtime(n)));
	await add(pauseRules(mac, minutes, await routerClock()));
}

export const resumeDevice = (mac: string) => drop(ownedNames(mac).filter((n) => !isBedtime(n)));

export async function setBedtime(mac: string, days: string[], start: string, stop: string) {
	await drop(ownedNames(mac).filter(isBedtime));
	await add(bedtimeRules(mac, days, start, stop));
}

export const clearBedtime = (mac: string) => drop(ownedNames(mac).filter(isBedtime));
