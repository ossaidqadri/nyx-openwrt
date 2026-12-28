import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphDevices } from './graph-devices';

test('IPv4 and IPv6 of one line share a device: one entry, or the graphs page crashes on a duplicate key', () => {
	assert.deepEqual(
		graphDevices([
			{ name: 'lan', up: true, device: 'br-lan' },
			{ name: 'wan', up: true, device: 'pppoe-wan', gateway: '203.0.113.1' },
			{ name: 'wan_6', up: true, device: 'pppoe-wan', gateway: 'fe80::1' },
			{ name: 'wwan', up: false, device: 'phy1-sta0' },
			{ name: 'vpn', up: true }
		]),
		[
			{ name: 'lan', dev: 'br-lan', uplink: false },
			{ name: 'wan', dev: 'pppoe-wan', uplink: true }
		]
	);
});
