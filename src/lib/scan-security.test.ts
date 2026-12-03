// Run with `bun src/lib/scan-security.test.ts`.
import assert from 'node:assert/strict';
import { scanSecurity } from './scan-security';

// Captured from the live router (25.12): a WPA/WPA2-PSK network with no description.
assert.deepEqual(scanSecurity({ enabled: true, wpa: [1, 2], authentication: ['psk'] }), {
	uci: 'psk2',
	text: 'WPA/WPA2 PSK'
});
assert.equal(scanSecurity({ enabled: true, wpa: [3], authentication: ['sae'] }).uci, 'sae');
assert.equal(
	scanSecurity({ enabled: true, wpa: [2, 3], authentication: ['psk', 'sae'] }).uci,
	'psk2'
);
assert.equal(scanSecurity({ enabled: true, wpa: [2], authentication: ['802.1x'] }).uci, '');
assert.equal(scanSecurity({ enabled: false }).uci, 'none');
assert.equal(scanSecurity({ description: 'WPA2 PSK (CCMP)' }).uci, 'psk2');
assert.equal(scanSecurity({ description: 'none' }).uci, 'none');
