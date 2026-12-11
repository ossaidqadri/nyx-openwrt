import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lanPorts, parseArl } from './switch-ports';

test('parseArl reads swconfig output, including the driver truncation note', () => {
	const m = parseArl(
		'address resolution table\nToo many entries found, displaying the first 100 only!\nPort 0: MAC 02:00:00:00:00:01\nPort 2: MAC 02:00:00:00:00:AA\nPort 1: MAC 02:00:00:00:00:bb\n'
	);
	assert.deepEqual(
		[...m],
		[
			['02:00:00:00:00:01', 0],
			['02:00:00:00:00:aa', 2],
			['02:00:00:00:00:bb', 1]
		]
	);
});

test('lanPorts keeps LAN ports with their case label and drops CPU and WAN', () => {
	const [s] = lanPorts({
		switch: {
			switch0: {
				ports: [
					{ num: 0 },
					{ num: 2, role: 'lan', index: 1 },
					{ num: 3, role: 'lan' },
					{ num: 1, role: 'wan' }
				]
			}
		}
	});
	assert.equal(s?.name, 'switch0');
	assert.deepEqual(
		[...(s?.labels ?? [])],
		[
			[2, 'LAN 1'],
			[3, 'Port 3']
		]
	);
});
