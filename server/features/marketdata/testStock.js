// server/features/marketdata/testStock.js
// Tests the stock lookup route and statistics. Uses fake prices and a TEMPORARY database.

import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { computeStockStats } from './stockStats.js';
import { shiftDays } from './dates.js';

{
    const candles = [
        { date: '2026-01-01', high: 105, low: 95, close: 100, volume: 1000 },
        { date: '2026-02-01', high: 112, low: 108, close: 110, volume: 2000 },
        { date: '2026-03-01', high: 125, low: 119, close: 121, volume: 3000 },
    ];
    const stats = computeStockStats(candles);
    assert.equal(stats.lastClose, 121);
    assert.equal(stats.change, 11);
    assert.equal(stats.changePercent, 10);
    assert.equal(stats.returns['1M'], 21); // compared with the close on or before 30 days earlier
    assert.equal(stats.returns['3M'], null); // not enough history, so no number
    assert.equal(stats.returns['1Y'], null);
    assert.equal(stats.high52, 125);
    assert.equal(stats.low52, 95);
    assert.equal(stats.fullYear, false);
    assert.equal(stats.avgVolume20, 2000);
    assert.equal(computeStockStats([candles[0]]), null);
    console.log('PASS: 1 - stock statistics');
}

const testDbPath = path.join(os.tmpdir(), `quantsentinel-test-stock-${Date.now()}.db`);
process.env.QS_DB_PATH = testDbPath;
const { default: db } = await import('../../db/database.js');
const { createMarketDataRouter } = await import('./routes.js');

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
    const dates = tradingDates('2026-09-01', 70);
    const lastDate = dates[dates.length - 1];
    const candles = dates.map((date, i) => {
        const close = 100 + i;
        return { date, open: close, high: close + 1, low: close - 1, close, volume: 1000 };
    });
    const fetchCandles = async (key, from, to) => candles.filter((c) => c.date >= from && c.date <= to);
    const loadEquities = async () => ({
        TCS: { symbol: 'TCS', name: 'Tata Consultancy Services', instrumentKey: 'NSE_EQ|TEST' },
    });

    const app = express();
    app.use('/api/data', createMarketDataRouter({ db, fetchCandles, loadEquities, getToday: () => lastDate }));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/data`;
    const call = async (urlPath) => {
        const response = await fetch(base + urlPath);
        return { status: response.status, data: await response.json() };
    };

    const ok = await call('/stock/tcs?range=1M');
    assert.equal(ok.status, 200);
    assert.equal(ok.data.symbol, 'TCS');
    assert.equal(ok.data.name, 'Tata Consultancy Services');
    assert.equal(ok.data.stats.lastClose, 169);
    assert.equal(ok.data.stats.change, 1);
    assert.ok(ok.data.candles.length > 15 && ok.data.candles.length < 30);
    assert.equal(ok.data.candles[ok.data.candles.length - 1].close, 169);
    assert.equal(ok.data.source, 'Upstox daily candles (end of day, not live)');

    assert.equal((await call('/stock/NOPE?range=1M')).status, 404);
    assert.equal((await call('/stock/bad!!?range=1M')).status, 400);
    assert.equal((await call('/stock/TCS?range=5Y')).status, 400);
    console.log('PASS: 2 - stock route (found, not found, invalid symbol, invalid range)');

    console.log('All 2 tests passed.');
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