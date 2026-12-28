import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMap, inCidr, type MapInput, quality } from './topology';

const base: MapInput = {
	uplink: { name: 'wan', proto: 'pppoe', ip: '100.72.1.9' },
	router: { name: 'Demo', model: 'Demo AC1200', firmware: 'OpenWrt 25.12' },
	radios: [
		{ ssid: 'Home-5G', band: '5 GHz', mode: 'AP', channel: 36 },
		{ ssid: 'Home-2.4G', band: '2.4 GHz', mode: 'AP', channel: 6 },
		{ ssid: 'Guest', band: '2.4 GHz', mode: 'AP', channel: 6 }
	],
	devices: [
		{ mac: 'a', name: 'TV', ip: '192.168.1.2', band: '5 GHz', signal: -50 },
		{ mac: 'b', name: 'Plug', ip: '192.168.1.3', band: '2.4 GHz', signal: -75 },
		{ mac: 'c', name: 'NAS', ip: '192.168.1.4' },
		{ mac: 'd', name: 'Camera', ip: '192.168.3.7' },
		{ mac: 'e', name: 'Mystery', ip: '10.9.9.9' },
		{ mac: 'bh', name: 'sat-backhaul', ip: '192.168.1.5', band: '5 GHz', signal: -60 },
		{ mac: 'lap', name: 'Laptop', ip: '192.168.1.9' }
	],
	networks: [
		{ name: 'lan', cidr: '192.168.1.1/24' },
		{ name: 'iot', cidr: '192.168.3.1/24' },
		{ name: 'wan', cidr: '100.72.1.9/10' }
	],
	satellites: [{ name: 'Satellite', online: true, link: -58, macs: ['BH'] }],
	satelliteDevices: [
		{ mac: 'LAP', name: 'Laptop', on: 'Satellite', signal: -62 },
		{ mac: 'a', name: 'TV', on: 'Main router', signal: -50 }
	]
};

test('quality words follow signal strength', () => {
	assert.equal(quality(-50), 'great');
	assert.equal(quality(-65), 'good');
	assert.equal(quality(-80), 'weak');
});

test('inCidr', () => {
	assert.ok(inCidr('192.168.1.200', '192.168.1.1/24'));
	assert.ok(!inCidr('192.168.2.1', '192.168.1.1/24'));
	assert.ok(!inCidr('', '192.168.1.1/24'));
});

test('bands carry their networks, channel and devices; backhaul is not a device', () => {
	const m = buildMap(base);
	assert.deepEqual(
		m.bands.map((b) => [b.band, b.channel, b.ssids, b.devices.map((d) => d.name)]),
		[
			['2.4 GHz', 6, ['Home-2.4G', 'Guest'], ['Plug']],
			['5 GHz', 36, ['Home-5G'], ['TV']]
		]
	);
	assert.equal(m.bands[0]?.devices[0]?.quality, 'weak');
});

test('wired devices group by the network they belong to, lan first, unknown last', () => {
	const m = buildMap(base);
	assert.deepEqual(
		m.wired.map((w) => [w.network, w.devices.map((d) => d.name)]),
		[
			['lan', ['NAS']],
			['iot', ['Camera']],
			['', ['Mystery']]
		]
	);
});

test('satellites list only their own devices; total counts everything once', () => {
	const m = buildMap(base);
	assert.deepEqual(
		m.satellites[0]?.devices.map((d) => [d.name, d.ip]),
		[['Laptop', '192.168.1.9']]
	);
	assert.equal(m.total, 6);
});

test('internet: protocol word, shared-address kind, Wi-Fi uplink', () => {
	const m = buildMap(base);
	assert.equal(m.internet.via, 'PPPoE');
	assert.equal(m.internet.kind, 'cgnat');
	const w = buildMap({
		...base,
		uplink: { name: 'cafeup', proto: 'dhcp', ip: '192.168.43.20', device: 'phy1-sta0' },
		radios: [
			...base.radios,
			{ dev: 'phy1-sta0', ssid: 'Cafe', band: '2.4 GHz', mode: 'Uplink', signal: -66 }
		]
	});
	assert.equal(w.internet.via, 'Wi-Fi');
	assert.deepEqual(w.internet.wifi, { ssid: 'Cafe', signal: -66 });
	assert.equal(buildMap({ ...base, uplink: null }).internet.online, false);
	assert.equal(m.internet.online, true);
	assert.equal(buildMap({ ...base, noInternet: true }).internet.online, false);
});

test('an access point gathers the devices seen on its port; unknown ports stay with the cable devices', () => {
	const m = buildMap({
		...base,
		devices: [...base.devices, { mac: 'ap1', name: 'Hall-AP', ip: '192.168.1.2' }],
		accessPoints: [{ mac: 'AP1', name: 'Hall-AP', ip: '192.168.1.2' }],
		ports: new Map([
			['ap1', 'LAN 2'],
			['c', 'LAN 2'],
			['d', 'LAN 4']
		])
	});
	assert.deepEqual(
		m.accessPoints.map((a) => [a.name, a.port, a.devices.map((d) => d.name)]),
		[['Hall-AP', 'LAN 2', ['NAS']]]
	);
	// The access point is a box, not a device; Camera keeps its own port; Mystery has none.
	assert.deepEqual(
		m.wired.map((w) => [w.network, w.devices.map((d) => [d.name, d.port])]),
		[
			['iot', [['Camera', 'LAN 4']]],
			['', [['Mystery', undefined]]]
		]
	);
	assert.equal(m.total, 6);
});

test('the only access point lists unseen devices on its network as unconfirmed', () => {
	const m = buildMap({
		...base,
		accessPoints: [{ mac: 'ap1', name: 'Hall-AP', ip: '192.168.1.2' }]
	});
	assert.equal(m.accessPoints[0]?.port, undefined);
	assert.deepEqual(m.accessPoints[0]?.devices, []);
	assert.deepEqual(
		m.accessPoints[0]?.unsure.map((d) => d.name),
		['NAS']
	);
	// Camera is on another network and Mystery on none, so neither is guessed onto the access point.
	assert.deepEqual(
		m.wired.map((w) => [w.network, w.devices.map((d) => d.name)]),
		[
			['iot', ['Camera']],
			['', ['Mystery']]
		]
	);
	assert.equal(m.total, 6);
});

test('a device seen on another port stays with cable even with one access point', () => {
	const m = buildMap({
		...base,
		accessPoints: [{ mac: 'ap1', name: 'Hall-AP', ip: '192.168.1.2' }],
		ports: new Map([['c', 'LAN 3']])
	});
	assert.deepEqual(m.accessPoints[0]?.unsure, []);
	assert.deepEqual(
		m.wired[0]?.devices.map((d) => [d.name, d.port]),
		[['NAS', 'LAN 3']]
	);
});

test('with several access points and no ports, nobody is guessed onto one', () => {
	const m = buildMap({
		...base,
		accessPoints: [
			{ mac: 'ap1', name: 'Hall-AP', ip: '192.168.1.2' },
			{ mac: 'ap2', name: 'Loft-AP', ip: '192.168.1.3' }
		]
	});
	assert.ok(m.accessPoints.every((a) => !a.devices.length && !a.unsure.length));
	assert.equal(m.wired[0]?.devices[0]?.name, 'NAS');
});
