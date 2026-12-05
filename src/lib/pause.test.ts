import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bedtimeRules, macKey, ownedNames, pauseRules, pauseState, WEEKDAYS } from './pause';
import type { Section } from './uci-values';

const MAC = 'AA:BB:CC:00:00:11';
const asSections = (rs: { name: string; values: Record<string, string> }[]): Section[] =>
	rs.map((r) => ({ name: r.name, type: 'rule', v: r.values }));

test('section name is the MAC without colons, lower case', () => {
	assert.equal(macKey(MAC), 'aabbcc000011');
	assert.deepEqual(ownedNames(MAC)[0], 'nyx_pause_aabbcc000011');
});

test('pause until resumed matches the fw4 options', () => {
	const [r] = pauseRules(MAC, null, new Date());
	assert.equal(r?.name, 'nyx_pause_aabbcc000011');
	assert.deepEqual(r?.values, {
		name: 'Nyx pause aa:bb:cc:00:00:11',
		src: 'lan',
		dest: 'wan',
		src_mac: 'aa:bb:cc:00:00:11',
		proto: 'all',
		target: 'REJECT'
	});
});

test('timed pause is one rule from now to the end, in router local time', () => {
	const now = new Date('2026-12-05T10:00:00Z');
	const rs = pauseRules(MAC, 90, now);
	assert.equal(rs.length, 1);
	assert.deepEqual(
		{ ...rs[0]?.values, name: undefined },
		{
			name: undefined,
			src: 'lan',
			dest: 'wan',
			src_mac: 'aa:bb:cc:00:00:11',
			proto: 'all',
			target: 'REJECT',
			// fw4 reads full timestamps; a date alone would mean midnight and match nothing.
			start_date: '2026-12-05T10:00:00',
			stop_date: '2026-12-05T11:30:00'
		}
	);
});

test('a pause across midnight is still one rule', () => {
	const rs = pauseRules(MAC, 120, new Date('2026-12-05T23:00:00Z'));
	assert.deepEqual(
		rs.map((r) => [r.name, r.values.start_date, r.values.stop_date]),
		[['nyx_pause_aabbcc000011', '2026-12-05T23:00:00', '2026-12-06T01:00:00']]
	);
});

test('bedtime on every night is one rule without weekdays', () => {
	const rs = bedtimeRules(MAC, [...WEEKDAYS], '22:00', '07:00');
	assert.equal(rs.length, 1);
	assert.deepEqual(
		[rs[0]?.name, rs[0]?.values.start_time, rs[0]?.values.stop_time, rs[0]?.values.weekdays],
		['nyx_pause_aabbcc000011_bed', '22:00:00', '07:00:00', undefined]
	);
	assert.equal(rs[0]?.values.target, 'REJECT');
	assert.equal(rs[0]?.values.src_mac, 'aa:bb:cc:00:00:11');
});

test('bedtime across midnight on some nights blocks the next mornings, not the same day', () => {
	const rs = bedtimeRules(MAC, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'], '22:00', '07:00');
	assert.deepEqual(
		rs.map((r) => [r.name, r.values.start_time, r.values.stop_time, r.values.weekdays]),
		[
			['nyx_pause_aabbcc000011_bed', '22:00:00', '23:59:59', 'Mon Tue Wed Thu Sun'],
			['nyx_pause_aabbcc000011_bed2', '00:00:00', '07:00:00', 'Mon Tue Wed Thu Fri']
		]
	);
});

test('an afternoon window on some days stays one rule', () => {
	const rs = bedtimeRules(MAC, ['Sat'], '13:00', '15:00');
	assert.deepEqual(
		rs.map((r) => [r.values.start_time, r.values.stop_time, r.values.weekdays]),
		[['13:00:00', '15:00:00', 'Sat']]
	);
});

test('state is read back from the rules', () => {
	const now = new Date('2026-12-05T10:30:00Z');
	assert.deepEqual(pauseState([], MAC, now), {});
	assert.equal(pauseState(asSections(pauseRules(MAC, null, now)), MAC, now).pause, 'until-resumed');
	const timed = pauseState(asSections(pauseRules(MAC, 60, now)), MAC, now).pause;
	assert.deepEqual(timed, { until: new Date('2026-12-05T11:30:00Z') });
	const later = new Date('2026-12-05T12:00:00Z');
	assert.equal(pauseState(asSections(pauseRules(MAC, 60, now)), MAC, later).pause, 'expired');
	const overnight = pauseState(
		asSections(pauseRules(MAC, 120, new Date('2026-12-05T23:00:00Z'))),
		MAC,
		new Date('2026-12-05T23:30:00Z')
	);
	assert.deepEqual(overnight.pause, { until: new Date('2026-12-06T01:00:00Z') });
	// a split pause written by an older version still reads back
	const old = pauseState(
		[
			{
				name: 'nyx_pause_aabbcc000011_b',
				type: 'rule',
				v: { stop_date: '2026-12-06', stop_time: '01:00:00' }
			}
		],
		MAC,
		new Date('2026-12-05T23:30:00Z')
	);
	assert.deepEqual(old.pause, { until: new Date('2026-12-06T01:00:00Z') });
	const bed = pauseState(asSections(bedtimeRules(MAC, ['Sat', 'Sun'], '21:30', '08:00')), MAC, now);
	assert.deepEqual(bed.bedtime, { days: ['Sat', 'Sun'], start: '21:30', stop: '08:00' });
	// other devices are not affected
	assert.deepEqual(
		pauseState(asSections(pauseRules(MAC, null, now)), 'AA:BB:CC:00:00:12', now),
		{}
	);
});
