import { call } from './ubus.svelte';

export type ServiceAction = 'start' | 'stop' | 'restart' | 'enable' | 'disable';

/** Runs an init script action. Needs the opt-in write ACL (router/nyx-write.json). */
export const serviceAction = (name: string, action: ServiceAction) =>
	call('rc', 'init', { name, action });

export const reboot = () => call('system', 'reboot');
