import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTopology, countDevices } from './topology';

const input = {
	uplink: { name: 'wan', ip: '203.0.113.9' },
	routerName: 'Demo',
	radios: [
		{ ssid: 'Home-5G', band: '5 GHz', mode: 'AP' as const },
		{ ssid: 'Home-2.4G', band: '2.4 GHz', mode: 'AP' as const },
		{ ssid: 'Guest', band: '2.4 GHz', mode: 'AP' as const }
	],
	devices: [
		{ mac: 'a', name: 'TV', ip: '192.168.1.2', band: '5 GHz', signal: -50 },
		{ mac: 'b', name: 'Plug', ip: '192.168.1.3', band: '2.4 GHz' },
		{ mac: 'c', name: '', ip: '192.168.1.4' }
	]
};

test('internet, router, bands with their devices, wired group', () => {
	const t = buildTopology(input);
	assert.equal(t.kind, 'internet');
	assert.equal(t.detail, '203.0.113.9');
	const router = t.children[0];
	assert.equal(router?.label, 'Demo');
	assert.deepEqual(
		router?.children.map((c) => c.label),
		['5 GHz', '2.4 GHz', 'Wired or not on Wi-Fi']
	);
	assert.equal(router?.children[1]?.detail, 'Home-2.4G, Guest');
	assert.deepEqual(
		router?.children[0]?.children.map((d) => [d.label, d.detail]),
		[['TV', '192.168.1.2, -50 dBm']]
	);
	assert.equal(router?.children[2]?.children[0]?.label, 'Unknown device');
	assert.equal(countDevices(t), 3);
});

test('no wired devices means no wired node; no internet is said plainly', () => {
	const t = buildTopology({ ...input, uplink: null, devices: input.devices.slice(0, 2) });
	assert.equal(t.label, 'Internet (not connected)');
	assert.deepEqual(
		t.children[0]?.children.map((c) => c.kind),
		['band', 'band']
	);
});

test('a device on a band with no network still appears', () => {
	const t = buildTopology({
		...input,
		radios: [],
		devices: [{ mac: 'a', name: 'X', ip: '', band: '5 GHz' }]
	});
	assert.equal(t.children[0]?.children[0]?.children[0]?.label, 'X');
});

test('an uplink over Wi-Fi names the network', () => {
	const t = buildTopology({
		...input,
		uplink: { name: 'wwan' },
		radios: [{ ssid: 'Neighbour', band: '2.4 GHz', mode: 'Uplink' }],
		devices: []
	});
	assert.equal(t.detail, 'through Wi-Fi Neighbour');
});
