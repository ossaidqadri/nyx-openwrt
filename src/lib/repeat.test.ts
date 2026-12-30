import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repeat } from './repeat';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('refreshing during a slow read keeps one loop and drops the old result', async () => {
	let started = 0;
	const stored: number[] = [];
	const loop = repeat(async (current) => {
		const n = ++started;
		await sleep(20);
		if (current()) stored.push(n);
	}, 100);
	loop.now();
	loop.now();
	await sleep(60);
	assert.equal(started, 3);
	assert.deepEqual(stored, [3]);
	await sleep(100); // one interval later: one more read, not three
	assert.equal(started, 4);
	loop.stop();
	await sleep(150);
	assert.equal(started, 4);
});
