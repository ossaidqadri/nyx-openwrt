import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeSubnet, type GuestOp, guestPlan } from './guest';
import type { Section } from './uci-values';

const S = (name: string, type: string, v: Section['v']): Section => ({ name, type, v });
const valuesOf = (ops: GuestOp[], name: string) => {
	const o = ops.find((x) => x.name === name);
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
	assert.ok(!ops.some((o) => o.name === 'guest_zone'));
	assert.deepEqual(valuesOf(ops, 'gz'), {
		network: ['other', 'guest'],
		input: 'REJECT',
		forward: 'REJECT'
	});
	assert.deepEqual(
		ops.find((o) => o.name === 'f1'),
		{ op: 'delete', config: 'firewall', name: 'f1' }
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
			(ops.find((o) => o.name === 'guest') as { values: Record<string, string> }).values.ipaddr,
		'192.168.4.1'
	);
});
