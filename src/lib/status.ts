import { type ScanEncryption, scanSecurity } from './scan-security';
import { call } from './ubus.svelte';

type Rt<T> = { result: T[] };

/** Cumulative counters: [unix time, rx bytes, rx packets, tx bytes, tx packets]. */
export const ifaceStats = async (device: string) =>
	(await call<Rt<number[]>>('luci', 'getRealtimeStats', { mode: 'interface', device })).result;

/** [unix time, load1, load5, load15], each load times 100. */
export const loadStats = async () =>
	(await call<Rt<number[]>>('luci', 'getRealtimeStats', { mode: 'load' })).result;

/** [unix time, udp, tcp, other] connection counts. */
export const connStats = async () =>
	(await call<Rt<number[]>>('luci', 'getRealtimeStats', { mode: 'conntrack' })).result;

export type Proc = {
	pid: number;
	user: string;
	stat: string;
	mem: number;
	cpu: number;
	cmd: string;
};
export async function processes(): Promise<Proc[]> {
	const { result } = await call<Rt<Record<string, string>>>('luci', 'getProcessList');
	return result
		.map((p) => ({
			pid: Number(p.PID),
			user: p.USER ?? '',
			stat: (p.STAT ?? '').trim(),
			mem: Number.parseInt(p['%MEM'] ?? '0', 10),
			cpu: Number.parseInt(p['%CPU'] ?? '0', 10),
			cmd: p.COMMAND ?? ''
		}))
		.sort((a, b) => b.cpu - a.cpu || b.mem - a.mem);
}

export type Conn = {
	proto: string;
	src: string;
	dst: string;
	sport?: number;
	dport?: number;
	bytes: number;
	timeout: number;
};
export async function connections(): Promise<Conn[]> {
	const { result } = await call<Rt<Record<string, string | number>>>('luci', 'getConntrackList');
	return result.map((c) => ({
		proto: String(c.layer4),
		src: String(c.src),
		dst: String(c.dst),
		sport: c.sport as number | undefined,
		dport: c.dport as number | undefined,
		bytes: Number(c.bytes ?? 0),
		timeout: Number(c.timeout ?? 0)
	}));
}

export type LogLine = { id: number; time: number; level: string; facility: string; msg: string };
const LEVELS = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const FACILITIES = ['kern', 'user', 'mail', 'daemon', 'auth', 'syslog', 'lpr', 'news'];
export async function systemLog(lines = 300): Promise<LogLine[]> {
	const { log } = await call<{
		log: { id: number; time: number; priority: number; msg: string }[];
	}>('log', 'read', { lines, stream: false, oneshot: true });
	return log
		.map((l) => ({
			id: l.id,
			time: l.time,
			level: LEVELS[l.priority & 7] ?? 'info',
			facility: FACILITIES[l.priority >> 3] ?? 'other',
			msg: l.msg
		}))
		.reverse();
}

export type KernelLine = { time: number; level: string; msg: string };
/** dmesg -r prints `<priority>[seconds since boot] message`. Needs the dmesg exec grant in nyx.json. */
export async function kernelLog(max = 500): Promise<KernelLine[]> {
	const r = await call<{ stdout?: string }>('file', 'exec', {
		command: '/bin/dmesg',
		params: ['-r']
	});
	return (r.stdout ?? '')
		.split('\n')
		.flatMap((line) => {
			const m = /^<(\d+)>\[\s*([\d.]+)\] (.*)$/.exec(line);
			return m
				? [{ time: Number(m[2]), level: LEVELS[Number(m[1]) & 7] ?? 'info', msg: m[3] ?? '' }]
				: [];
		})
		.reverse()
		.slice(0, max);
}

export type AirNet = {
	ssid: string;
	bssid: string;
	band: number;
	channel: number;
	signal: number;
	/** Display text. */
	encryption: string;
	/** uci value to join it with; '' when it can't be joined from here. */
	security: string;
};
type Scan = {
	ssid?: string;
	bssid: string;
	band: number;
	channel: number;
	signal: number;
	encryption?: ScanEncryption;
};
/** Active scan: the radio briefly leaves its channel, so run it on request only. */
export async function scan(device: string): Promise<AirNet[]> {
	const { results } = await call<{ results: Scan[] }>('iwinfo', 'scan', { device });
	return results
		.map((r) => {
			const { uci, text } = scanSecurity(r.encryption);
			return {
				ssid: r.ssid ?? '',
				bssid: r.bssid,
				band: r.band,
				channel: r.channel,
				signal: r.signal,
				encryption: text,
				security: uci
			};
		})
		.sort((a, b) => b.signal - a.signal);
}
