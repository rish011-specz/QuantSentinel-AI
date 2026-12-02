// server/services/testPerformance.js
// Checks the performance calculator against answers worked out by hand.

import assert from 'node:assert/strict';
import { buildPerformance, shiftDate } from './performanceCalculator.js';

const txs = [
    { id: 1, stock_id: 1, type: 'BUY', quantity: 10, price: 100, fees: 0, trade_date: '2026-01-01' },
    { id: 2, stock_id: 1, type: 'BUY', quantity: 10, price: 120, fees: 0, trade_date: '2026-01-05' },
    { id: 3, stock_id: 1, type: 'SELL', quantity: 5, price: 130, fees: 0, trade_date: '2026-01-10' },
    { id: 4, stock_id: 2, type: 'BUY', quantity: 5, price: 50, fees: 0, trade_date: '2026-02-01' },
];
const today = '2026-02-15';

// Test 1: ALL range replays the history date by date
{
    const result = buildPerformance(txs, 'ALL', today);
    assert.equal(result.hasData, true);
    assert.deepEqual(
        result.points.map((p) => [p.date, p.investedCapital, p.realizedPnl]),
        [
            ['2026-01-01', 1000, 0],
            ['2026-01-05', 2200, 0],
            ['2026-01-10', 1650, 100],
            ['2026-02-01', 1900, 100],
            ['2026-02-15', 1900, 100],
        ]
    );
    assert.equal(result.summary.investedChange, 900);
    assert.equal(result.summary.realizedInRange, 100);
    console.log('PASS: 1 - ALL range replays the history correctly');
}

// Test 2: 1M range starts from the state on 2026-01-15
{
    const result = buildPerformance(txs, '1M', today);
    assert.deepEqual(
        result.points.map((p) => [p.date, p.investedCapital, p.realizedPnl]),
        [
            ['2026-01-15', 1650, 100],
            ['2026-02-01', 1900, 100],
            ['2026-02-15', 1900, 100],
        ]
    );
    assert.equal(result.summary.investedChange, 250);
    assert.equal(result.summary.realizedInRange, 0);
    console.log('PASS: 2 - 1M range starts from the right baseline');
}

// Test 3: 1D range
{
    const result = buildPerformance(txs, '1D', today);
    assert.deepEqual(
        result.points.map((p) => [p.date, p.investedCapital, p.realizedPnl]),
        [
            ['2026-02-14', 1900, 100],
            ['2026-02-15', 1900, 100],
        ]
    );
    assert.equal(result.summary.investedChange, 0);
    console.log('PASS: 3 - 1D range');
}

// Test 4: date shifting, including month-end clamping
{
    assert.equal(shiftDate('2026-03-31', '1M'), '2026-02-28');
    assert.equal(shiftDate('2026-02-15', '1W'), '2026-02-08');
    assert.equal(shiftDate('2026-02-15', '3M'), '2025-11-15');
    assert.equal(shiftDate('2026-02-15', '6M'), '2025-08-15');
    assert.equal(shiftDate('2026-02-15', '1Y'), '2025-02-15');
    console.log('PASS: 4 - date shifting');
}

// Test 5: monthly activity
{
    const result = buildPerformance(txs, 'ALL', today);
    assert.deepEqual(result.monthly, [
        { month: '2026-01', buyCount: 2, sellCount: 1, bought: 2200, sold: 650 },
        { month: '2026-02', buyCount: 1, sellCount: 0, bought: 250, sold: 0 },
    ]);
    console.log('PASS: 5 - monthly activity');
}

// Test 6: no transactions means no data (nothing invented)
{
    const result = buildPerformance([], 'ALL', today);
    assert.equal(result.hasData, false);
    assert.equal(result.points.length, 0);
    assert.equal(result.summary, null);
    console.log('PASS: 6 - no transactions gives no data');
}

// Test 7: unknown range is refused
{
    assert.throws(() => buildPerformance(txs, '5Y', today), /Unknown range/);
    console.log('PASS: 7 - unknown range is refused');
}

console.log('All 7 tests passed.');