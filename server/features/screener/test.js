// server/features/screener/test.js
// Tests the screener maths, scanner and routes with fake prices and IN-MEMORY databases.
// Your real database and Upstox are never touched.

import assert from 'node:assert/strict';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { shiftDays } from '../marketdata/dates.js';
import { computeMetrics, rsiWilder, sma } from './screenerMath.js';
import { createScreenerScanner } from './screenerScanner.js';
import { createScreenerRouter } from './routes.js';

// ---------- Maths ----------
{
    assert.equal(sma([1, 2, 3, 4, 5], 5), 3);
    assert.equal(sma([1, 2], 5), null);
    assert.equal(rsiWilder(Array.from({ length: 20 }, (_, i) => 100 + i)), 100);
    assert.equal(rsiWilder(Array.from({ length: 20 }, (_, i) => 100 - i)), 0);
    assert.equal(rsiWilder(Array.from({ length: 20 }, () => 100)), 50);
    assert.equal(rsiWilder([1, 2, 3]), null);
    console.log('PASS: 1 - SMA and RSI');
}

{
    const candles = Array.from({ length: 300 }, (_, i) => ({
        date: shiftDays('2025-01-01', i),
        open: 100 + i,
        high: 101 + i,
        low: 99 + i,
        close: 100 + i,
        volume: i === 299 ? 3000 : 1000,
    }));
    const m = computeMetrics(candles);
    assert.equal(m.lastClose, 399);
    assert.equal(m.changePercent, 0.25);
    assert.equal(m.ret1M, 8.13);
    assert.equal(m.ret3M, 29.55);
    assert.equal(m.ret6M, 83.87);
    assert.equal(m.ret1Y, null); // fewer than a year of data: no number
    assert.equal(m.high52, 400);
    assert.equal(m.low52, 99);
    assert.equal(m.fromHighPercent, -0.25);
    assert.equal(m.fromLowPercent, 303.03);
    assert.equal(m.sma50, 374.5);
    assert.equal(m.sma200, 299.5);
    assert.equal(m.aboveSma50, true);
    assert.equal(m.aboveSma200, true);
    assert.equal(m.rsi14, 100);
    assert.equal(m.avgVolume20, 1100);
    assert.equal(m.volumeRatio, 2.73);
    assert.equal(m.fullYear, false);

    assert.equal(computeMetrics([candles[0]]), null);
    const short = computeMetrics(candles.slice(0, 10));
    assert.equal(short.sma50, null);
    assert.equal(short.aboveSma50, null);
    assert.equal(short.rsi14, null);
    console.log('PASS: 2 - screening metrics (hand-worked)');
}

// ---------- Scanner and routes ----------
function tradingDatesEndingAt(end, count) {
    const out = [];
    let date = end;
    while (out.length < count) {
        const day = new Date(`${date}T00:00:00Z`).getUTCDay();
        if (day !== 0 && day !== 6) out.push(date);
        date = shiftDays(date, -1);
    }
    return out.reverse();
}

const today = '2026-11-27';
const allCandles = tradingDatesEndingAt(today, 300).map((date, i) => ({
    date,
    open: 100 + i,
    high: 101 + i,
    low: 99 + i,
    close: 100 + i,
    volume: 1000,
}));
const fetchCandles = async (key, from, to) => {
    if (key === 'NSE_EQ|B') throw new Error('boom');
    return allCandles.filter((candle) => candle.date >= from && candle.date <= to);
};
const loadEquities = async () => ({
    A: { symbol: 'A', name: 'Alpha', instrumentKey: 'NSE_EQ|A' },
    B: { symbol: 'B', name: 'Beta', instrumentKey: 'NSE_EQ|B' },
    C: { symbol: 'C', name: 'Gamma', instrumentKey: 'NSE_EQ|C' },
});

async function waitUntilFinished(statusFn) {
    for (let i = 0; i < 250; i += 1) {
        const status = statusFn();
        if (status.status !== 'running') return status;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('The scan did not finish in time.');
}

{
    const db = new DatabaseSync(':memory:');
    const scanner = createScreenerScanner({
        db,
        fetchCandles,
        loadEquities,
        getSymbols: () => ['A', 'B', 'C', 'MISSING'],
        getToday: () => today,
        delayMs: 0,
    });

    assert.equal(scanner.status().status, 'idle');
    const first = scanner.start();
    const second = scanner.start();
    assert.equal(first.started, true);
    assert.equal(second.started, false); // a second scan cannot start while one is running
    assert.match(second.reason, /already running/);

    const done = await waitUntilFinished(() => scanner.status());
    assert.equal(done.status, 'done');
    assert.equal(done.total, 4);
    assert.equal(done.done, 4);
    assert.deepEqual(done.results.map((r) => r.symbol), ['A', 'C']);
    assert.equal(done.results[0].metrics.aboveSma50, true);
    assert.equal(typeof done.results[0].metrics.ret3M, 'number');
    const failed = Object.fromEntries(done.failed.map((f) => [f.symbol, f.reason]));
    assert.match(failed.B, /boom/); // one failing stock does not stop the scan
    assert.match(failed.MISSING, /not found/);
    console.log('PASS: 3 - scanner: failures do not stop it, and only one scan runs at a time');

    const cached = scanner.start();
    assert.equal(cached.started, false);
    assert.match(cached.reason, /4 hours/);
    assert.equal(scanner.start({ force: true }).started, true);
    const again = await waitUntilFinished(() => scanner.status());
    assert.equal(again.results.length, 2);
    console.log('PASS: 4 - fresh results are reused, force rescans');
    db.close();
}

{
    const db = new DatabaseSync(':memory:');
    const scanner = createScreenerScanner({
        db,
        fetchCandles,
        loadEquities: async () => {
            throw new Error('list download failed');
        },
        getSymbols: () => ['A', 'C'],
        getToday: () => today,
        delayMs: 0,
    });
    scanner.start();
    const result = await waitUntilFinished(() => scanner.status());
    assert.equal(result.status, 'error');
    assert.match(result.error, /list download failed/);
    assert.equal(result.results.length, 0);
    console.log('PASS: 5 - a failed instrument list download stops the scan with a clear error');
    db.close();
}

let server;
{
    const db = new DatabaseSync(':memory:');
    const app = express();
    app.use(
        '/api/screener',
        createScreenerRouter({ db, fetchCandles, loadEquities, getToday: () => today, getSymbols: () => ['A', 'C'], delayMs: 0 })
    );
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/screener`;
    const call = async (path = '', method = 'GET') => {
        const response = await fetch(base + path, { method });
        return { status: response.status, data: await response.json() };
    };

    assert.equal((await call()).data.status, 'idle');
    const started = await call('/start', 'POST');
    assert.equal(started.data.started, true);

    let finished;
    for (let i = 0; i < 250; i += 1) {
        finished = (await call()).data;
        if (finished.status !== 'running') break;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(finished.status, 'done');
    assert.equal(finished.results.length, 2);
    assert.equal(finished.source, 'Upstox daily candles (end of day, not live)');
    assert.equal((await call('/start', 'POST')).data.started, false);
    console.log('PASS: 6 - screener routes');

    server.close();
    db.close();
}

console.log('All 6 tests passed.');