import assert from 'node:assert/strict';
import { test } from 'node:test';
import { busyRadios, readSchedule, scheduleLines, TAG, withSchedule } from './wifi-schedule';

test('off at night on school nights, back on the next morning', () => {
	const lines = scheduleLines({
		radios: ['radio1'],
		days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
		off: '23:30',
		on: '07:00'
	});
	assert.deepEqual(lines, [
		`30 23 * * 0,1,2,3,4 /sbin/wifi down radio1 ${TAG}`,
		`0 7 * * 1,2,3,4,5 /sbin/wifi up radio1 ${TAG}`
	]);
});

test('every day uses *, a same-day window keeps the same days', () => {
	const every = scheduleLines({
		radios: ['radio0'],
		days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
		off: '01:00',
		on: '06:00'
	});
	assert.match(every[0] ?? '', /^0 1 \* \* \* /);
	const sat = scheduleLines({ radios: ['radio0'], days: ['Sat'], off: '13:00', on: '15:00' });
	assert.match(sat[1] ?? '', /^0 15 \* \* 6 /);
});

test('round trip through the crontab keeps other jobs', () => {
	const s = { radios: ['radio0', 'radio1'], days: ['Fri', 'Sat'], off: '22:15', on: '08:00' };
	const tab = withSchedule('0 4 * * * /sbin/reboot\n', s);
	assert.ok(tab.startsWith('0 4 * * * /sbin/reboot\n'));
	assert.deepEqual(readSchedule(tab), s);
	assert.equal(withSchedule(tab, null), '0 4 * * * /sbin/reboot\n');
	assert.equal(readSchedule('0 4 * * * /sbin/reboot'), null);
});

test('radios with an internet uplink or mesh link stay on', () => {
	const busy = busyRadios([
		{ name: 'a', type: 'wifi-iface', v: { device: 'radio1', mode: 'sta' } },
		{ name: 'b', type: 'wifi-iface', v: { device: 'radio0', mode: 'ap', multi_ap: '1' } },
		{ name: 'c', type: 'wifi-iface', v: { device: 'radio2', mode: 'ap' } },
		{ name: 'd', type: 'wifi-iface', v: { device: 'radio3', mode: 'sta', disabled: '1' } }
	]);
	assert.deepEqual([...busy.keys()].sort(), ['radio0', 'radio1']);
});
