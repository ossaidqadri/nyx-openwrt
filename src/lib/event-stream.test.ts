import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventNames, follow } from './event-stream';

test('reads event names, also when an event is split across chunks', () => {
	const read = eventNames();
	assert.deepEqual(read('event: interface.up'), []);
	assert.deepEqual(read('date\ndata: {"interface":"wan"}\n\nevent: probe\ndata: {}\n\nev'), [
		'interface.update',
		'probe'
	]);
	assert.deepEqual(read('ent: disassoc\ndata: {}\n\n'), ['disassoc']);
});

test('follows a stream, and tells a refusal from a stream that ended', async () => {
	const real = globalThis.fetch;
	const seen: string[] = [];
	let auth: string | null = null;
	const run = () =>
		follow(
			'network.interface',
			'abc',
			new AbortController().signal,
			() => seen.push('open'),
			(n) => seen.push(n)
		);
	try {
		globalThis.fetch = (async (_url: string, init: RequestInit) => {
			auth = new Headers(init.headers).get('authorization');
			return new Response('event: interface.down\ndata: {}\n\n', {
				headers: { 'content-type': 'text/event-stream' }
			});
		}) as unknown as typeof fetch;
		assert.equal(await run(), true);
		assert.equal(auth, 'Bearer abc');
		assert.deepEqual(seen, ['open', 'interface.down']);
		globalThis.fetch = (async () =>
			Response.json({ error: { code: -13 } })) as unknown as typeof fetch;
		assert.equal(await run(), false);
		assert.equal(seen.length, 2);
	} finally {
		globalThis.fetch = real;
	}
});
