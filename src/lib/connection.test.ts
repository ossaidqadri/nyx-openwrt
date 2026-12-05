import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	ADVICE,
	checkConnection,
	classifyWan,
	OFFLINE,
	type Probe,
	STEPS,
	wanNotice
} from './connection';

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
	wanPort: async () => ({ device: 'eth0.2' }),
	exec: async (cmd, args) => {
		if (cmd === '/usr/bin/nslookup') return { code: 0, stdout: 'Address: 1.2.3.4' };
		const bad = (over.bad as string[] | undefined) ?? [];
		return { code: bad.some((h) => args.includes(h)) ? 1 : 0 };
	},
	...over
});
const ids = (s: { id: string; ok: boolean }[]) => s.map((x) => `${x.id}:${x.ok}`);

test('all steps pass; the gateway is not pinged when the internet answers', async () => {
	const r = await checkConnection(probe());
	assert.deepEqual(ids(r), ['link:true', 'address:true', 'internet:true', 'dns:true']);
	// A provider gateway that ignores ping is no failure.
	const quiet = await checkConnection(probe({ bad: ['203.0.113.1'] }));
	assert.deepEqual(ids(quiet), ['link:true', 'address:true', 'internet:true', 'dns:true']);
});

test('a failure stops the check with its advice; the gateway narrows an internet failure', async () => {
	// Gateway silent too: it may just drop ping, so no blame on it, only neutral advice.
	const gw = await checkConnection(probe({ bad: ['1.1.1.1', '203.0.113.1'] }));
	assert.deepEqual(ids(gw), ['link:true', 'address:true', 'internet:false']);
	assert.equal(gw.at(-1)?.advice, OFFLINE);
	const net = await checkConnection(probe({ bad: ['1.1.1.1'] }));
	assert.deepEqual(ids(net), ['link:true', 'address:true', 'gateway:true', 'internet:false']);
	assert.equal(net.at(-1)?.advice, ADVICE.internet);
	const dns = await checkConnection(
		probe({ exec: async (c: string) => (c.includes('nslookup') ? { code: 1 } : { code: 0 }) })
	);
	assert.partialDeepStrictEqual(dns.at(-1), { id: 'dns', ok: false, advice: ADVICE.dns });
});

test('no uplink: the real internet port is checked, or the link step is skipped when unknown', async () => {
	let asked = '';
	const nolink = await checkConnection(
		probe({
			uplink: async () => null,
			carrier: async (d: string) => {
				asked = d;
				return false;
			}
		})
	);
	assert.deepEqual(ids(nolink), ['link:false']);
	assert.equal(asked, 'eth0.2');
	const noaddr = await checkConnection(probe({ uplink: async () => null }));
	assert.deepEqual(ids(noaddr), ['link:true', 'address:false']);
	const unknown = await checkConnection(
		probe({ uplink: async () => null, wanPort: async () => ({}) })
	);
	assert.deepEqual(ids(unknown), ['address:false']);
	const wifi = await checkConnection(
		probe({ uplink: async () => null, wanPort: async () => ({ wifi: 'Cafe', device: 'eth0.2' }) })
	);
	assert.deepEqual(ids(wifi), ['wifi:false']);
	assert.equal(wifi[0]?.detail, 'Cafe');
});

test('a denied ping counts as a failed step, not a crash', async () => {
	const r = await checkConnection(probe({ exec: async () => null }));
	assert.equal(ids(r).at(-1), 'internet:false');
});
