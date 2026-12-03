/**
 * Advanced mode (kept under the old `raw` name): the router's own names appear next to the plain labels and the
 * expert pages show in the menu. Per browser. A browser that already used Nyx before the mode existed starts in
 * Advanced so nobody loses a page after an upgrade; a new one starts in Basic.
 */
const KEY = 'nyx.raw';
const initial = () => {
	if (typeof localStorage === 'undefined') return false;
	const v = localStorage.getItem(KEY);
	return v === null ? localStorage.getItem('nyx.nav') !== null : v === '1';
};
export const raw = $state({ on: initial() });
export const setRaw = (on: boolean) => {
	raw.on = on;
	localStorage.setItem(KEY, on ? '1' : '0');
};
/** `Plain label`, or `Plain label (raw)` when raw values are on. */
export const tag = (label: string, rawValue: string) =>
	raw.on && label !== rawValue ? `${label} (${rawValue})` : label;
