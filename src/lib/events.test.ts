import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseEvents } from './events';

const lines = [
	{ time: 1, msg: "netifd: Interface 'wan' is now down" },
	{ time: 2, msg: 'phy0-ap0: AP-STA-CONNECTED aa:bb:cc:00:00:11 auth_alg=open' },
	{ time: 3, msg: 'dnsmasq-dhcp[1]: DHCPACK(br-lan) 192.168.1.5 aa:bb:cc:00:00:11 tv' },
	{
		time: 4,
		msg: "dropbear[9]: Pubkey auth succeeded for 'root' with ssh-ed25519 key SHA256:x from 10.0.0.2:5555"
	},
	{ time: 5, msg: 'pppd[3]: Timeout waiting for PADO packets' },
	{ time: 6, msg: 'phy1-ap0: AP-STA-DISCONNECTED 02:00:00:00:00:99' }
];

test('picks the lines people care about, newest first, in plain words', () => {
	const names: Record<string, string> = { 'aa:bb:cc:00:00:11': 'TV' };
	const e = parseEvents(lines, { dev: (m) => names[m.toLowerCase()] ?? m });
	assert.deepEqual(
		e.map((x) => [x.time, x.kind, x.text]),
		[
			[6, 'left', '02:00:00:00:00:99 left the Wi-Fi'],
			[5, 'warn', 'The provider did not answer the internet login'],
			[4, 'login', 'root signed in over SSH from 10.0.0.2'],
			[2, 'joined', 'TV joined the Wi-Fi'],
			[1, 'down', 'Network wan went down']
		]
	);
});

test('caps the list', () => {
	assert.equal(parseEvents(lines, {}, 2).length, 2);
});
