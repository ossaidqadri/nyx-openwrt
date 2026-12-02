import { call } from './ubus.svelte';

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
export const updateLists = () => pm('update');
export const availablePackages = async () => {
	const r = await pm('list-available');
	return (r.stdout ?? '')
		.split('\n')
		.map((l) => l.split(' - '))
		.filter((p) => p[0] && validPackage(p[0].trim()))
		.map(([name = '', version = '', desc = '']) => ({
			name: name.trim(),
			version: version.trim(),
			desc: desc.trim()
		}));
};
