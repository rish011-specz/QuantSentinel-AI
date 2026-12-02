// src/features/analytics/analyticsMath.test.js
// Run with: node src/features/analytics/analyticsMath.test.js

import assert from 'node:assert/strict';
import { chartSeries, closeOnOrBefore, comparePeriod, dailyStats, monthlyReturns } from './analyticsMath.js';

const points = [
    { date: '2026-01-02', cumReturn: 0, dailyReturn: null, dailyPnl: null },
    { date: '2026-01-30', cumReturn: 0.1, dailyReturn: 0.02, dailyPnl: 200 },
    { date: '2026-02-27', cumReturn: 0.045, dailyReturn: -0.01, dailyPnl: -100 },
    { date: '2026-03-31', cumReturn: 0.1, dailyReturn: 0.03, dailyPnl: 300 },
];
const candles = [
    { date: '2026-01-02', close: 100 },
    { date: '2026-01-30', close: 105 },
    { date: '2026-02-27', close: 102.9 },
    { date: '2026-03-31', close: 108 },
];

{
    assert.equal(closeOnOrBefore(candles, '2026-01-31'), 105);
    assert.equal(closeOnOrBefore(candles, '2026-01-02'), 100);
    assert.equal(closeOnOrBefore(candles, '2025-12-31'), null);
    console.log('PASS: 1 - close on or before a date');
}

{
    const month = comparePeriod({ points, candles, period: '1M' });
    assert.equal(month.from, '2026-02-27');
    assert.equal(month.to, '2026-03-31');
    assert.equal(month.portfolioPercent, 5.26);
    assert.equal(month.benchmarkPercent, 4.96);
    assert.equal(month.excessPercent, 0.31);
    assert.equal(month.truncated, false);

    const all = comparePeriod({ points, candles, period: 'ALL' });
    assert.equal(all.portfolioPercent, 10);
    assert.equal(all.benchmarkPercent, 8);
    assert.equal(all.excessPercent, 2);

    const longer = comparePeriod({ points, candles, period: '1Y' });
    assert.equal(longer.truncated, true); // history is shorter than a year, so it starts at the first record
    assert.equal(longer.from, '2026-01-02');
    assert.equal(longer.portfolioPercent, 10);

    const noBenchmark = comparePeriod({ points, candles: [], period: 'ALL' });
    assert.equal(noBenchmark.benchmarkPercent, null);
    assert.equal(noBenchmark.excessPercent, null);
    assert.equal(comparePeriod({ points: [points[0]], candles, period: 'ALL' }), null);
    assert.throws(() => comparePeriod({ points, candles, period: '5Y' }), /Unknown period/);
    console.log('PASS: 2 - portfolio vs NIFTY comparison, honest when data is missing');
}

{
    assert.deepEqual(chartSeries({ points, candles, period: 'ALL' }), [
        { date: '2026-01-02', portfolio: 0, benchmark: 0 },
        { date: '2026-01-30', portfolio: 10, benchmark: 5 },
        { date: '2026-02-27', portfolio: 4.5, benchmark: 2.9 },
        { date: '2026-03-31', portfolio: 10, benchmark: 8 },
    ]);
    console.log('PASS: 3 - chart series (both lines start at 0%)');
}

{
    assert.deepEqual(monthlyReturns(points, candles), [
        { month: '2026-01', portfolio: 10, benchmark: 5, partial: true },
        { month: '2026-02', portfolio: -5, benchmark: -2, partial: false },
        { month: '2026-03', portfolio: 5.26, benchmark: 4.96, partial: true },
    ]);
    console.log('PASS: 4 - monthly returns');
}

{
    const stats = dailyStats(points);
    assert.equal(stats.best.date, '2026-03-31');
    assert.equal(stats.best.returnPercent, 3);
    assert.equal(stats.best.pnl, 300);
    assert.equal(stats.worst.date, '2026-02-27');
    assert.equal(stats.worst.returnPercent, -1);
    assert.equal(stats.totalDays, 3);
    assert.equal(stats.positiveDays, 2);
    assert.equal(stats.winRatePercent, 66.7);
    assert.equal(dailyStats([points[0]]), null);
    console.log('PASS: 5 - daily statistics');
}

console.log('All 5 tests passed.');