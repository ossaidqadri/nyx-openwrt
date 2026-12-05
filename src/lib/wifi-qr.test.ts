import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wifiQrString } from './wifi-qr';

const BS = String.fromCharCode(92); // one backslash, written this way so no tool re-escapes it

test('plain WPA2 network', () =>
	assert.equal(
		wifiQrString({ ssid: 'Home', encryption: 'psk2', key: 'correct horse' }),
		'WIFI:T:WPA;S:Home;P:correct horse;;'
	));

test('escapes backslash, semicolon, comma, colon and quote in name and password', () => {
	const got = wifiQrString({
		ssid: `a;b,c:d"e${BS}f`,
		encryption: 'sae-mixed',
		key: `p;w:d,"${BS}`
	});
	const ssid = `a${BS};b${BS},c${BS}:d${BS}"e${BS}${BS}f`;
	const key = `p${BS};w${BS}:d${BS},${BS}"${BS}${BS}`;
	assert.equal(got, `WIFI:T:WPA;S:${ssid};P:${key};;`);
});

test('hex-only values are quoted', () =>
	assert.equal(
		wifiQrString({ ssid: 'cafe', encryption: 'psk2', key: '12345678' }),
		'WIFI:T:WPA;S:"cafe";P:"12345678";;'
	));

test('WPA3-only, open and hidden', () => {
	assert.equal(
		wifiQrString({ ssid: 'X', encryption: 'sae', key: 'pass word' }),
		'WIFI:T:SAE;S:X;P:pass word;;'
	);
	assert.equal(wifiQrString({ ssid: 'Guest', encryption: 'none' }), 'WIFI:T:nopass;S:Guest;;');
	assert.equal(
		wifiQrString({ ssid: 'Hid', encryption: 'psk2', key: 'longpassword', hidden: true }),
		'WIFI:T:WPA;S:Hid;P:longpassword;H:true;;'
	);
});

test('a 64-hex raw PSK stays unquoted, a hex-looking passphrase is quoted', () => {
	const raw = 'a'.repeat(64);
	assert.match(wifiQrString({ ssid: 'x', encryption: 'psk2', key: raw }), new RegExp(`P:${raw};`));
	assert.match(wifiQrString({ ssid: 'x', encryption: 'psk2', key: 'deadbeef' }), /P:"deadbeef";/);
});
