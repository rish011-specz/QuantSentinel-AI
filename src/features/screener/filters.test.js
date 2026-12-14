// src/features/screener/filters.test.js
// Run with: node src/features/screener/filters.test.js

import assert from 'node:assert/strict';
import { DEFAULT_FILTERS, PRESETS, applyFilters } from './filters.js';

const row = (symbol, name, metrics) => ({ symbol, name, metrics });
const rows = [
    row('AAA', 'Alpha Ltd', { lastClose: 150, changePercent: 1.5, avgVolume20: 1000, ret1M: 4, ret3M: 20, ret6M: 35, ret1Y: 50, aboveSma50: true, aboveSma200: true, fromHighPercent: -2, rsi14: 60, volumeRatio: 1 }),
    row('BBB', 'Beta Ltd', { lastClose: 80, changePercent: -2, avgVolume20: 5000, ret1M: -1, ret3M: -5, ret6M: -10, ret1Y: -20, aboveSma50: false, aboveSma200: true, fromHighPercent: -30, rsi14: 25, volumeRatio: 3 }),
    row('CCC', 'Gamma', { lastClose: 100, changePercent: 0, avgVolume20: null, ret1M: null, ret3M: null, ret6M: null, ret1Y: null, aboveSma50: null, aboveSma200: null, fromHighPercent: -10, rsi14: null, volumeRatio: null }),
    row('DDD', 'Broken', null),
];
const symbols = (list) => list.map((item) => item.symbol);
const run = (filters) => symbols(applyFilters(rows, { ...DEFAULT_FILTERS, ...filters }));

assert.deepEqual(run({}), ['AAA', 'BBB', 'CCC']); // a stock without metrics is never listed
assert.deepEqual(run({ text: 'beta' }), ['BBB']);
assert.deepEqual(run({ text: 'ccc' }), ['CCC']);
assert.deepEqual(run({ minPrice: 100, maxPrice: 150 }), ['AAA', 'CCC']);
assert.deepEqual(run({ minChange: 0, maxChange: 1.5 }), ['AAA', 'CCC']);
assert.deepEqual(run({ minAvgVolume: 1000 }), ['AAA', 'BBB']);
assert.deepEqual(run({ period: '1M', minReturn: 0 }), ['AAA']);
assert.deepEqual(run({ period: '6M', maxReturn: 0 }), ['BBB']);
assert.deepEqual(run({ minReturn: 10 }), ['AAA']); // CCC has no 3M number, so it is left out
assert.deepEqual(run({ maxReturn: 0 }), ['BBB']);
assert.deepEqual(run({ aboveSma50: true }), ['AAA']);
assert.deepEqual(run({ withinHighPercent: 5 }), ['AAA']);
assert.deepEqual(run({ rsiMax: 30 }), ['BBB']);
assert.deepEqual(run({ rsiMin: 50 }), ['AAA']);
assert.deepEqual(run({ minVolumeRatio: 2 }), ['BBB']);
console.log('PASS: 1 - filters');

const momentum = PRESETS.find((preset) => preset.id === 'momentum');
assert.deepEqual(run(momentum.filters), ['AAA']);
assert.equal(PRESETS.length, 4);
console.log('PASS: 2 - presets');

console.log('All 2 tests passed.');