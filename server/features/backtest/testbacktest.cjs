'use strict';
const assert = require('node:assert');
const { runBacktest, formatReport, fromUpstoxCandles } = require('./backtest.cjs');

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log('PASS', name);
}

// Test 1: hand-checked trade, no fees.
// BUY decided day0 -> bought at day1 open 100 (10 shares for 1000)
// SELL decided day2 -> sold at day3 open 120 -> cash 1200, pnl 200
test('hand-checked single trade', () => {
    const c = [
        { date: '2025-01-01', open: 100, high: 100, low: 100, close: 100, volume: 1 },
        { date: '2025-01-02', open: 100, high: 110, low: 100, close: 110, volume: 1 },
        { date: '2025-01-03', open: 110, high: 120, low: 110, close: 120, volume: 1 },
        { date: '2025-01-04', open: 120, high: 120, low: 120, close: 120, volume: 1 },
    ];
    const signalFn = (h) => (h.length === 1 ? 'BUY' : h.length === 3 ? 'SELL' : 'HOLD');
    const r = runBacktest(c, { signalFn, initialCapital: 1000, feeRate: 0, warmup: 1 });
    assert.strictEqual(r.trades, 1);
    assert.strictEqual(r.finalEquity, 1200);
    assert.strictEqual(r.tradeList[0].pnl, 200);
    assert.strictEqual(r.winRate, 1);
});

// Test 2: fees must reduce the result.
test('fees reduce final equity', () => {
    const c = [];
    for (let i = 0; i < 60; i++) {
        const p = 100 + i;
        c.push({ date: `2025-02-${String(i + 1).padStart(2, '0')}`, open: p, high: p, low: p, close: p, volume: 1 });
    }
    const signalFn = (h) => (h.length === 5 ? 'BUY' : 'HOLD');
    const a = runBacktest(c, { signalFn, feeRate: 0, warmup: 5 });
    const b = runBacktest(c, { signalFn, feeRate: 0.001, warmup: 5 });
    assert.ok(b.finalEquity < a.finalEquity);
});

// Test 3: NO LOOK-AHEAD. The signal must never see the future.
test('signal never sees future candles', () => {
    const c = [];
    for (let i = 0; i < 80; i++) c.push({ date: `d${String(i).padStart(3, '0')}`, open: 100, high: 100, low: 100, close: 100, volume: 1 });
    let maxSeen = 0;
    let calls = 0;
    const signalFn = (h) => {
        calls++;
        // the most recent candle the signal sees must be the one at index h.length-1
        assert.strictEqual(h[h.length - 1].date, c[h.length - 1].date);
        maxSeen = Math.max(maxSeen, h.length);
        return 'HOLD';
    };
    runBacktest(c, { signalFn, warmup: 10 });
    assert.ok(maxSeen <= c.length - 1);
    assert.ok(calls > 0);
});

// Test 4: a signal that never trades leaves capital unchanged.
test('no trades means unchanged equity', () => {
    const c = [];
    for (let i = 0; i < 70; i++) c.push({ date: `d${i}`, open: 100 + i, high: 100 + i, low: 100 + i, close: 100 + i, volume: 1 });
    const r = runBacktest(c, { signalFn: () => 'HOLD', initialCapital: 50000 });
    assert.strictEqual(r.trades, 0);
    assert.strictEqual(r.finalEquity, 50000);
    assert.strictEqual(r.maxDrawdown, 0);
});

// Test 5: Upstox row format is converted and sorted oldest first.
test('Upstox candle normaliser', () => {
    const rows = [
        ['2025-03-02T00:00:00+05:30', 12, 13, 11, 12.5, 1000, 0],
        ['2025-03-01T00:00:00+05:30', 10, 11, 9, 10.5, 900, 0],
    ];
    const out = fromUpstoxCandles(rows);
    assert.strictEqual(out[0].date, '2025-03-01');
    assert.strictEqual(out[1].close, 12.5);
});

// Demo: built-in SMA crossover on synthetic (made-up) prices.
// This is NOT real market data. It only shows the output format.
let seed = 42;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const demo = [];
let p = 100;
for (let i = 0; i < 500; i++) {
    p *= 1 + 0.0004 + (rnd() - 0.5) * 0.03 + Math.sin(i / 25) * 0.003;
    const o = p * (1 + (rnd() - 0.5) * 0.004);
    demo.push({ date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), open: o, high: Math.max(o, p) * 1.003, low: Math.min(o, p) * 0.997, close: p, volume: 1000 });
}
console.log('\n--- DEMO (synthetic prices, not real data) ---');
console.log(formatReport(runBacktest(demo)));

console.log(`\n${passed} tests passed`);