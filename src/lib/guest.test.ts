import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeSubnet, guestPlan } from './guest';
import type { Section } from './uci-values';

const S = (name: string, type: string, v: Section['v']): Section => ({ name, type, v });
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
		key: 'welcome-friends'
	});
	const by = (name: string) => ops.find((o) => o.name === name);
	assert.equal(by('guest')?.values.ipaddr, '192.168.3.1');
	assert.deepEqual(by('guest_radio1')?.values, {
		device: 'radio1',
		mode: 'ap',
		network: 'guest',
		ssid: 'Home Guest',
		encryption: 'sae-mixed',
		key: 'welcome-friends',
		isolate: '1'
	});
	assert.deepEqual(by('guest_zone')?.values, {
		name: 'guest',
		network: ['guest'],
		input: 'REJECT',
		output: 'ACCEPT',
		forward: 'REJECT'
	});
	assert.deepEqual(by('guest_wan')?.values, { src: 'guest', dest: 'wan' });
	// nothing forwards guest into lan
	assert.ok(!ops.some((o) => o.values.src === 'guest' && o.values.dest === 'lan'));
	assert.deepEqual(by('guest_dns')?.values.dest_port, '53');
});

test('an existing guest zone is reused, not duplicated', () => {
	const ops = guestPlan({
		network,
		firewall: [...firewall, S('gz', 'zone', { name: 'guest', network: ['other'] })],
		radios: ['radio0'],
		ssid: 'G',
		key: '12345678'
	});
	assert.ok(!ops.some((o) => o.name === 'guest_zone'));
	assert.deepEqual(ops.find((o) => o.name === 'gz')?.values, { network: ['other', 'guest'] });
});
