// src/features/backtest/backtestMath.test.js
// Run with: node src/features/backtest/backtestMath.test.js

import assert from 'node:assert/strict';
import {
    GREEN, RED, beatCount, compareStrategyRows, drawdownPercent, drawdownRows, equityRows, num, pValue, pct, ppDiff, profitFactor, ratio,
    stockDifferences, stockSymbols, tone,
} from './backtestMath.js';

{
    assert.equal(pct(0.498097, 1), '49.8%');
    assert.equal(pct(0.0123, 1, true), '+1.2%');
    assert.equal(pct(-0.0603, 1, true), '-6.0%');
    for (const bad of [null, undefined, NaN, 'x', Infinity]) assert.equal(pct(bad), '—');
    assert.equal(num(0.6216, 2), '0.62');
    assert.equal(num(null), '—');
    assert.equal(profitFactor(99), '99+');
    assert.equal(profitFactor(1.9683), '1.97');
    assert.equal(profitFactor(undefined), '—');
    assert.equal(pValue(8.7e-7), '<0.001');
    assert.equal(pValue(0.0432), '0.043');
    assert.equal(pValue(0.75390625), '0.754');
    assert.equal(pValue(null), '—');
    assert.equal(ratio(8, 30), '8 / 30');
    assert.equal(ratio(undefined, 30), '—');
    assert.ok(Math.abs(ppDiff(0.1, 0.25) + 0.15) < 1e-12);
    assert.equal(ppDiff(null, 0.2), null);
    assert.equal(tone(0.1), GREEN);
    assert.equal(tone(-0.1), RED);
    assert.equal(tone(0), undefined);
    assert.equal(tone(null), undefined);
    console.log('PASS: 1 - formatting never invents a value');
}

{
    assert.deepEqual(drawdownPercent([100, 110, 99, 121]), [0, 0, -10, 0]);
    assert.deepEqual(drawdownPercent([100, null, 50]), [0, null, -50]);
    const series = { dates: ['d1', 'd2', 'd3'], strategyEquity: [100, 110, 99], buyAndHoldEquity: [100, 90, 100] };
    assert.deepEqual(equityRows(series), [
        { date: 'd1', strategy: 100, buyAndHold: 100 },
        { date: 'd2', strategy: 110, buyAndHold: 90 },
        { date: 'd3', strategy: 99, buyAndHold: 100 },
    ]);
    assert.deepEqual(drawdownRows(series).map((row) => row.strategy), [0, 0, -10]);
    assert.deepEqual(drawdownRows(series).map((row) => row.buyAndHold), [0, -10, 0]);
    console.log('PASS: 2 - equity and drawdown rows from stored series');
}

{
    const entries = [
        { symbol: 'A', strategy: { totalReturn: 0.1 }, buyAndHold: { totalReturn: 0.3 } },
        { symbol: 'B', strategy: { totalReturn: 0.2 }, buyAndHold: { totalReturn: 0.05 } },
        { symbol: 'C', strategy: { totalReturn: null }, buyAndHold: { totalReturn: 0.05 } },
        { symbol: 'D' },
    ];
    const differences = stockDifferences(entries);
    assert.deepEqual(differences.map((row) => row.symbol), ['B', 'A']); // rows with missing data are left out
    assert.ok(Math.abs(differences[0].difference - 0.15) < 1e-12);
    assert.deepEqual(beatCount(differences), { beat: 1, total: 2 });
    assert.deepEqual(stockDifferences(undefined), []);
    console.log('PASS: 3 - per-stock differences are sorted and skip incomplete rows');
}

{
    assert.deepEqual(stockSymbols({ meta: { stocksUsed: ['X', 'Y'] } }), ['X', 'Y']);
    assert.deepEqual(stockSymbols({ strategies: [{ perStock: { test: [{ symbol: 'Z' }] } }] }), ['Z']);
    assert.deepEqual(stockSymbols(null), []);
    console.log('PASS: 4 - stock list');
}

{
    const cmp = compareStrategyRows(
        {
            s1: { dates: ['d1', 'd2', 'd3'], strategyEquity: [100, 120, 90], buyAndHoldEquity: [100, 105, 110] },
            s2: { dates: ['d1', 'd2', 'd3'], strategyEquity: [100, 95, 105], buyAndHoldEquity: [100, 105, 110] },
        },
        [{ id: 's1' }, { id: 's2' }]
    );
    assert.equal(cmp.equity.length, 3);
    assert.deepEqual(cmp.equity[1], { date: 'd2', buyAndHold: 105, s1: 120, s2: 95 });
    assert.deepEqual(cmp.drawdown[2], { date: 'd3', buyAndHold: 0, s1: -25, s2: 0 });
    console.log('PASS: 5 - multi-strategy comparison merges equity and drawdown on consistent dates');
}

console.log('All 5 tests passed.');