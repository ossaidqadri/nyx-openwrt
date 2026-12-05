import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareRelease, releaseVersion, series, upgradable } from './updates';

test('lists only installed packages whose feed version differs', () => {
	const r = upgradable(
		[
			{ name: 'a', version: '1' },
			{ name: 'b', version: '2' }
		],
		[
			{ name: 'a', version: '1' },
			{ name: 'b', version: '3' },
			{ name: 'c', version: '9' }
		]
	);
	assert.deepEqual(r, [{ name: 'b', version: '3', from: '2' }]);
});

test('compares releases numerically, not as text', () => {
	assert.equal(compareRelease('25.12.10', '25.12.6'), 1);
	assert.equal(compareRelease('25.12.6', '25.12.6'), 0);
	assert.equal(compareRelease('24.10.8', '25.12.0'), -1);
	assert.equal(series('25.12.6'), '25.12');
	assert.equal(releaseVersion('OpenWrt 25.12.6 r33311-981c978eff'), '25.12.6');
});
