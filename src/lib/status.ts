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
			mem: Number.parseInt(p['%MEM'] ?? '0'),
			cpu: Number.parseInt(p['%CPU'] ?? '0'),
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

export type AirNet = {
	ssid: string;
	bssid: string;
	band: number;
	channel: number;
	signal: number;
	encryption: string;
};
type Scan = {
	ssid?: string;
	bssid: string;
	band: number;
	channel: number;
	signal: number;
	encryption?: { description?: string };
};
/** Active scan: the radio briefly leaves its channel, so run it on request only. */
export async function scan(device: string): Promise<AirNet[]> {
	const { results } = await call<{ results: Scan[] }>('iwinfo', 'scan', { device });
	return results
		.map((r) => ({
			ssid: r.ssid ?? '',
			bssid: r.bssid,
			band: r.band,
			channel: r.channel,
			signal: r.signal,
			encryption: r.encryption?.description ?? 'none'
		}))
		.sort((a, b) => b.signal - a.signal);
}
