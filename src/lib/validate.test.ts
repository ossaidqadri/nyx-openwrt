import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toHostLabel } from './validate';

test('device names become host names dnsmasq accepts, or nothing', () => {
	assert.equal(toHostLabel("Sam's iPhone"), 'Sams-iPhone');
	assert.equal(toHostLabel('Living-room-TV'), 'Living-room-TV');
	assert.equal(toHostLabel('my_laptop.local'), 'my-laptop-local');
	assert.equal(toHostLabel('---'), undefined);
	assert.equal(toHostLabel(''), undefined);
});
