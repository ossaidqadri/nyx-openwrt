import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVICE, checkConnection, classifyWan, type Probe, STEPS, wanNotice } from './connection';

test('classifies the WAN address', () => {
	assert.equal(classifyWan('100.80.1.2'), 'cgnat');
	assert.equal(classifyWan('100.64.0.1'), 'cgnat');
	assert.equal(classifyWan('100.128.0.1'), 'public'); // just above 100.127
	assert.equal(classifyWan('100.63.255.255'), 'public');
	assert.equal(classifyWan('192.168.0.5'), 'private');
	assert.equal(classifyWan('10.1.2.3'), 'private');
	assert.equal(classifyWan('172.16.0.1'), 'private');
	assert.equal(classifyWan('172.32.0.1'), 'public');
	assert.equal(classifyWan('203.0.113.9'), 'public');
	assert.equal(classifyWan(undefined), 'none');
	assert.equal(classifyWan('not an ip'), 'none');
	assert.equal(classifyWan('1.2.3'), 'none');
});

test('only shared and double NAT get a notice', () => {
	assert.equal(wanNotice('public'), null);
	assert.equal(wanNotice('none'), null);
	assert.match(String(wanNotice('cgnat')?.title), /shares one public address/);
	assert.match(String(wanNotice('private')?.title), /Another router/);
});

const probe = (over: Partial<Record<string, unknown>> = {}): Probe => ({
	uplink: async () => ({ device: 'eth0', ip: '203.0.113.9', gateway: '203.0.113.1' }),
	carrier: async () => true,
	exec: async (cmd, args) => {
		if (cmd === '/usr/bin/nslookup') return { code: 0, stdout: 'Address: 1.2.3.4' };
		const bad = over.badHost as string | undefined;
		return { code: bad && args.includes(bad) ? 1 : 0 };
	},
	...over
});
const ids = (s: { id: string; ok: boolean }[]) => s.map((x) => `${x.id}:${x.ok}`);

test('all steps pass in order', async () => {
	const r = await checkConnection(probe());
	assert.deepEqual(
		ids(r),
		STEPS.map((s) => `${s.id}:true`)
	);
});

test('stops at the first failure with its advice', async () => {
	const gw = await checkConnection(probe({ badHost: '203.0.113.1' }));
	assert.deepEqual(ids(gw), ['link:true', 'address:true', 'gateway:false']);
	assert.equal(gw.at(-1)?.advice, ADVICE.gateway);
	const net = await checkConnection(probe({ badHost: '1.1.1.1' }));
	assert.partialDeepStrictEqual(net.at(-1), { id: 'internet', ok: false, advice: ADVICE.internet });
	const dns = await checkConnection(
		probe({ exec: async (c: string) => (c.includes('nslookup') ? { code: 1 } : { code: 0 }) })
	);
	assert.partialDeepStrictEqual(dns.at(-1), { id: 'dns', ok: false, advice: ADVICE.dns });
});

test('cable unplugged and no address', async () => {
	const nolink = await checkConnection(
		probe({ uplink: async () => null, carrier: async () => false })
	);
	assert.deepEqual(ids(nolink), ['link:false']);
	const noaddr = await checkConnection(
		probe({ uplink: async () => null, carrier: async () => true })
	);
	assert.deepEqual(ids(noaddr), ['link:true', 'address:false']);
});

test('a denied ping counts as a failed step, not a crash', async () => {
	const r = await checkConnection(probe({ exec: async () => null }));
	assert.equal(ids(r).at(-1), 'gateway:false');
});
