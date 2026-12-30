/** Event names in a server-sent-events body. Keeps a partial event until the rest arrives. */
export function eventNames() {
	let buf = '';
	return (chunk: string): string[] => {
		const blocks = (buf + chunk).split('\n\n');
		buf = blocks.pop() ?? '';
		return blocks.flatMap((b) => /^event: (.+)$/m.exec(b)?.[1] ?? []);
	};
}

/**
 * Follows one ubus object's notifications until the router closes the stream or `signal` aborts.
 * EventSource can't send the session header, so this reads the stream with fetch.
 * Resolves false if the router refused (older permissions file, no such object), true if a stream ran and ended.
 */
export async function follow(
	object: string,
	session: string,
	signal: AbortSignal,
	onOpen: () => void,
	onEvent: (name: string) => void
): Promise<boolean> {
	const res = await fetch(`/ubus/subscribe/${object}`, {
		headers: { Authorization: `Bearer ${session}` },
		signal
	});
	// uhttpd reports errors as 200 with a JSON body.
	if (!res.ok || !res.body || !res.headers.get('content-type')?.startsWith('text/event-stream')) {
		await res.body?.cancel();
		return false;
	}
	onOpen();
	const names = eventNames();
	const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return true;
		for (const n of names(value)) onEvent(n);
	}
}
