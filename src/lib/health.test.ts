import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Facts, healthCheck } from './health';
import type { Section } from './uci';

const sec = (name: string, type: string, v: Section['v'] = {}): Section => ({ name, type, v });
const clean: Facts = {
	firewall: [
		sec('d0', 'defaults', { input: 'REJECT', flow_offloading: '0' }),
		sec('z_lan', 'zone', { name: 'lan', input: 'ACCEPT' }),
		sec('z_wan', 'zone', { name: 'wan', input: 'REJECT' }),
		sec('r0', 'rule', { name: 'Allow-Ping', src: 'wan', proto: 'icmp', target: 'ACCEPT' })
	],
	wireless: [
		sec('wifinet0', 'wifi-iface', {
			mode: 'ap',
			ssid: 'Home',
			encryption: 'sae-mixed',
			key: 'correct horse 7'
		})
	],
	zapret: false,
	sqm: false
};
const ids = (f: Facts) => healthCheck(f).map((x) => x.id);
const withFw = (...s: Section[]): Facts => ({ ...clean, firewall: [...clean.firewall, ...s] });
const withWifi = (v: Section['v']): Facts => ({
	...clean,
	wireless: [sec('wifinet0', 'wifi-iface', { mode: 'ap', ssid: 'Home', ...v })]
});

/** The first staged op of the first finding, loosely typed for checking one field. */
const firstOp = (f: ReturnType<typeof healthCheck>) =>
	f[0]?.fix?.ops[0] as { values?: unknown; option?: unknown } | undefined;

test('a tidy router has no findings', () => assert.deepEqual(ids(clean), []));

test('admin ports open from the internet', () => {
	const bad = withFw(
		sec('r1', 'rule', { src: 'wan', target: 'ACCEPT', dest_port: '22', proto: 'tcp' })
	);
	assert.deepEqual(ids(bad), ['wan-admin-r1']);
	assert.deepEqual(firstOp(healthCheck(bad))?.values, { enabled: '0' });
	// switched off, forwarded to a LAN host (has dest), or another port: fine
	assert.deepEqual(
		ids(withFw(sec('r1', 'rule', { src: 'wan', target: 'ACCEPT', dest_port: '22', enabled: '0' }))),
		[]
	);
	assert.deepEqual(
		ids(withFw(sec('r1', 'rule', { src: 'wan', dest: 'lan', target: 'ACCEPT', dest_port: '22' }))),
		[]
	);
	assert.deepEqual(
		ids(withFw(sec('r1', 'rule', { src: 'wan', target: 'ACCEPT', dest_port: '51820' }))),
		[]
	);
	const zone: Facts = {
		...clean,
		firewall: [sec('z_wan', 'zone', { name: 'wan', input: 'ACCEPT' })]
	};
	assert.deepEqual(ids(zone), ['wan-input']);
});

test('WPS', () => {
	const f = withWifi({ encryption: 'psk2', key: 'long enough pass', wps_pushbutton: '1' });
	assert.deepEqual(ids(f), ['wps-wifinet0']);
	assert.equal(firstOp(healthCheck(f))?.option, 'wps_pushbutton');
	assert.deepEqual(
		ids(withWifi({ encryption: 'psk2', key: 'long enough pass', wps_pushbutton: '0' })),
		[]
	);
});

test('open and outdated Wi-Fi security', () => {
	const open = healthCheck(withWifi({ encryption: 'none' }));
	assert.deepEqual(
		open.map((x) => x.id),
		['crypto-wifinet0']
	);
	assert.equal(open[0]?.fix, undefined); // needs a password from the owner
	for (const e of ['psk', 'psk-mixed', 'psk2+tkip', 'psk-mixed+tkip+ccmp', 'wep'])
		assert.deepEqual(
			ids(withWifi({ encryption: e, key: 'long enough pass' })),
			['crypto-wifinet0'],
			e
		);
	const tkip = healthCheck(withWifi({ encryption: 'psk2+tkip', key: 'long enough pass' }));
	assert.deepEqual(firstOp(tkip)?.values, { encryption: 'psk2' });
	// WEP keeps a key index in `key`; enterprise has no key: no one-click fix, it would take the network down.
	assert.equal(
		healthCheck(withWifi({ encryption: 'wep-open', key: '1', key1: 'abcde' }))[0]?.fix,
		undefined
	);
	assert.equal(healthCheck(withWifi({ encryption: 'wpa2+tkip' }))[0]?.fix, undefined);
	assert.ok(healthCheck(withWifi({ encryption: 'psk', key: 'long enough pass' }))[0]?.fix);
	for (const e of ['psk2', 'psk2+ccmp', 'sae', 'sae-mixed', 'owe'])
		assert.deepEqual(ids(withWifi({ encryption: e, key: 'long enough pass' })), [], e);
	// a disabled network or a client uplink is not a risk to the owner's devices
	assert.deepEqual(ids(withWifi({ encryption: 'none', disabled: '1' })), []);
	assert.deepEqual(ids(withWifi({ encryption: 'none', mode: 'sta' })), []);
});

test('known-weak password', () => {
	assert.deepEqual(ids(withWifi({ encryption: 'psk2', key: 'Password1' })), ['weak-wifinet0']);
	assert.deepEqual(ids(withWifi({ encryption: 'psk2', key: '12345678' })), ['weak-wifinet0']);
	assert.deepEqual(ids(withWifi({ encryption: 'psk2', key: 'purple-kettle-47' })), []);
});

test('guest network forwarding into the main network', () => {
	const bad = withFw(sec('f1', 'forwarding', { src: 'guest', dest: 'lan' }));
	assert.deepEqual(ids(bad), ['guest-f1']);
	assert.deepEqual(firstOp(healthCheck(bad))?.values, { enabled: '0' });
	assert.deepEqual(ids(withFw(sec('f1', 'forwarding', { src: 'guest', dest: 'wan' }))), []);
	assert.deepEqual(ids(withFw(sec('f1', 'forwarding', { src: 'lan', dest: 'wan' }))), []);
	assert.deepEqual(
		ids(withFw(sec('f1', 'forwarding', { src: 'guest', dest: 'lan', enabled: '0' }))),
		[]
	);
});

test('flow offloading with zapret or SQM', () => {
	const offload = (f: Partial<Facts>): Facts => ({
		...clean,
		...f,
		firewall: [sec('d0', 'defaults', { flow_offloading: '1' })]
	});
	assert.deepEqual(ids(offload({})), []);
	assert.deepEqual(ids(offload({ zapret: true })), ['offload']);
	assert.deepEqual(ids(offload({ sqm: true })), ['offload']);
	assert.deepEqual(firstOp(healthCheck(offload({ sqm: true })))?.values, {
		flow_offloading: '0',
		flow_offloading_hw: '0'
	});
	assert.deepEqual(
		ids({
			...offload({ zapret: true }),
			firewall: [sec('d0', 'defaults', { flow_offloading: '0' })]
		}),
		[]
	);
});
