// server/services/testCalculator.js
// Checks the calculator against answers worked out by hand.

import assert from 'node:assert/strict';
import { calculatePosition, calculateUnrealized } from './portfolioCalculator.js';

function close(actual, expected, label) {
    assert.ok(Math.abs(actual - expected) < 1e-6, `${label}: expected ${expected}, got ${actual}`);
}

// Test 1: two buys, one partial sell (no fees)
{
    const txs = [
        { type: 'BUY', quantity: 10, price: 100, fees: 0, trade_date: '2026-01-01' },
        { type: 'BUY', quantity: 10, price: 120, fees: 0, trade_date: '2026-01-05' },
    ];
    const afterBuys = calculatePosition(txs);
    close(afterBuys.quantity, 20, 'T1 quantity after buys');
    close(afterBuys.avgPrice, 110, 'T1 average price after buys');

    txs.push({ type: 'SELL', quantity: 5, price: 130, fees: 0, trade_date: '2026-01-10' });
    const afterSell = calculatePosition(txs);
    close(afterSell.quantity, 15, 'T1 quantity after sell');
    close(afterSell.avgPrice, 110, 'T1 average price after sell');
    close(afterSell.totalCost, 1650, 'T1 total cost after sell');
    close(afterSell.realizedPnl, 100, 'T1 realized P&L');

    const unrealized = calculateUnrealized(afterSell, 140);
    close(unrealized.currentValue, 2100, 'T1 current value');
    close(unrealized.unrealizedPnl, 450, 'T1 unrealized P&L');
    assert.equal(calculateUnrealized(afterSell, null), null);
    console.log('PASS: Test 1 - weighted average, partial sell, realized and unrealized P&L');
}

// Test 2: fees (buy fees add to cost, sell fees reduce proceeds)
{
    const txs = [
        { type: 'BUY', quantity: 10, price: 100, fees: 20, trade_date: '2026-02-01' },
        { type: 'SELL', quantity: 4, price: 110, fees: 10, trade_date: '2026-02-03' },
    ];
    const result = calculatePosition(txs);
    close(result.avgPrice, 102, 'T2 average price');
    close(result.realizedPnl, 22, 'T2 realized P&L');
    close(result.quantity, 6, 'T2 quantity');
    close(result.totalCost, 612, 'T2 total cost');
    console.log('PASS: Test 2 - brokerage and charges');
}

// Test 3: selling more shares than held must fail
{
    const txs = [
        { type: 'BUY', quantity: 5, price: 100, fees: 0, trade_date: '2026-03-01' },
        { type: 'SELL', quantity: 6, price: 100, fees: 0, trade_date: '2026-03-02' },
    ];
    assert.throws(() => calculatePosition(txs), /Cannot sell/);
    console.log('PASS: Test 3 - overselling is blocked');
}

// Test 4: selling everything
{
    const txs = [
        { type: 'BUY', quantity: 10, price: 100, fees: 0, trade_date: '2026-04-01' },
        { type: 'SELL', quantity: 10, price: 110, fees: 0, trade_date: '2026-04-02' },
    ];
    const result = calculatePosition(txs);
    close(result.quantity, 0, 'T4 quantity');
    close(result.avgPrice, 0, 'T4 average price');
    close(result.realizedPnl, 100, 'T4 realized P&L');
    console.log('PASS: Test 4 - selling the whole holding');
}

// Test 5: a SELL dated before the BUY must fail
{
    const txs = [
        { type: 'BUY', quantity: 10, price: 100, fees: 0, trade_date: '2026-05-10' },
        { type: 'SELL', quantity: 5, price: 100, fees: 0, trade_date: '2026-05-01' },
    ];
    assert.throws(() => calculatePosition(txs), /Cannot sell/);
    console.log('PASS: Test 5 - sell before buy is blocked');
}

console.log('All 5 tests passed.');