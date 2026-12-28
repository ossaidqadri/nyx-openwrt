import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseStatus } from './router-status';

test('only a yes from the router counts as online', () => {
	assert.equal(parseStatus({ result: [0, { online: true }] }), 'online');
	assert.equal(parseStatus({ result: [0, { online: false }] }), 'no-internet');
	assert.equal(parseStatus({ result: [0, { online: null }] }), 'unknown');
	assert.equal(parseStatus({ error: { code: -32002 } }), 'unknown');
	assert.equal(parseStatus(null), 'unknown');
});

/** Runs router/nyx-internet with a fake `ping` that answers only for the given addresses. */
function router() {
	const dir = mkdtempSync(join(tmpdir(), 'nyx-'));
	const cache = join(dir, 'cache');
	const log = join(dir, 'log');
	writeFileSync(log, '');
	return {
		cache,
		pings: () => readFileSync(log, 'utf8').split('\n').filter(Boolean),
		call(up: string[]) {
			const cases = up.length ? `case "$5" in ${up.join('|')}) exit 0 ;; esac\n` : '';
			writeFileSync(join(dir, 'ping'), `#!/bin/sh\necho "$5" >> ${log}\n${cases}exit 1\n`, {
				mode: 0o755
			});
			const out = execFileSync('sh', ['router/nyx-internet', 'call', 'internet'], {
				env: { PATH: `${dir}:${process.env.PATH}`, NYX_CACHE: cache }
			});
			return JSON.parse(String(out)).online;
		}
	};
}
const now = () => Math.floor(Date.now() / 1000);

test('router check: one answering address is enough, none means offline', () => {
	assert.equal(router().call(['8.8.8.8']), true);
	const down = router();
	assert.equal(down.call([]), false);
	assert.equal(down.pings().length, 3);
});

test('router check: a fresh answer is reused, an old or future one is not', () => {
	const r = router();
	writeFileSync(r.cache, `${now()} true\n`);
	assert.equal(r.call([]), true);
	assert.equal(r.pings().length, 0);
	writeFileSync(r.cache, `${now() - 11} true\n`);
	assert.equal(r.call([]), false);
	writeFileSync(r.cache, `${now() + 3600} false\n`);
	assert.equal(r.call(['1.1.1.1']), true);
});
