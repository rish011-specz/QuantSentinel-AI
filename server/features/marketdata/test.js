// server/features/marketdata/test.js
// Tests the market data layer with fake prices on a TEMPORARY database.
// Your real database is never touched and Upstox is never contacted.

import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { shiftDays, todayIst } from './dates.js';
import { extractEquities, parseCandles } from './upstoxHistory.js';
import { ensureHistory, getCandles, initMarketDataTables, resolveInstrument } from './priceStore.js';
import {
    alignedStockReturns,
    buildPortfolioSeries,
    computeRiskContributions,
    computeRiskMetrics,
} from './analytics.js';
import { buildPortfolioAnalytics } from './portfolioAnalytics.js';
import { createMarketDataRouter } from './routes.js';

const near = (actual, expected, tolerance, label = '') =>
    assert.ok(Math.abs(actual - expected) <= tolerance, `${label} expected ${expected}, got ${actual}`);

// ---------- Pure logic ----------
{
    const body = {
        status: 'success',
        data: {
            candles: [
                ['2026-11-27T00:00:00+05:30', 25839.25, 25909.15, 25565.9, 25607.2, 0, 0],
                ['2026-11-26T00:00:00+05:30', 25873.2, 25974.95, 25733.5, 25884.5, 0, 0],
                ['2026-11-20T00:00:00+05:30', 25368.0, 25808.8, 25345.2, 25800.6, 0, 0],
                ['bad'],
                ['2026-11-19T00:00:00+05:30', 'x', 1, 1, 1],
            ],
        },
    };
    const candles = parseCandles(body);
    assert.equal(candles.length, 3);
    assert.deepEqual(candles.map((c) => c.date), ['2026-11-20', '2026-11-26', '2026-11-27']);
    assert.equal(candles[2].close, 25607.2);
    assert.throws(() => parseCandles({}), /no candle data/);
    console.log('PASS: 1 - candle parsing (real Upstox format)');
}

{
    const map = extractEquities([
        { segment: 'NSE_EQ', instrument_type: 'EQ', trading_symbol: 'TCS', name: 'TCS', instrument_key: 'NSE_EQ|INE467B01029' },
        { segment: 'NSE_FO', instrument_type: 'FUT', trading_symbol: 'TCS26NOVFUT', instrument_key: 'NSE_FO|1' },
        { segment: 'NSE_EQ', instrument_type: 'BE', trading_symbol: 'XYZ', instrument_key: 'NSE_EQ|2' },
    ]);
    assert.deepEqual(Object.keys(map), ['TCS']);
    assert.equal(map.TCS.instrumentKey, 'NSE_EQ|INE467B01029');
    assert.equal(shiftDays('2026-03-01', -1), '2026-02-28');
    assert.equal(todayIst(Date.UTC(2026, 10, 27, 20, 0, 0)), '2026-11-28');
    console.log('PASS: 2 - instrument list and dates');
}

{
    const dates = ['2026-02-02', '2026-02-03', '2026-02-04', '2026-02-05'];
    const closes = new Map([
        ['2026-02-02', 100],
        ['2026-02-03', 110],
        ['2026-02-04', 99],
        ['2026-02-05', 108.9],
    ]);
    const transactions = [
        { id: 1, stock_id: 1, type: 'BUY', quantity: 10, trade_date: '2026-02-02' },
        { id: 2, stock_id: 1, type: 'BUY', quantity: 10, trade_date: '2026-02-04' },
    ];
    const { points } = buildPortfolioSeries({ transactions, closesByStock: { 1: closes }, dates });
    assert.deepEqual(points.map((p) => p.value), [1000, 1100, 1980, 2178]);
    assert.deepEqual(points.map((p) => p.dailyPnl), [null, 100, -110, 198]);
    near(points[1].dailyReturn, 0.1, 1e-9);
    near(points[2].dailyReturn, -0.1, 1e-9);
    near(points[3].dailyReturn, 0.1, 1e-9); // the second purchase does not distort the return
    near(points[3].cumReturn, 0.089, 1e-9);

    const sold = buildPortfolioSeries({
        transactions: [
            { id: 1, stock_id: 1, type: 'BUY', quantity: 10, trade_date: '2026-02-02' },
            { id: 2, stock_id: 1, type: 'SELL', quantity: 10, trade_date: '2026-02-04' },
        ],
        closesByStock: { 1: closes },
        dates,
    });
    assert.equal(sold.points.length, 3);
    assert.equal(sold.points[2].value, 0);
    console.log('PASS: 3 - portfolio series ignores buys and sells in returns');
}

{
    const dates = Array.from({ length: 40 }, (_, i) => shiftDays('2026-01-01', i));
    const portfolio = dates.map((date, i) => ({ date, r: i % 2 === 0 ? 0.01 : -0.01 }));
    const bench = dates.map((date, i) => ({ date, r: i % 2 === 0 ? 0.005 : -0.005 }));
    const m = computeRiskMetrics({ portfolioReturns: portfolio, benchmarkReturns: bench });
    near(m.volatility.annualPercent, 16.08, 0.05, 'volatility');
    near(m.sharpe.value, -0.4, 0.02, 'sharpe');
    near(m.maxDrawdown.percent, -1.19, 0.01, 'drawdown');
    near(m.beta.value, 2, 0.001, 'beta');

    const short = computeRiskMetrics({ portfolioReturns: portfolio.slice(0, 10), benchmarkReturns: bench });
    for (const key of ['volatility', 'sharpe', 'maxDrawdown', 'beta']) {
        assert.equal(short[key].available, false);
        assert.match(short[key].reason, /at least 30/);
    }

    const dd = computeRiskMetrics({
        portfolioReturns: [
            { date: '2026-01-01', r: 0.1 },
            { date: '2026-01-02', r: -0.2 },
            { date: '2026-01-03', r: 0.05 },
        ],
        benchmarkReturns: [],
        minObs: 3,
    });
    near(dd.maxDrawdown.percent, -20, 0.01, 'known drawdown');
    assert.equal(dd.maxDrawdown.peakDate, '2026-01-01');
    assert.equal(dd.maxDrawdown.troughDate, '2026-01-02');
    assert.equal(dd.beta.available, false);
    console.log('PASS: 4 - volatility, Sharpe, drawdown, beta, and honest "needs more history"');
}

{
    const a = Array.from({ length: 40 }, (_, i) => 0.02 * (i % 2 === 0 ? 1 : -1));
    const b = Array.from({ length: 40 }, (_, i) => 0.01 * (Math.floor(i / 2) % 2 === 0 ? 1 : -1));
    const result = computeRiskContributions({ returnsByStock: { 1: a, 2: b }, weights: { 1: 0.5, 2: 0.5 } });
    assert.equal(result.available, true);
    const byId = Object.fromEntries(result.items.map((item) => [item.id, item.percent]));
    near(byId[1], 80, 0.01, 'stock 1');
    near(byId[2], 20, 0.01, 'stock 2');

    const aligned = alignedStockReturns({
        dates: ['d1', 'd2', 'd3', 'd4'],
        closeAtById: { 1: [100, 110, 121, 133.1], 2: [50, 50, 55, 55] },
        lastN: 2,
    });
    assert.deepEqual(aligned.dates, ['d3', 'd4']);
    near(aligned.returnsById[2][0], 0.1, 1e-9);
    near(aligned.returnsById[2][1], 0, 1e-9);
    console.log('PASS: 5 - risk contribution per stock');
}

// ---------- Database and routes ----------
const testDbPath = path.join(os.tmpdir(), `quantsentinel-test-marketdata-${Date.now()}.db`);
process.env.QS_DB_PATH = testDbPath;
const { default: db } = await import('../../db/database.js');
initMarketDataTables(db);

function tradingDates(start, count) {
    const out = [];
    let date = start;
    while (out.length < count) {
        const day = new Date(`${date}T00:00:00Z`).getUTCDay();
        if (day !== 0 && day !== 6) out.push(date);
        date = shiftDays(date, 1);
    }
    return out;
}

let server;
try {
    // Price storage
    {
        let calls = 0;
        let lastFrom = null;
        const fetcher = async (key, from) => {
            calls += 1;
            lastFrom = from;
            return [
                { date: '2026-11-26', open: 1, high: 2, low: 1, close: 1.5, volume: 0 },
                { date: '2026-11-27', open: 1, high: 2, low: 1, close: 1.6, volume: 0 },
            ];
        };
        const now = Date.UTC(2026, 10, 28, 10, 0, 0);
        await ensureHistory({ db, key: 'K', fromDate: '2026-01-01', today: '2026-11-27', fetcher, now });
        assert.equal(calls, 1);
        await ensureHistory({ db, key: 'K', fromDate: '2026-01-01', today: '2026-11-27', fetcher, now: now + 3600000 });
        assert.equal(calls, 1); // synced within 4 hours: Upstox not asked again
        await ensureHistory({ db, key: 'K', fromDate: '2026-01-01', today: '2026-11-27', fetcher, now: now + 5 * 3600000 });
        assert.equal(calls, 2);
        assert.equal(lastFrom, '2026-11-20'); // only the recent window is refreshed
        await ensureHistory({ db, key: 'K', fromDate: '2025-01-01', today: '2026-11-27', fetcher, now: now + 6 * 3600000 });
        assert.equal(calls, 3);
        assert.equal(lastFrom, '2025-01-01'); // older data requested: fetched from the earlier date
        assert.equal(getCandles(db, 'K').length, 2);

        let downloads = 0;
        const loadEquities = async () => {
            downloads += 1;
            return { TCS: { symbol: 'TCS', name: 'Tata Consultancy Services', instrumentKey: 'NSE_EQ|INE467B01029' } };
        };
        assert.equal((await resolveInstrument({ db, symbol: 'TCS', loadEquities })).instrumentKey, 'NSE_EQ|INE467B01029');
        await resolveInstrument({ db, symbol: 'TCS', loadEquities });
        assert.equal(await resolveInstrument({ db, symbol: 'NOPE', loadEquities }), null);
        assert.equal(downloads, 1);
        console.log('PASS: 6 - saved prices and instrument lookup avoid repeated downloads');
    }

    // Portfolio analytics and routes with fake prices
    const dates = tradingDates('2026-09-01', 70);
    const lastDate = dates[dates.length - 1];
    const makeCandles = (base, amplitude, phase) =>
        dates.map((date, i) => {
            const close = Math.round(base * (1 + amplitude * Math.sin(i + phase)) * 100) / 100;
            return { date, open: close, high: close, low: close, close, volume: 0 };
        });
    const stockCandles = makeCandles(100, 0.02, 0);
    const benchCandles = makeCandles(20000, 0.01, 0.5);
    const fetchCandles = async (key, from, to) =>
        (key === 'NSE_INDEX|Nifty 50' ? benchCandles : stockCandles).filter((c) => c.date >= from && c.date <= to);
    const loadEquities = async () => ({
        TCS: { symbol: 'TCS', name: 'Tata Consultancy Services', instrumentKey: 'NSE_EQ|TEST' },
    });

    const tcsId = Number(
        db
            .prepare('INSERT INTO stocks (symbol, exchange, company_name) VALUES (?, ?, ?)')
            .run('TCS', 'NSE', 'Tata Consultancy Services').lastInsertRowid
    );
    db.prepare('INSERT INTO transactions (stock_id, type, quantity, price, fees, trade_date) VALUES (?, ?, ?, ?, ?, ?)').run(
        tcsId, 'BUY', 10, 100, 0, dates[0]
    );

    {
        const empty = await buildPortfolioAnalytics({
            db: { prepare: () => ({ all: () => [] }) },
            fetchCandles,
            loadEquities,
            today: lastDate,
        });
        assert.equal(empty.hasData, false);

        const result = await buildPortfolioAnalytics({ db, fetchCandles, loadEquities, today: lastDate });
        assert.equal(result.hasData, true);
        assert.equal(result.series.available, true);
        assert.equal(result.series.points.length, 70);
        assert.equal(result.risk.volatility.available, true);
        assert.equal(result.risk.beta.available, true);
        assert.equal(result.risk.contributions.available, true);
        near(result.risk.contributions.items[0].percent, 100, 0.01, 'single stock contribution');
        assert.equal(result.lastSession.date, lastDate);
        assert.equal(result.source, 'Upstox daily candles (end of day, not live)');
        console.log('PASS: 7 - portfolio analytics with enough history');
    }

    // A BSE holding makes the whole analysis unavailable (nothing partial is shown).
    const infyId = Number(
        db.prepare('INSERT INTO stocks (symbol, exchange, company_name) VALUES (?, ?, ?)').run('INFY', 'BSE', 'Infosys').lastInsertRowid
    );
    db.prepare('INSERT INTO transactions (stock_id, type, quantity, price, fees, trade_date) VALUES (?, ?, ?, ?, ?, ?)').run(
        infyId, 'BUY', 5, 50, 0, dates[5]
    );
    {
        const result = await buildPortfolioAnalytics({ db, fetchCandles, loadEquities, today: lastDate });
        assert.equal(result.series.available, false);
        assert.match(result.series.reason, /NSE/);
        assert.equal(result.risk.available, false);
        console.log('PASS: 8 - unsupported stock makes analytics unavailable instead of partial');
    }

    const app = express();
    app.use(express.json());
    app.use('/api/data', createMarketDataRouter({ db, fetchCandles, loadEquities, getToday: () => lastDate }));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/data`;
    const call = async (method, urlPath) => {
        const response = await fetch(base + urlPath, { method });
        return { status: response.status, data: await response.json() };
    };

    {
        const { status, data } = await call('GET', '/indices');
        assert.equal(status, 200);
        assert.equal(data.indices.length, 5);
        assert.equal(data.indices[0].available, true);
        const last = benchCandles[benchCandles.length - 1].close;
        const previous = benchCandles[benchCandles.length - 2].close;
        assert.equal(data.indices[0].close, last);
        near(data.indices[0].change, last - previous, 0.01, 'index change');

        const history = await call('GET', '/history/nifty50?range=1M');
        assert.equal(history.status, 200);
        assert.ok(history.data.candles.length > 5);
        assert.deepEqual(
            Object.keys(history.data.candles[0]).sort(),
            ['close', 'date', 'high', 'low', 'open', 'volume']
        );
        assert.equal((await call('GET', '/history/nifty50?range=ALL')).status, 200);
        const oneDay = await call('GET', '/history/nifty50?range=1D');
        assert.equal(oneDay.status, 200);
        assert.equal(oneDay.data.candles.length, 1);
        assert.equal((await call('GET', '/history/nope?range=1M')).status, 404);
        assert.equal((await call('GET', '/history/nifty50?range=5Y')).status, 400);
        console.log('PASS: 9 - index routes');
    }

    {
        const stock = await call('GET', '/stock/TCS?range=3M');
        assert.equal(stock.status, 200);
        assert.equal(stock.data.source, 'Upstox daily candles (end of day, not live)');
        assert.ok(stock.data.candles.length > 5);
        assert.deepEqual(
            Object.keys(stock.data.candles[0]).sort(),
            ['close', 'date', 'high', 'low', 'open', 'volume']
        );
        assert.equal((await call('GET', '/stock/TCS?range=1W')).status, 200);
        assert.equal((await call('GET', '/stock/TCS?range=1D')).data.candles.length, 1);
        assert.equal((await call('GET', '/stock/TCS?range=ALL')).status, 200);
        assert.equal((await call('GET', '/stock/TCS?range=5Y')).status, 400);
        console.log('PASS: stock route returns daily OHLCV and supported ranges');
    }

    {
        const first = await call('POST', '/refresh-prices');
        assert.equal(first.status, 200);
        assert.equal(first.data.updated.length, 1);
        assert.equal(first.data.skipped.length, 1); // the BSE stock
        const row = db.prepare("SELECT current_price, price_source FROM stocks WHERE symbol = 'TCS'").get();
        assert.equal(row.current_price, stockCandles[stockCandles.length - 1].close);
        assert.equal(row.price_source, 'Upstox close');

        db.prepare("UPDATE stocks SET price_source = 'manual', price_updated_at = '2099-01-01T00:00:00.000Z' WHERE symbol = 'TCS'").run();
        const second = await call('POST', '/refresh-prices');
        assert.equal(second.data.updated.length, 0);
        assert.equal(second.data.skipped.length, 2); // a newer manual price is kept
        assert.equal((await call('GET', '/portfolio-analytics')).status, 200);
        console.log('PASS: 10 - refresh prices keeps a newer manual price');
    }

    console.log('All market-data checks passed.');
} finally {
    if (server) server.close();
    db.close();
    try {
        fs.unlinkSync(testDbPath);
        console.log('Test database deleted.');
    } catch {
        console.log('Could not delete the test database file:', testDbPath);
    }
}