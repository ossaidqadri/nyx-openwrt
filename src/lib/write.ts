import { parseAvailable } from './room';
import { call, sessionId } from './ubus.svelte';

export type ServiceAction = 'start' | 'stop' | 'restart' | 'reload' | 'enable' | 'disable';

/** Runs an init script action. Needs the opt-in write ACL (router/nyx-write.json). */
export const serviceAction = (name: string, action: ServiceAction) =>
	call('rc', 'init', { name, action });

export const reboot = () => call('system', 'reboot');

/** Overwrites a file through rpcd. Only the paths granted in nyx-write.json are allowed. */
export const writeFile = (path: string, data: string) => call('file', 'write', { path, data });

export const setPassword = (password: string) =>
	call('luci', 'setPassword', { username: 'root', password });

const PM = '/usr/libexec/package-manager-call';
const pm = (...args: string[]) =>
	call<{ code: number; stdout?: string; stderr?: string }>('file', 'exec', {
		command: PM,
		params: args
	});

/** Package names only: lower-case letters, digits and . _ + - (never a flag or a path). */
export const validPackage = (n: string) => /^[a-z0-9][a-z0-9._+-]*$/.test(n);

export const installPackage = (name: string) => pm('install', name);
export const removePackage = (name: string) => pm('remove', name);
export const upgradePackages = (...names: string[]) => pm('upgrade', ...names);
/** Installed sizes of just these packages. The full package lists are too big for one rpcd call (11 MB), so ask apk about the few names. */
export async function packageSizes(which: 'installed' | 'available', names: string[]) {
	const r = await call<{ stdout?: string }>('file', 'exec', {
		command: '/usr/bin/apk',
		params: [
			'query',
			'--fields',
			'name,installed-size',
			'--format',
			'json',
			`--${which}`,
			...names.filter(validPackage)
		]
	});
	const rows: { name: string; 'installed-size'?: number }[] = JSON.parse(r.stdout || '[]');
	return rows.map((p) => ({
		name: p.name,
		sizeKb: p['installed-size'] ? Math.ceil(p['installed-size'] / 1024) : undefined
	}));
}
export const updateLists = () => pm('update');
export const availablePackages = async () =>
	parseAvailable((await pm('list-available')).stdout ?? '', validPackage);

const KEYS = '/etc/apk/keys/';
/** Key file names are plain: letters, digits, . _ - and a .pem or .pub ending, so no path can escape the folder. */
export const validKeyName = (n: string) => /^[A-Za-z0-9][A-Za-z0-9._-]*\.(pem|pub)$/.test(n);
export const validKey = (k: string) =>
	/^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----\s*$/.test(k.trim());
export const addRepoKey = (name: string, key: string) => writeFile(KEYS + name, `${key.trim()}\n`);
export const removeRepoKey = (name: string) => call('file', 'remove', { path: KEYS + name });

/** Downloads the config backup (.tar.gz) through cgi-io, the same endpoint LuCI uses. Read-only. */
export async function downloadBackup() {
	// LuCI posts a urlencoded form; cgi-io reads the session id from it.
	const res = await fetch('/cgi-bin/cgi-backup', {
		method: 'POST',
		body: new URLSearchParams({ sessionid: sessionId() ?? '' })
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const a = document.createElement('a');
	a.href = URL.createObjectURL(await res.blob());
	a.download =
		/filename="?([^";]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ??
		`backup-${new Date().toISOString().slice(0, 10)}.tar.gz`;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 60_000); // Safari and Firefox cancel the download if revoked at once
}
