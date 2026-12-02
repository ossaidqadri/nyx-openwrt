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
