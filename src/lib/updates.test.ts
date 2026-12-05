import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	compareRelease,
	growthKb,
	imagePackages,
	isCritical,
	parseNotes,
	parseUpgradable,
	releaseVersion,
	series
} from './updates';

test('reads apk list -u, splitting name from version', () => {
	const out = [
		'ath10k-board-qca9888-20261019-r1 mips_24kc {feeds/base} () [upgradable from: ath10k-board-qca9888-20260221-r1]',
		'libubox20260213-2026.11.02~ff13b89e-r1 mips_24kc {feeds/base} (ISC) [upgradable from: libubox20260213-2026.06.19~7dd12784-r1]',
		'nyx-ui-0.28.0-r1 noarch {nyx-ui} (MIT) [upgradable from: nyx-ui-0.27.0-r1]',
		'nyx-ui-0.27.0-r1 noarch {nyx-ui} (MIT) [installed]'
	].join('\n');
	assert.deepEqual(parseUpgradable(out), [
		{ name: 'ath10k-board-qca9888', from: '20260221-r1', to: '20261019-r1' },
		{ name: 'libubox20260213', from: '2026.06.19~7dd12784-r1', to: '2026.11.02~ff13b89e-r1' },
		{ name: 'nyx-ui', from: '0.27.0-r1', to: '0.28.0-r1' }
	]);
});

test('reads package names from an apk database', () => {
	assert.deepEqual(
		[...imagePackages('C:Q1\nP:busybox\nV:1\n\nC:Q2\nP:dnsmasq\nV:2\n')],
		['busybox', 'dnsmasq']
	);
});

test('compares releases numerically, not as text', () => {
	assert.equal(compareRelease('25.12.10', '25.12.6'), 1);
	assert.equal(compareRelease('25.12.6', '25.12.6'), 0);
	assert.equal(compareRelease('24.10.8', '25.12.0'), -1);
	assert.equal(series('25.12.6'), '25.12');
	assert.equal(releaseVersion('OpenWrt 25.12.6 r33311-981c978eff'), '25.12.6');
});

test('upgrade growth is new minus old size, never negative, unknown when a size is missing', () => {
	const [a, i] = [
		[
			{ name: 'x', sizeKb: 1500 },
			{ name: 'y', sizeKb: 10 }
		],
		[
			{ name: 'x', sizeKb: 1480 },
			{ name: 'y', sizeKb: 20 }
		]
	];
	assert.equal(growthKb(['x', 'y'], a, i), 20);
	assert.equal(growthKb(['x'], a, [{ name: 'x' }]), undefined);
});

test('keeps wifi, internet and web UI parts out of one-click upgrades, whatever their origin', () => {
	for (const n of [
		'wpad-mbedtls',
		'ppp-mod-pppoe',
		'luci-app-nlbwmon',
		'dnsmasq',
		'kmod-ath10k-ct'
	])
		assert.equal(isCritical(n), true, n);
	for (const n of ['zerotier', 'nyx-ui', 'zapret', 'https-dns-proxy'])
		assert.equal(isCritical(n), false, n);
});

test('keeps the New and Fixed lists of a release and drops the install line and changelog link', () => {
	const body =
		'### New\n\n- One\n- Two\n\n### Fixed\n\n- Three\n\n**Install or upgrade:** `apk add x`\n\n**Full changelog:** https://x';
	assert.deepEqual(parseNotes('0.30.0', body), {
		version: '0.30.0',
		sections: [
			{ title: 'New', items: ['One', 'Two'] },
			{ title: 'Fixed', items: ['Three'] }
		]
	});
});
