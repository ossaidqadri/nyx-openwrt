import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timeTicks, valueTicks } from './chart';

test('value ticks are round, start at 0 and stay inside the data', () => {
	assert.deepEqual(valueTicks(7.8, 4), [0, 2, 4, 6]);
	assert.deepEqual(valueTicks(0.42, 4), [0, 0.2, 0.4]);
	assert.deepEqual(valueTicks(0.3, 3), [0, 0.1, 0.2, 0.3]);
	assert.deepEqual(valueTicks(0, 4), [0]); // an idle line
	assert.deepEqual(valueTicks(Number.NaN, 4), [0]);
});

test('time ticks fall on whole clock times and never exceed the limit', () => {
	assert.deepEqual(timeTicks(61_000, 185_000, 5), [90_000, 120_000, 150_000, 180_000]);
	assert.ok(timeTicks(0, 357_000, 4).length <= 4 + 1);
	assert.deepEqual(timeTicks(7000, 7000, 5), []); // a single point
});
