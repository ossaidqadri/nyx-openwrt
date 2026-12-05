import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeSubnet, guestPlan, validPassphrase } from './guest';
import type { Section, UciOp } from './uci-values';

const S = (name: string, type: string, v: Section['v']): Section => ({ name, type, v });
const valuesOf = (ops: UciOp[], name: string) => {
	const o = ops.find((x) => 'section' in x && x.section === name);
	return o && 'values' in o ? o.values : undefined;
};
const network = [
	S('lan', 'interface', { proto: 'static', ipaddr: '192.168.1.1', netmask: '255.255.255.0' }),
	S('iot', 'interface', { proto: 'static', ipaddr: '192.168.2.1/24' }),
	S('wan', 'interface', { proto: 'pppoe' })
];
const firewall = [
	S('z1', 'zone', { name: 'lan', network: ['lan'] }),
	S('z2', 'zone', { name: 'wan', network: ['wan'] })
];

test('picks the first free 192.168.N.0/24', () => {
	assert.equal(freeSubnet(['192.168.1.1/24', '192.168.2.1/24']), '192.168.3.1');
	assert.equal(freeSubnet([]), '192.168.2.1');
});

test('guest plan: bridge, subnet, DHCP, isolated Wi-Fi per radio, zone that only reaches the internet', () => {
	const ops = guestPlan({
		network,
		firewall,
		radios: ['radio0', 'radio1'],
		ssid: 'Home Guest',
		key: 'welcome-friends',
		live: []
	});
	assert.equal(valuesOf(ops, 'guest')?.ipaddr, '192.168.3.1');
	assert.deepEqual(valuesOf(ops, 'guest_radio1'), {
		device: 'radio1',
		mode: 'ap',
		network: 'guest',
		ssid: 'Home Guest',
		encryption: 'sae-mixed',
		key: 'welcome-friends',
		isolate: '1'
	});
	assert.deepEqual(valuesOf(ops, 'guest_zone'), {
		name: 'guest',
		network: ['guest'],
		input: 'REJECT',
		output: 'ACCEPT',
		forward: 'REJECT'
	});
	assert.deepEqual(valuesOf(ops, 'guest_wan'), { src: 'guest', dest: 'wan' });
	// nothing forwards guest into lan
	assert.ok(!ops.some((o) => 'values' in o && o.values.src === 'guest' && o.values.dest === 'lan'));
	assert.deepEqual(valuesOf(ops, 'guest_dns')?.dest_port, '53');
});

test('an existing guest zone is reused but made internet-only, and its way into lan removed', () => {
	const ops = guestPlan({
		network,
		firewall: [
			...firewall,
			S('gz', 'zone', { name: 'guest', network: ['other'], input: 'ACCEPT', forward: 'ACCEPT' }),
			S('f1', 'forwarding', { src: 'guest', dest: 'lan' })
		],
		radios: ['radio0'],
		ssid: 'G',
		key: '12345678',
		live: []
	});
	assert.ok(!ops.some((o) => 'section' in o && o.section === 'guest_zone'));
	assert.deepEqual(valuesOf(ops, 'gz'), {
		network: ['other', 'guest'],
		input: 'REJECT',
		forward: 'REJECT'
	});
	assert.deepEqual(
		ops.find((o) => 'section' in o && o.section === 'f1'),
		{ op: 'delete', config: 'firewall', section: 'f1' }
	);
});

test('a subnet a DHCP uplink got from upstream is not reused', () => {
	const ops = guestPlan({
		network,
		firewall,
		radios: ['radio0'],
		ssid: 'G',
		key: '12345678',
		live: ['192.168.3.20/24']
	});
	assert.equal(
		valuesOf(ops, 'guest') &&
			(
				ops.find((o) => 'section' in o && o.section === 'guest') as {
					values: Record<string, string>;
				}
			).values.ipaddr,
		'192.168.4.1'
	);
});

test('netmask and overlap both ways: a down /16 or a small /28 inside a candidate both block it', () => {
	// every 192.168.x.0/24 sits inside a down 192.168.0.0/16: refuse rather than overlap it
	assert.throws(
		() =>
			guestPlan({
				network: [S('big', 'interface', { ipaddr: '192.168.0.1', netmask: '255.255.0.0' })],
				firewall,
				radios: ['radio0'],
				ssid: 'G',
				key: '12345678',
				live: []
			}),
		/No free/
	);
	assert.equal(freeSubnet(['192.168.0.0/16']), null);
	assert.equal(freeSubnet(['192.168.2.16/28']), '192.168.3.1');
});

test('passphrases are printable ASCII, 8 to 63', () => {
	assert.ok(validPassphrase('welcome-friends'));
	assert.ok(!validPassphrase('café-guest'));
	assert.ok(!validPassphrase('short'));
	assert.ok(!validPassphrase('x'.repeat(64)));
});
