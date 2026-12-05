import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import {
	appendCapped,
	CAP,
	diffEntries,
	type Entry,
	forgetJournal,
	inverse,
	noteOption,
	noteSection,
	parseHistory
} from './history';

const NOW = new Date('2026-12-05T10:00:00Z');
beforeEach(() => forgetJournal());

test('an option change keeps its old value and undoes to it', () => {
	noteOption('network', 'lan', 'ipaddr', '192.168.1.1');
	const [e] = diffEntries({ network: [['set', 'lan', 'ipaddr', '10.0.0.1']] }, NOW);
	assert.equal(e?.kind, 'set');
	assert.deepEqual(
		[e?.old, e?.new, e?.time, e?.user],
		['192.168.1.1', '10.0.0.1', NOW.toISOString(), 'root']
	);
	assert.deepEqual(inverse(e as Entry), {
		op: 'set',
		config: 'network',
		section: 'lan',
		option: 'ipaddr',
		value: '192.168.1.1'
	});
});

test('the first old value wins when a setting is staged twice', () => {
	noteOption('system', 'sys', 'hostname', 'one');
	noteOption('system', 'sys', 'hostname', 'two'); // the staged value from the first edit
	const [e] = diffEntries({ system: [['set', 'sys', 'hostname', 'three']] }, NOW);
	assert.equal(e?.old, 'one');
});

test('a setting that did not exist undoes by removing it', () => {
	noteOption('wireless', 'w0', 'hidden', undefined);
	const [e] = diffEntries({ wireless: [['set', 'w0', 'hidden', '1']] }, NOW);
	assert.equal(e?.old, null);
	assert.deepEqual(inverse(e as Entry), {
		op: 'unset',
		config: 'wireless',
		section: 'w0',
		option: 'hidden'
	});
});

test('removing an option records the old value', () => {
	noteOption('wireless', 'w0', 'wps_pushbutton', '1');
	const [e] = diffEntries({ wireless: [['remove', 'w0', 'wps_pushbutton']] }, NOW);
	assert.equal(e?.kind, 'unset');
	assert.deepEqual(inverse(e as Entry), {
		op: 'set',
		config: 'wireless',
		section: 'w0',
		option: 'wps_pushbutton',
		value: '1'
	});
});

test('a new section folds its options in and undoes by deleting it', () => {
	const es = diffEntries(
		{
			firewall: [
				['add', 'nyx_pause_aa', 'rule'],
				['set', 'nyx_pause_aa', 'target', 'REJECT']
			]
		},
		NOW
	);
	assert.equal(es.length, 1);
	assert.deepEqual(
		[es[0]?.kind, es[0]?.type, es[0]?.values],
		['add', 'rule', { target: 'REJECT' }]
	);
	assert.deepEqual(inverse(es[0] as Entry), {
		op: 'delete',
		config: 'firewall',
		section: 'nyx_pause_aa'
	});
});

test('a deleted section is restored from the journal', () => {
	noteSection('dhcp', 'h1', { type: 'host', values: { name: 'printer', ip: '192.168.1.50' } });
	const [e] = diffEntries({ dhcp: [['remove', 'h1']] }, NOW);
	assert.deepEqual(inverse(e as Entry), {
		op: 'restore',
		config: 'dhcp',
		section: 'h1',
		type: 'host',
		values: { name: 'printer', ip: '192.168.1.50' }
	});
});

test('list items group into one array', () => {
	noteOption('dhcp', 'dnsmasq0', 'server', ['1.1.1.1']);
	const [e] = diffEntries(
		{
			dhcp: [
				['list-add', 'dnsmasq0', 'server', '9.9.9.9'],
				['list-add', 'dnsmasq0', 'server', '8.8.8.8']
			]
		},
		NOW
	);
	assert.deepEqual([e?.old, e?.new], [['1.1.1.1'], ['9.9.9.9', '8.8.8.8']]);
});

test('passwords are logged without their value and cannot be undone', () => {
	noteOption('wireless', 'w0', 'key', 'old secret');
	const [e] = diffEntries({ wireless: [['set', 'w0', 'key', 'new secret']] }, NOW);
	assert.equal(e?.secret, true);
	assert.equal(e?.old, undefined);
	assert.equal(e?.new, undefined);
	assert.equal(/old secret|new secret/.test(JSON.stringify(e)), false);
	assert.equal(inverse(e as Entry), null);
});

test('a change the journal never saw is logged but not undoable', () => {
	const [e] = diffEntries({ system: [['set', 'sys', 'hostname', 'x']] }, NOW);
	assert.equal(e?.undoable, false);
	assert.equal(inverse(e as Entry), null);
});

test('the file keeps the newest 50', () => {
	const mk = (i: number): Entry => ({
		time: String(i),
		user: 'root',
		config: 'c',
		section: 's',
		kind: 'set',
		undoable: false
	});
	const old = Array.from({ length: 48 }, (_, i) => mk(i));
	const next = appendCapped(old, [mk(100), mk(101), mk(102)]);
	assert.equal(next.length, CAP);
	assert.deepEqual(
		next.slice(0, 3).map((e) => e.time),
		['100', '101', '102']
	);
	assert.equal(next.at(-1)?.time, '46');
});

test('a broken file reads as empty history', () => {
	assert.deepEqual(parseHistory('not json'), []);
	assert.deepEqual(parseHistory(''), []);
	assert.deepEqual(parseHistory('{"a":1}'), []);
});

test('changes to unnamed sections are logged without Undo, a removed one can come back', () => {
	forgetJournal();
	noteOption('firewall', 'cfg0a92bd', 'enabled', '1');
	const [set] = diffEntries({ firewall: [['set', 'cfg0a92bd', 'enabled', '0']] }, new Date(0));
	assert.equal(set?.unnamed, true);
	assert.equal(inverse(set as Entry), null);
	noteSection('firewall', 'cfg0b1c2d', { type: 'rule', values: { name: 'x' } });
	const [del] = diffEntries({ firewall: [['remove', 'cfg0b1c2d']] }, new Date(0));
	assert.deepEqual(inverse(del as Entry), {
		op: 'restore',
		config: 'firewall',
		section: undefined,
		type: 'rule',
		values: { name: 'x' }
	});
});

test('a list replacement is one entry, not an unset plus a set', () => {
	forgetJournal();
	noteOption('dhcp', 'lan', 'dhcp_option', ['a']);
	const e = diffEntries(
		{
			dhcp: [
				['remove', 'lan', 'dhcp_option'],
				['list-add', 'lan', 'dhcp_option', 'b'],
				['list-add', 'lan', 'dhcp_option', 'c']
			]
		},
		new Date(0)
	);
	assert.equal(e.length, 1);
	assert.deepEqual([e[0]?.old, e[0]?.new], [['a'], ['b', 'c']]);
});

test('a section removed and added again under its name is an edit, not a new section', () => {
	forgetJournal();
	noteSection('firewall', 'nyx_dmz', {
		type: 'redirect',
		values: { name: 'DMZ', dest_ip: '192.168.1.5' }
	});
	const same = diffEntries(
		{
			firewall: [
				['remove', 'nyx_dmz'],
				['add', 'nyx_dmz', 'redirect'],
				['set', 'nyx_dmz', 'name', 'DMZ'],
				['set', 'nyx_dmz', 'dest_ip', '192.168.1.5']
			]
		},
		NOW
	);
	// moved to the end, nothing changed: nothing to log, and certainly no Undo that deletes it
	assert.deepEqual(same, []);
	const moved = diffEntries(
		{
			firewall: [
				['remove', 'nyx_dmz'],
				['add', 'nyx_dmz', 'redirect'],
				['set', 'nyx_dmz', 'name', 'DMZ'],
				['set', 'nyx_dmz', 'dest_ip', '192.168.1.9']
			]
		},
		NOW
	);
	assert.deepEqual(
		moved.map((e) => [e.kind, e.option, e.old, e.new]),
		[['set', 'dest_ip', '192.168.1.5', '192.168.1.9']]
	);
	assert.deepEqual(inverse(moved[0] as Entry), {
		op: 'set',
		config: 'firewall',
		section: 'nyx_dmz',
		option: 'dest_ip',
		value: '192.168.1.5'
	});
});
