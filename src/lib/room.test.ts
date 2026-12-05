import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAvailable, roomCheck } from './room';

test('refuses a package that would leave under 1 MB free', () => {
	const r = roomCheck(3000, 2500);
	assert.equal(r.ok, false);
	assert.match(r.message, /Not enough room/);
	assert.equal(roomCheck(3000, 1900).ok, true);
	assert.equal(roomCheck(3000, 1976).ok, true); // exactly 1 MB left is allowed
	assert.equal(roomCheck(3000, 1977).ok, false);
});

test('an unknown size is never refused, but says so', () => {
	const r = roomCheck(500);
	assert.equal(r.ok, true);
	assert.match(r.message, /not known/);
});

test('reads apk JSON with sizes and the old line format', () => {
	const ok = (n: string) => /^[a-z]/.test(n);
	const json = JSON.stringify([
		{ name: 'curl', version: '8', description: 'fetch', 'installed-size': 2048000 },
		{ name: 'nosize', version: '1' },
		{ name: 'Bad Name', version: '1' }
	]);
	assert.deepEqual(parseAvailable(json, ok), [
		{ name: 'curl', version: '8', desc: 'fetch', sizeKb: 2000 },
		{ name: 'nosize', version: '1', desc: '', sizeKb: undefined }
	]);
	assert.deepEqual(parseAvailable('htop - 3.3 - viewer\n', ok), [
		{ name: 'htop', version: '3.3', desc: 'viewer' }
	]);
	assert.deepEqual(parseAvailable('[broken', ok), []);
});
