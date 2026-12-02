// server/features/backtest/test.js
// Run: node server/features/backtest/test.js
// Uses fake signals and fake candles, so it needs no internet.

import assert from 'node:assert';
import { backtestSymbol, signalFromRules, WARMUP } from './backtestService.js';

let passed = 0;
async function test(name, fn) {
    await fn();
    passed++;
    console.log('PASS', name);
}

function fakeCandles(n, jumpAt = null) {
    const out = [];
    let p = 100;
    for (let i = 0; i < n; i++) {
        p *= 1 + Math.sin(i / 20) * 0.01 + 0.0005;
        if (i === jumpAt) p *= 1.5; // fake 50% jump
        out.push({ date: new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), open: p, high: p * 1.01, low: p * 0.99, close: p, volume: 1000 });
    }
    return out;
}
const equities = { TEST: { symbol: 'TEST', name: 'Test Ltd', instrumentKey: 'NSE_EQ|FAKE' } };
// bullish on even candle counts, bearish on odd -> will trade often
const fakeSignal = (candles) => ({ bias: candles.length % 40 < 20 ? 'bullish' : 'bearish' });

await test('rules bias is mapped to BUY / SELL / HOLD', () => {
    const f = (bias) => signalFromRules(() => ({ bias }))([]);
    assert.strictEqual(f('bullish'), 'BUY');
    assert.strictEqual(f('bearish'), 'SELL');
    assert.strictEqual(f('neutral'), 'HOLD');
    assert.strictEqual(f('unavailable'), 'HOLD');
});

await test('full backtest runs and returns metrics', async () => {
    const r = await backtestSymbol({
        symbol: 'TEST', equities, computeSignal: fakeSignal,
        fetchCandles: async () => fakeCandles(500), fromDate: '2020-01-01', toDate: '2021-05-15',
    });
    assert.strictEqual(r.symbol, 'TEST');
    assert.ok(r.trades > 0);
    assert.ok(Number.isFinite(r.sharpe) && Number.isFinite(r.maxDrawdown));
    assert.ok(r.maxDrawdown <= 0);
    assert.ok(r.equityCurve.length <= 301);
    assert.strictEqual(r.dataWarning, null);
});

await test('unknown symbol gives a 404', async () => {
    await assert.rejects(
        backtestSymbol({ symbol: 'NOPE', equities, computeSignal: fakeSignal, fetchCandles: async () => [], fromDate: 'a', toDate: 'b' }),
        (e) => e.status === 404
    );
});

await test('too few candles gives a 422', async () => {
    await assert.rejects(
        backtestSymbol({ symbol: 'TEST', equities, computeSignal: fakeSignal, fetchCandles: async () => fakeCandles(WARMUP), fromDate: 'a', toDate: 'b' }),
        (e) => e.status === 422
    );
});

await test('a huge one-day jump raises a data warning', async () => {
    const r = await backtestSymbol({
        symbol: 'TEST', equities, computeSignal: fakeSignal,
        fetchCandles: async () => fakeCandles(500, 300), fromDate: 'a', toDate: 'b',
    });
    assert.ok(r.dataWarning && r.dataWarning.includes('split'));
});

console.log(`\n${passed} tests passed`);
