// server/features/backtest/test.js
// Tests the Backtest V2 route with small FIXTURE files in a temporary folder.
// Your real backtest-v2.json is never read or changed.

import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSeriesIndex, createBacktestRouter, validateResults } from './routes.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-backtest-test-'));
const resultsFile = path.join(dir, 'results.json');
const seriesFile = path.join(dir, 'series.json');

const stockMetrics = (over = {}) => ({
    from: '2024-12-02', to: '2026-12-02', days: 497, totalReturn: 0.1, cagr: 0.05, sharpe: 0.3, sortino: 0.4,
    maxDrawdown: -0.2, winRate: 0.4, profitFactor: 1.2, avgHoldDays: 20, avgWin: 0.05, avgLoss: -0.02, exposure: 0.5,
    tradeCount: 5, ...over,
});
const aggregate = (over = {}) => ({
    stocks: 2, avgReturn: 0.1, avgBHReturn: 0.2, avgCagr: 0.05, avgSharpe: 0.3, avgBHSharpe: 0.5, avgSortino: 0.4,
    avgMaxDD: -0.2, avgBHMaxDD: -0.3, exposure: 0.5, trades: 10, winRate: 0.4, profitFactor: 1.2, avgHoldDays: 20,
    avgWin: 0.05, avgLoss: -0.02, beatReturn: 1, beatSharpe: 1, lowerDrawdown: 2, pReturn: 0.04, pSharpe: 0.02,
    holdBuckets: [{ name: '1-5d', trades: 4, winRate: 0.1 }], ...over,
});
const stockEntry = (symbol) => ({ symbol, strategy: stockMetrics(), buyAndHold: stockMetrics({ totalReturn: 0.2 }) });
const strategy = (id, name, extra = {}) => ({
    id, name, params: { v: 1 }, selection: { trainScore: 0.5, valScore: 0.3, combosTried: 1 },
    aggregate: { train: aggregate(), val: aggregate(), test: aggregate() }, originalTen: aggregate(),
    perStock: {
        train: [stockEntry('AAA'), stockEntry('BBB')],
        val: [stockEntry('AAA'), stockEntry('BBB')],
        test: [stockEntry('AAA'), stockEntry('BBB')],
    },
    ...extra,
});
const fixture = (extra = {}) => ({
    meta: { generatedOn: '2026-12-02', stocksUsed: ['AAA', 'BBB'], cuts: { valStart: '2022-12-01', testStart: '2024-12-01' } },
    selectedByValidation: { id: 'one', name: 'One' },
    limitations: ['example limitation'],
    strategies: [strategy('one', 'One'), strategy('two', 'Two')],
    ...extra,
});

{
    assert.deepEqual(validateResults(fixture()), { errors: [], warnings: [] });
    assert.match(validateResults(null).errors[0], /JSON object/);
    assert.match(validateResults({ strategies: [] }).errors.join(' '), /strategies/);
    assert.match(validateResults(fixture({ strategies: [strategy('x', 'X'), strategy('x', 'Y')] })).errors.join(' '), /more than once/);
    const broken = validateResults(fixture({ strategies: [strategy('one', 'One', { perStock: undefined })] }));
    assert.equal(broken.errors.length, 0);
    assert.ok(broken.warnings.some((text) => /per-stock results are missing/.test(text)));
    assert.equal(buildSeriesIndex({}), null);
    console.log('PASS: 1 - structure validation reports problems instead of hiding them');
}

const app = express();
app.use('/api/backtest-v2', createBacktestRouter({ resultsFile, seriesFile }));
const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/api/backtest-v2`;
const call = async (urlPath = '') => {
    const response = await fetch(base + urlPath);
    return { status: response.status, data: await response.json() };
};

try {
    const missing = await call();
    assert.equal(missing.status, 404);
    assert.equal(missing.data.code, 'NOT_FOUND');
    assert.match(missing.data.detail, /Expected results\.json/);

    fs.writeFileSync(resultsFile, '{ this is not json');
    const invalid = await call();
    assert.equal(invalid.status, 500);
    assert.equal(invalid.data.code, 'INVALID_JSON');

    fs.writeFileSync(resultsFile, JSON.stringify({ meta: {}, strategies: [] }));
    const noStrategies = await call();
    assert.equal(noStrategies.status, 500);
    assert.equal(noStrategies.data.code, 'INVALID_STRUCTURE');
    console.log('PASS: 2 - missing, unreadable and malformed results give clear errors');

    // a UTF-8 BOM (added by some Windows tools) must not break reading
    fs.writeFileSync(resultsFile, `\uFEFF${JSON.stringify(fixture())}`);
    const ok = await call();
    assert.equal(ok.status, 200);
    assert.equal(ok.data.results.strategies.length, 2);
    assert.deepEqual(ok.data.warnings, []);
    assert.equal(ok.data.file.name, 'results.json');
    assert.equal(ok.data.series.available, false);
    assert.match(ok.data.series.reason, /metrics only/);
    console.log('PASS: 3 - valid results are served, and missing series are reported honestly');

    fs.writeFileSync(resultsFile, JSON.stringify(fixture({ strategies: [strategy('one', 'One', { perStock: undefined })] }), null, 2));
    const warned = await call();
    assert.equal(warned.status, 200);
    assert.equal(warned.data.results.strategies.length, 1);
    assert.ok(warned.data.warnings.some((text) => /per-stock results are missing/.test(text)));
    console.log('PASS: 4 - the file is re-read after it changes, and warnings are passed to the page');

    fs.writeFileSync(
        seriesFile,
        JSON.stringify({
            series: {
                one: {
                    test: {
                        AAA: {
                            dates: ['2024-12-02', '2024-12-03', '2024-12-04'],
                            strategyEquity: [100000, 101000, 99000],
                            buyAndHoldEquity: [100000, 100500, 102000],
                            trades: [{ entryDate: '2024-12-02', exitDate: '2024-12-04', return: -0.02 }],
                        },
                        BAD: { dates: ['2024-12-02', '2024-12-03'], strategyEquity: [100000], buyAndHoldEquity: [100000, 1] },
                    },
                },
            },
        })
    );
    const withSeries = await call();
    assert.equal(withSeries.data.series.available, true);
    assert.deepEqual(withSeries.data.series.index, { one: { test: ['AAA'] } }); // the malformed stock is left out

    const detail = await call('/series/one/test/AAA');
    assert.equal(detail.status, 200);
    assert.deepEqual(detail.data.strategyEquity, [100000, 101000, 99000]);
    assert.equal(detail.data.trades.length, 1);
    assert.equal((await call('/series/one/test/BAD')).status, 404);
    assert.equal((await call('/series/two/test/AAA')).status, 404);
    assert.equal((await call('/series/one/val/AAA')).status, 404);
    assert.equal((await call('/series/one/other/AAA')).status, 400);
    assert.equal((await call(`/series/one/test/${encodeURIComponent('bad symbol!')}`)).status, 400);
    console.log('PASS: 5 - series index and detail, and unusable or invalid requests are refused');

    console.log('All 5 tests passed.');
} finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
}