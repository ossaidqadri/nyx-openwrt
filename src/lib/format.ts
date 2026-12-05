export const mb = (bytes: number) => `${(bytes / 1048576).toFixed(0)} MB`;
export const kb = (k: number) => `${(k / 1024).toFixed(1)} MB`;

/** A Wi-Fi link rate given in kbit/s. */
export const mbit = (kbit?: number) => (kbit ? `${Math.round(kbit / 1000)} Mbit/s` : 'n/a');

export function duration(sec: number) {
	const d = Math.floor(sec / 86400);
	const h = Math.floor((sec % 86400) / 3600);
	const m = Math.floor((sec % 3600) / 60);
	return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

export function bytes(n?: number) {
	if (n === undefined) return '';
	const u = ['B', 'KB', 'MB', 'GB', 'TB'];
	let i = 0;
	let v = n;
	while (v >= 1024 && i < u.length - 1) {
		v /= 1024;
		i++;
	}
	return `${v.toFixed(i ? 1 : 0)} ${u[i]}`;
}
