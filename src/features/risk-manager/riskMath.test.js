// src/features/risk-manager/riskMath.test.js
// Run with: node src/features/risk-manager/riskMath.test.js

import assert from 'node:assert/strict';
import {
    DEFAULT_LIMITS,
    checkLimits,
    drawdownSeries,
    holdingValues,
    positionSize,
    stressScenarios,
} from './riskMath.js';

{
    const a = positionSize({ capital: 100000, riskPercent: 1, entry: 100, stop: 95, target: 110 });
    assert.equal(a.valid, true);
    assert.equal(a.quantity, 200);
    assert.equal(a.positionValue, 20000);
    assert.equal(a.positionPercent, 20);
    assert.equal(a.maxLoss, 1000);
    assert.equal(a.maxLossPercent, 1);
    assert.equal(a.rewardRisk, 2);
    assert.equal(a.potentialGain, 2000);
    assert.equal(a.limitedByCapital, false);

    const b = positionSize({ capital: 10000, riskPercent: 5, entry: 100, stop: 99 });
    assert.equal(b.quantity, 100);
    assert.equal(b.limitedByCapital, true);
    assert.equal(b.positionPercent, 100);
    assert.equal(b.maxLoss, 100);
    assert.equal(b.rewardRisk, null);

    assert.equal(positionSize({ capital: 100000, riskPercent: 1, entry: 100, stop: 97 }).quantity, 333);

    const bad = positionSize({ capital: 1000, riskPercent: 1, entry: 100, stop: 100 });
    assert.equal(bad.valid, false);
    assert.match(bad.errors.join(' '), /below the entry/);
    assert.equal(positionSize({ capital: 1000, riskPercent: 0, entry: 100, stop: 90 }).valid, false);
    assert.equal(positionSize({ capital: 1000, riskPercent: 1, entry: 100, stop: 90, target: 95 }).valid, false);
    console.log('PASS: 1 - position size');
}

{
    const series = drawdownSeries([
        { date: 'd1', cumReturn: 0 },
        { date: 'd2', cumReturn: 0.1 },
        { date: 'd3', cumReturn: -0.1 },
        { date: 'd4', cumReturn: 0.05 },
    ]);
    assert.deepEqual(series.map((p) => p.drawdown), [0, 0, -18.18, -4.55]);
    console.log('PASS: 2 - drawdown series');
}

{
    const values = [
        { symbol: 'TCS', value: 600 },
        { symbol: 'INFY', value: 400 },
    ];
    const { total, scenarios } = stressScenarios({ values, beta: { available: true, value: 1.5 } });
    const byId = Object.fromEntries(scenarios.map((s) => [s.id, s]));
    assert.equal(total, 1000);
    assert.equal(scenarios.length, 8);
    assert.equal(byId['uniform-10'].change, -100);
    assert.equal(byId['uniform-10'].changePercent, -10);
    assert.equal(byId.largest.change, -120);
    assert.equal(byId.largest.changePercent, -12);
    assert.equal(byId['beta-10'].change, -150);
    assert.equal(byId['beta-10'].changePercent, -15);

    assert.equal(stressScenarios({ values, beta: { available: false } }).scenarios.length, 5);
    assert.equal(stressScenarios({ values: [], beta: null }).scenarios.length, 0);
    console.log('PASS: 3 - stress scenarios');
}

{
    const values = [
        { symbol: 'TCS', exchange: 'NSE', sector: 'IT Services', value: 600 },
        { symbol: 'INFY', exchange: 'NSE', sector: 'IT Services', value: 300 },
        { symbol: 'HDFC', exchange: 'NSE', sector: 'Unclassified', value: 100 },
    ];
    const limits = { maxStockPercent: 50, maxSectorPercent: 80, maxDrawdownPercent: 10, maxVolatilityPercent: 20 };
    const risk = {
        available: true,
        maxDrawdown: { available: true, percent: -12.5, peakDate: '2026-01-05', troughDate: '2026-01-20' },
        volatility: { available: true, annualPercent: 18 },
    };
    const byId = (rows) => Object.fromEntries(rows.map((r) => [r.id, r]));

    const a = byId(checkLimits({ limits, values, risk }));
    assert.equal(a.stock.actual, 60);
    assert.equal(a.stock.status, 'exceeded');
    assert.equal(a.sector.actual, 90);
    assert.equal(a.sector.status, 'exceeded');
    assert.equal(a.drawdown.actual, 12.5);
    assert.equal(a.drawdown.status, 'exceeded');
    assert.equal(a.volatility.actual, 18);
    assert.equal(a.volatility.status, 'ok');

    const b = byId(checkLimits({ limits, values, risk: { available: false, reason: 'no history' } }));
    assert.equal(b.drawdown.status, 'unavailable');
    assert.match(b.drawdown.detail, /no history/);
    assert.equal(b.volatility.status, 'unavailable');
    assert.equal(byId(checkLimits({ limits, values, risk: null })).drawdown.status, 'unavailable');

    const c = byId(checkLimits({ limits, values: [{ symbol: 'X', exchange: 'NSE', sector: 'Unclassified', value: 100 }], risk: null }));
    assert.equal(c.sector.status, 'unavailable');
    assert.equal(c.stock.status, 'exceeded');

    const d = byId(checkLimits({ limits, values: [], risk: null }));
    assert.equal(d.stock.status, 'unavailable');
    assert.equal(d.sector.status, 'unavailable');
    console.log('PASS: 4 - limit checks, including honest "cannot check"');
}

{
    const priced = holdingValues([
        { symbol: 'A', exchange: 'NSE', sector: null, currentValue: 200, investedValue: 100 },
        { symbol: 'B', exchange: 'NSE', sector: 'Banks', currentValue: 300, investedValue: 250 },
    ]);
    assert.equal(priced.basis, 'current value');
    assert.deepEqual(priced.values.map((v) => v.value), [200, 300]);
    assert.equal(priced.values[0].sector, 'Unclassified');

    const mixed = holdingValues([
        { symbol: 'A', exchange: 'NSE', sector: null, currentValue: null, investedValue: 100 },
        { symbol: 'B', exchange: 'NSE', sector: null, currentValue: 300, investedValue: 250 },
    ]);
    assert.equal(mixed.basis, 'invested cost');
    assert.deepEqual(mixed.values.map((v) => v.value), [100, 250]);
    assert.equal(holdingValues([]).values.length, 0);
    assert.equal(DEFAULT_LIMITS.maxStockPercent, 25);
    console.log('PASS: 5 - holding values (current value only when every holding is priced)');
}

console.log('All 5 tests passed.');