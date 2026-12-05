import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bedtimeRule, macKey, ownedNames, pauseRules, pauseState } from './pause';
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

test('timed pause is one rule with a UTC date and time window', () => {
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
			utc_time: '1',
			start_date: '2026-12-05',
			stop_date: '2026-12-05',
			start_time: '10:00:00',
			stop_time: '11:30:00'
		}
	);
});

test('a pause that crosses UTC midnight becomes two rules', () => {
	const rs = pauseRules(MAC, 120, new Date('2026-12-05T23:00:00Z'));
	assert.deepEqual(
		rs.map((r) => r.name),
		['nyx_pause_aabbcc000011_a', 'nyx_pause_aabbcc000011_b']
	);
	assert.deepEqual(rs[0]?.values.stop_time, '23:59:59');
	assert.deepEqual(
		[rs[1]?.values.start_date, rs[1]?.values.start_time, rs[1]?.values.stop_time],
		['2026-12-06', '00:00:00', '01:00:00']
	);
});

test('bedtime uses local time and weekdays', () => {
	const r = bedtimeRule(MAC, ['Fri', 'Mon', 'Sun'], '22:00', '07:00');
	assert.equal(r.name, 'nyx_pause_aabbcc000011_bed');
	assert.equal(r.values.start_time, '22:00:00');
	assert.equal(r.values.stop_time, '07:00:00');
	assert.equal(r.values.utc_time, '0');
	assert.equal(r.values.weekdays, 'Mon Fri Sun'); // week order, not click order
	assert.equal(r.values.src_mac, 'aa:bb:cc:00:00:11');
	assert.equal(r.values.target, 'REJECT');
	assert.equal(r.values.src, 'lan');
	assert.equal(r.values.dest, 'wan');
	// every day: no weekdays option at all
	assert.equal(
		bedtimeRule(MAC, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], '22:00', '07:00').values
			.weekdays,
		undefined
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
	const split = pauseState(
		asSections(pauseRules(MAC, 120, new Date('2026-12-05T23:00:00Z'))),
		MAC,
		new Date('2026-12-05T23:30:00Z')
	);
	assert.deepEqual(split.pause, { until: new Date('2026-12-06T01:00:00Z') });
	const bed = pauseState(
		asSections([bedtimeRule(MAC, ['Sat', 'Sun'], '21:30', '08:00')]),
		MAC,
		now
	);
	assert.deepEqual(bed.bedtime, { days: ['Sat', 'Sun'], start: '21:30', stop: '08:00' });
	// other devices are not affected
	assert.deepEqual(
		pauseState(asSections(pauseRules(MAC, null, now)), 'AA:BB:CC:00:00:12', now),
		{}
	);
});
