import { wireless } from './api';
import { follow } from './event-stream';
import { sessionId } from './ubus.svelte';

/** `net`: an interface went up, down or changed. `wifi`: a device joined or left this router's Wi-Fi. */
export type Topic = 'net' | 'wifi';

// hostapd also reports every probe from every phone in range; those say nothing about who is connected.
const MATTERS: Record<Topic, RegExp> = {
	net: /^interface\./,
	wifi: /^(sta-authorized|disassoc|deauth|local-deauth|inactive-deauth)$/
};
// shortcut: two access points at most, because browsers allow about 6 connections per router and each stream
// holds one; the others keep polling. Lift it if uhttpd ever streams several objects over one connection.
const MAX_WIFI = 2;
const SETTLE_MS = 1000; // one join sends several events, and its DHCP lease comes just after

const listeners: Record<Topic, Set<() => void>> = { net: new Set(), wifi: new Set() };
const pending: Partial<Record<Topic, ReturnType<typeof setTimeout>>> = {};

const notify = (topic: Topic) => {
	pending[topic] ??= setTimeout(() => {
		delete pending[topic];
		for (const fn of [...listeners[topic]]) fn();
	}, SETTLE_MS);
};

const wait = (ms: number, signal: AbortSignal) =>
	new Promise<void>((done) => {
		if (signal.aborted) return done();
		const t = setTimeout(done, ms);
		signal.addEventListener(
			'abort',
			() => {
				clearTimeout(t);
				done();
			},
			{ once: true }
		);
	});

async function keepFollowing(topic: Topic, object: string, signal: AbortSignal) {
	let dropped = false;
	while (!signal.aborted) {
		const ran = await follow(
			object,
			sessionId() ?? '',
			signal,
			() => {
				if (dropped) notify(topic); // events sent while disconnected are not replayed
				dropped = true;
			},
			(name) => {
				if (MATTERS[topic].test(name)) notify(topic);
			}
		).catch(() => false);
		await wait(ran ? 5000 : 60000, signal);
	}
}

async function run(topics: Topic[], signal: AbortSignal) {
	const jobs: Promise<void>[] = [];
	if (topics.includes('net')) jobs.push(keepFollowing('net', 'network.interface', signal));
	if (topics.includes('wifi')) {
		const aps = (await wireless().catch(() => [])).filter((i) => i.config.mode === 'ap');
		for (const ap of aps.slice(0, MAX_WIFI))
			jobs.push(keepFollowing('wifi', `hostapd.${ap.ifname}`, signal));
	}
	await Promise.all(jobs);
}

let open = '';
let abort: AbortController | undefined;
let queued = false;

/** Opens the streams the visible page needs and closes the rest. */
function sync() {
	queued = false;
	const topics = (['net', 'wifi'] as const).filter((t) => listeners[t].size);
	const want = document.visibilityState === 'visible' ? topics.join() : '';
	if (want === open) return;
	open = want;
	abort?.abort();
	if (!want) return;
	abort = new AbortController();
	const { signal } = abort;
	// One window holds the streams: two side by side would use up the browser's connections and stall both.
	// The lock waits its turn, so another window takes over when this one closes or hides.
	navigator.locks.request('nyx-push', { signal }, () => run(topics, signal)).catch(() => {});
}

// Deferred, so moving between pages (or a re-read after a change) doesn't close and reopen the same stream.
const queueSync = () => {
	if (queued) return;
	queued = true;
	setTimeout(sync);
};

/** Calls `fn` shortly after the router reports a change in one of `topics`. Returns the unsubscribe. */
export function onPush(topics: Topic[], fn: () => void): () => void {
	// Web Locks exist only over https and on localhost; elsewhere polling carries on alone. The demo has no router.
	if (!topics.length || import.meta.env.MODE === 'demo' || !('locks' in navigator)) return () => {};
	for (const t of topics) listeners[t].add(fn);
	document.addEventListener('visibilitychange', queueSync); // same function, so it is only added once
	queueSync();
	return () => {
		for (const t of topics) listeners[t].delete(fn);
		queueSync();
	};
}
