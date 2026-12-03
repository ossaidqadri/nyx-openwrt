/** "Show raw values": technical users see the router's own names next to the plain labels. */
const KEY = 'nyx.raw';
export const raw = $state({
	on: typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1'
});
export const setRaw = (on: boolean) => {
	raw.on = on;
	localStorage.setItem(KEY, on ? '1' : '0');
};
/** `Plain label`, or `Plain label (raw)` when raw values are on. */
export const tag = (label: string, rawValue: string) =>
	raw.on && label !== rawValue ? `${label} (${rawValue})` : label;
