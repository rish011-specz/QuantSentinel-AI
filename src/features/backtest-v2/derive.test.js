// src/features/backtest-v2/derive.test.js
// Run: node src/features/backtest-v2/derive.test.js
// The fixture below is a tiny hand-made file used ONLY by this test. The dashboard never contains sample data.

import assert from 'node:assert';
import { comparisonRows, buyAndHoldSummary, stockRows, stockDetail, curvePoints, tradesFor, summarize, validateShape, capabilities, fmtPct, fmtNum } from './derive.js';

const m = (r, s, dd, extra = {}) => ({ totalReturn: r, cagr: r / 2, sharpe: s, sortino: s * 1.5, maxDrawdown: dd, winRate: 0.4, profitFactor: 0.8, avgHoldDays: 20, avgWin: 0.05, avgLoss: -0.03, exposure: 0.5, tradeCount: 3, ...extra });
const bh = (sym) => (sym === 'AAA' ? m(0.10, 0.4, -0.2, { tradeCount: 1 }) : m(0.20, 0.8, -0.3, { tradeCount: 1 }));
const rowsFor = (rA, rB) => [{ symbol: 'AAA', strategy: m(rA, 0.1, -0.1), buyAndHold: bh('AAA') }, { symbol: 'BBB', strategy: m(rB, 0.2, -0.15), buyAndHold: bh('BBB') }];
const data = {
    meta: { stocksUsed: ['AAA', 'BBB'] }, selectedByValidation: { id: 's2', name: 'Two' },
    strategies: [
        { id: 's1', name: 'One', aggregate: { test: { stocks: 2, avgReturn: 0.05, avgCagr: 0.025, avgSharpe: 0.15, avgSortino: 0.2, avgMaxDD: -0.125, winRate: 0.4, profitFactor: 0.8, trades: 6, avgHoldDays: 20, exposure: 0.5, beatReturn: 0, beatSharpe: 0, lowerDrawdown: 2 } }, perStock: { test: rowsFor(0.04, 0.06) } },
        { id: 's2', name: 'Two', aggregate: { test: { stocks: 2, avgReturn: 0.30, avgCagr: 0.15, avgSharpe: 1.0, avgSortino: 1.5, avgMaxDD: -0.1, winRate: 0.6, profitFactor: 2, trades: 6, avgHoldDays: 30, exposure: 0.4, beatReturn: 2, beatSharpe: 2, lowerDrawdown: 2 } }, perStock: { test: rowsFor(0.25, 0.35) } },
    ],
    curves: { symbols: { AAA: { dates: ['d1', 'd2'], series: { bh: { eq: [1, 1.1], dd: [0, 0] }, s1: { eq: [1, 1.04], dd: [0, -0.01] } } } } },
    trades: { s1: { AAA: { test: [{ entryDate: '2025-01-01', exitDate: '2025-02-01', pnl: 5 }, { entryDate: '2025-03-01', exitDate: '2025-04-01', pnl: -2 }] }, BBB: { test: [{ entryDate: '2025-02-10', exitDate: '2025-02-20', pnl: 1 }] } } },
};
let passed = 0; const test = (n, f) => { f(); passed++; console.log('PASS', n); };

test('buy-and-hold summary is the mean of the per-stock buy-and-hold results', () => {
    const b = buyAndHoldSummary(data, 'test'); assert.ok(Math.abs(b.avgReturn - 0.15) < 1e-12); assert.ok(Math.abs(b.sharpe - 0.6) < 1e-12); assert.ok(Math.abs(b.maxDD + 0.25) < 1e-12);
    assert.strictEqual(b.winRate, null); assert.strictEqual(b.profitFactor, null);
});
test('comparison rows: buy-and-hold first, all strategies, difference computed', () => {
    const r = comparisonRows(data, 'test'); assert.deepStrictEqual(r.map((x) => x.id), ['bh', 's1', 's2']);
    assert.ok(Math.abs(r[1].vsBHReturn - (0.05 - 0.15)) < 1e-12); assert.ok(Math.abs(r[2].vsBHReturn - 0.15) < 1e-12);
});
test('missing parts are marked, not invented', () => { const r = comparisonRows(data, 'val'); assert.ok(r.filter((x) => !x.isBH).every((x) => x.missing)); assert.strictEqual(buyAndHoldSummary(data, 'val').avgReturn, null); });
test('summary counts strategies beating buy-and-hold only from the numbers', () => {
    const s = summarize(data, 'test'); assert.strictEqual(s.n, 2); assert.strictEqual(s.beatReturn, 1); assert.strictEqual(s.beatSharpe, 1); assert.strictEqual(s.lowerDD, 2); assert.strictEqual(s.allNegative, false); assert.strictEqual(s.bestSharpeName, 'Two');
    assert.strictEqual(summarize(data, 'val'), null);
});
test('per-stock rows and stock detail', () => {
    const r = stockRows(data, 's2', 'test'); assert.strictEqual(r.length, 2); assert.ok(r.every((x) => x.beat)); assert.ok(Math.abs(r[0].diff - 0.15) < 1e-12);
    const d = stockDetail(data, 'AAA', 'test'); assert.deepStrictEqual(d.map((x) => x.id), ['bh', 's1', 's2']); assert.strictEqual(d[0].ret, 0.10);
    assert.deepStrictEqual(stockRows(data, 'nope', 'test'), []);
});
test('curve points and capabilities', () => {
    assert.deepStrictEqual(curvePoints(data, 'AAA', 'eq'), [{ date: 'd1', bh: 1, s1: 1 }, { date: 'd2', bh: 1.1, s1: 1.04 }]);
    assert.deepStrictEqual(curvePoints(data, 'ZZZ', 'eq'), []);
    assert.deepStrictEqual(capabilities(data), { curves: true, trades: true, portfolio: false, verified: false });
    assert.deepStrictEqual(capabilities({ strategies: [] }), { curves: false, trades: false, portfolio: false, verified: false });
});
test('trades: per stock, all stocks (newest first), missing data returns null', () => {
    assert.strictEqual(tradesFor(data, 's1', 'AAA', 'test').length, 2); const all = tradesFor(data, 's1', 'ALL', 'test'); assert.strictEqual(all.length, 3); assert.strictEqual(all[0].entryDate, '2025-03-01');
    assert.strictEqual(tradesFor(data, 's2', 'AAA', 'test'), null); assert.deepStrictEqual(tradesFor(data, 's1', 'AAA', 'val'), []);
});
test('shape validation rejects wrong files', () => { assert.throws(() => validateShape({}), /does not look/); assert.throws(() => validateShape({ meta: {}, strategies: [{ id: 'x' }] }), /missing/); assert.ok(validateShape(data)); });
test('formatters never print NaN', () => { assert.strictEqual(fmtPct(NaN), 'n/a'); assert.strictEqual(fmtNum(null), 'n/a'); assert.strictEqual(fmtPct(0.1234), '12.3%'); assert.strictEqual(fmtNum(1.2345), '1.23'); });

console.log(`\n${passed} tests passed`);
