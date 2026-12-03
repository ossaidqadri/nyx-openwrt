// Run with `bun src/lib/wifi-tune.test.ts`.
import assert from 'node:assert/strict';
import { type RadioFacts, tune } from './wifi-tune';

const base: RadioFacts = {
	section: 'radio0',
	band: '5g',
	cfg: {},
	uplink: false,
	htmodes: ['HT20', 'HT40', 'VHT20', 'VHT40', 'VHT80']
};
const ids = (r: RadioFacts) => tune(r).map((f) => f.id);

// A radio already on 40 MHz with automatic power has nothing to fix.
assert.deepEqual(ids({ ...base, cfg: { htmode: 'VHT40' } }), []);
// 80 MHz is a trade-off to 40, keeping the same family (VHT).
const w = tune({ ...base, cfg: { htmode: 'VHT80' } });
assert.deepEqual(
	w.map((f) => [f.id, f.kind, f.fix?.set?.htmode]),
	[['width-5g', 'tradeoff', 'VHT40']]
);
// An explicit power below the hardware maximum is flagged; automatic or maximum is not.
assert.deepEqual(ids({ ...base, maxPower: 30, cfg: { htmode: 'VHT40', txpower: '17' } }), [
	'power'
]);
assert.deepEqual(ids({ ...base, maxPower: 30, cfg: { htmode: 'VHT40', txpower: '30' } }), []);
// 2.4 GHz with a wide channel goes back to 20 MHz.
assert.deepEqual(ids({ ...base, band: '2g', cfg: { htmode: 'HT40' }, htmodes: ['HT20', 'HT40'] }), [
	'width-2g'
]);
// A radio that carries the uplink gets no channel or width advice, and is never called crowded.
assert.deepEqual(
	ids({
		...base,
		band: '2g',
		uplink: true,
		busy: 0.9,
		cfg: { htmode: 'HT40' },
		htmodes: ['HT20', 'HT40']
	}),
	['uplink']
);
// A busy channel is reported; a quiet one is not.
assert.deepEqual(ids({ ...base, cfg: { htmode: 'VHT40' }, busy: 0.55 }), ['busy']);
assert.deepEqual(ids({ ...base, cfg: { htmode: 'VHT40' }, busy: 0.01 }), []);
// Long-range speeds switched off.
assert.deepEqual(ids({ ...base, cfg: { htmode: 'VHT40', cell_density: '2' } }), ['density']);
console.log('wifi-tune ok');
