// server/features/signals/test.js
// Tests the signals feature with fake data on a TEMPORARY database.
// Never calls Upstox or Groq. Never touches the real database.

import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { sma, ema, rsi, macd, bollingerBands, atr, avgVolume, fiftyTwoWeek } from './indicators.js';
import { computeSignal, computeHistoricalContext, chartData } from './rules.js';
import { createScanner } from './scanner.js';
import { createSignalsRouter } from './routes.js';
import { shiftDays } from '../marketdata/dates.js';

// ── Helpers ──
const near = (actual, expected, tolerance, label = '') =>
    assert.ok(Math.abs(actual - expected) <= tolerance, `${label} expected ~${expected}, got ${actual}`);

function makeCandles(count, { startPrice = 100, trend = 0, volatility = 0, startDate = '2025-01-02' } = {}) {
    const candles = [];
    let date = startDate;
    let price = startPrice;
    for (let i = 0; i < count; i++) {
        // skip weekends
        const d = new Date(`${date}T00:00:00Z`);
        const day = d.getUTCDay();
        if (day === 0) { date = shiftDays(date, 1); continue; }
        if (day === 6) { date = shiftDays(date, 2); continue; }

        price = price * (1 + trend) + volatility * Math.sin(i);
        price = Math.max(price, 1); // keep positive
        const p = Math.round(price * 100) / 100;
        candles.push({
            date,
            open: p,
            high: Math.round((p * 1.01) * 100) / 100,
            low: Math.round((p * 0.99) * 100) / 100,
            close: p,
            volume: 1000000 + i * 1000,
        });
        date = shiftDays(date, 1);
    }
    return candles;
}

// ═══════════════════════════════════════════════════════════════
// ── 1. SMA ──
{
    const result = sma([1, 2, 3, 4, 5], 3);
    assert.deepEqual(result, [null, null, 2, 3, 4]);
    assert.equal(sma([1, 2], 5), null); // too short
    assert.equal(sma(null, 3), null);
    console.log('PASS: 1 - SMA');
}

// ── 2. EMA ──
{
    const result = ema([10, 10, 10, 10, 10], 3);
    assert.equal(result.length, 5);
    assert.equal(result[0], null);
    assert.equal(result[1], null);
    assert.equal(result[2], 10);  // seed = SMA of first 3
    assert.equal(result[3], 10);  // constant
    assert.equal(result[4], 10);
    assert.equal(ema([1], 5), null); // too short
    console.log('PASS: 2 - EMA');
}

// ── 3. RSI ──
{
    // Strictly rising series → RSI = 100
    const rising = Array.from({ length: 20 }, (_, i) => 100 + i);
    const r = rsi(rising, 14);
    assert.notEqual(r, null);
    assert.equal(r[14], 100); // only gains
    assert.equal(r[15], 100);

    // Strictly falling series → RSI = 0
    const falling = Array.from({ length: 20 }, (_, i) => 200 - i);
    const rf = rsi(falling, 14);
    assert.equal(rf[14], 0);

    assert.equal(rsi([1, 2, 3], 14), null); // too short
    console.log('PASS: 3 - RSI (Wilder smoothing)');
}

// ── 4. MACD ──
{
    // Constant series → all MACD values should be 0
    const constant = new Array(50).fill(100);
    const m = macd(constant, 12, 26, 9);
    assert.notEqual(m, null);
    const lastMacd = m.macdLine[m.macdLine.length - 1];
    const lastSignal = m.signalLine[m.signalLine.length - 1];
    const lastHist = m.histogram[m.histogram.length - 1];
    assert.equal(lastMacd, 0);
    assert.equal(lastSignal, 0);
    assert.equal(lastHist, 0);

    assert.equal(macd([1, 2], 12, 26, 9), null); // too short
    console.log('PASS: 4 - MACD');
}

// ── 5. Bollinger Bands ──
{
    // Constant series → bandwidth = 0
    const constant = new Array(25).fill(50);
    const bb = bollingerBands(constant, 20, 2);
    assert.notEqual(bb, null);
    const lastIdx = bb.upper.length - 1;
    assert.equal(bb.upper[lastIdx], 50); // mean + 0 * 2 = 50
    assert.equal(bb.middle[lastIdx], 50);
    assert.equal(bb.lower[lastIdx], 50);

    assert.equal(bollingerBands([1, 2], 20, 2), null);
    console.log('PASS: 5 - Bollinger Bands');
}

// ── 6. ATR ──
{
    const candles = Array.from({ length: 20 }, (_, i) => ({
        open: 100, high: 110, low: 90, close: 100, volume: 1000,
    }));
    const a = atr(candles, 14);
    assert.notEqual(a, null);
    // True range for each bar = max(110-90, |110-100|, |90-100|) = 20
    assert.equal(a[14], 20);

    assert.equal(atr([{ high: 1, low: 1, close: 1 }], 14), null);
    console.log('PASS: 6 - ATR');
}

// ── 7. avgVolume and fiftyTwoWeek ──
{
    const candles = Array.from({ length: 25 }, (_, i) => ({
        open: 100 + i, high: 110 + i, low: 90 + i, close: 100 + i, volume: 1000,
    }));
    assert.equal(avgVolume(candles, 20), 1000);

    const w52 = fiftyTwoWeek(candles);
    assert.notEqual(w52, null);
    assert.equal(w52.high, 134); // high of last candle = 110+24
    assert.equal(w52.low, 90);   // low of first candle

    assert.equal(fiftyTwoWeek([{high:1, low:1, close:1}]), null); // need >= 2
    console.log('PASS: 7 - avgVolume and fiftyTwoWeek');
}

// ═══════════════════════════════════════════════════════════════
// ── 8. computeSignal — rising trend → bullish ──
{
    const candles = makeCandles(300, { trend: 0.001, startPrice: 100 });
    assert.ok(candles.length >= 210, `Generated ${candles.length} candles, need >= 210`);
    const signal = computeSignal(candles, { symbol: 'TEST', name: 'Test Inc' });
    assert.equal(signal.symbol, 'TEST');
    assert.equal(signal.bias, 'bullish');
    assert.ok(signal.score > 0, `Expected positive score, got ${signal.score}`);
    assert.ok(signal.reasons.length > 0);
    assert.equal(signal.dataQuality.enough, true);
    console.log('PASS: 8 - computeSignal bullish on rising trend');
}

// ── 9. computeSignal — falling trend → bearish ──
{
    const candles = makeCandles(300, { trend: -0.001, startPrice: 500 });
    assert.ok(candles.length >= 210);
    const signal = computeSignal(candles, { symbol: 'FALL', name: 'Falling Inc' });
    assert.equal(signal.bias, 'bearish');
    assert.ok(signal.score < 0, `Expected negative score, got ${signal.score}`);
    console.log('PASS: 9 - computeSignal bearish on falling trend');
}

// ── 10. computeSignal — insufficient data → unavailable ──
{
    const shortCandles = makeCandles(50, { startPrice: 100 });
    const signal = computeSignal(shortCandles, { symbol: 'SHORT', name: 'Short Data' });
    assert.equal(signal.bias, 'unavailable');
    assert.equal(signal.strength, 'Unavailable');
    assert.equal(signal.dataQuality.enough, false);
    console.log('PASS: 10 - computeSignal unavailable on short data');
}

// ── 11. Historical context — bias neutral → not computed ──
{
    const hc = computeHistoricalContext([], 'neutral');
    assert.equal(hc.available, false);
    const hc2 = computeHistoricalContext([], 'unavailable');
    assert.equal(hc2.available, false);
    console.log('PASS: 11 - historical context skipped for neutral/unavailable');
}

// ── 12. chartData output ──
{
    const candles = makeCandles(300, { trend: 0.001, startPrice: 100 });
    const chart = chartData(candles);
    assert.ok(chart.length <= 250, 'chartData should return at most 250 points');
    assert.ok(chart.length > 0);
    // Each point should have date, close, volume, sma20, sma50, sma200
    const point = chart[chart.length - 1];
    assert.ok('date' in point);
    assert.ok('close' in point);
    assert.ok('volume' in point);
    assert.ok('sma20' in point);
    assert.ok('sma50' in point);
    assert.ok('sma200' in point);
    console.log('PASS: 12 - chartData structure');
}

// ═══════════════════════════════════════════════════════════════
// ── Database and route tests ──

const testDbPath = path.join(os.tmpdir(), `quantsentinel-test-signals-${Date.now()}.db`);
process.env.QS_DB_PATH = testDbPath;
const { default: db } = await import('../../db/database.js');
const { initMarketDataTables } = await import('../marketdata/priceStore.js');
initMarketDataTables(db);

// Generate candles for two fake stocks
const bullishCandles = makeCandles(300, { trend: 0.001, startPrice: 100 });
const shortCandles = makeCandles(50, { startPrice: 200 });

// Fake fetchers that never call Upstox
const fakeEquities = {
    ALPHA: { symbol: 'ALPHA', name: 'Alpha Corp', instrumentKey: 'NSE_EQ|ALPHA' },
    BETA: { symbol: 'BETA', name: 'Beta Ltd', instrumentKey: 'NSE_EQ|BETA' },
    BROKEN: { symbol: 'BROKEN', name: 'Broken Inc', instrumentKey: 'NSE_EQ|BROKEN' },
};
const fakeLoadEquities = async () => fakeEquities;
const fakeFetchCandles = async (key) => {
    if (key === 'NSE_EQ|ALPHA') return bullishCandles;
    if (key === 'NSE_EQ|BETA') return shortCandles;
    if (key === 'NSE_EQ|BROKEN') throw new Error('Simulated network error');
    return [];
};
const fakeToday = () => bullishCandles[bullishCandles.length - 1].date;
const fakeExplainer = async (signal) => ({
    explanation: `Template explanation for ${signal.symbol}`,
    aiGenerated: false,
    reason: 'Test mode',
});

let server;
try {
    // ── 13. Scanner: one failing stock doesn't stop the scan ──
    {
        const scanner = createScanner({
            db,
            fetchCandles: fakeFetchCandles,
            loadEquities: fakeLoadEquities,
            getToday: fakeToday,
            getSymbols: () => ['ALPHA', 'BETA', 'BROKEN'],
            delay: 0,
        });

        const result = await scanner.startScan({ force: true });
        assert.equal(result.started, true);

        // Wait for scan to finish
        await new Promise(r => {
            const check = () => {
                const s = scanner.getState();
                if (s.status === 'done') return r();
                setTimeout(check, 50);
            };
            check();
        });

        const state = scanner.getState();
        assert.equal(state.status, 'done');
        assert.equal(state.total, 3);
        assert.equal(state.done, 3);
        // ALPHA should produce a signal, BETA too (unavailable bias), BROKEN should fail
        assert.ok(state.results.length >= 2, `Expected at least 2 results, got ${state.results.length}`);
        assert.ok(state.failed.length >= 1, `Expected at least 1 failure, got ${state.failed.length}`);
        const brokenFail = state.failed.find(f => f.symbol === 'BROKEN');
        assert.ok(brokenFail, 'BROKEN should be in failed list');
        console.log('PASS: 13 - scanner handles failures gracefully');
    }

    // ── 14. Scanner: second scan blocked while one is running ──
    {
        const scanner = createScanner({
            db,
            fetchCandles: async (key) => {
                await new Promise(r => setTimeout(r, 200));
                return bullishCandles;
            },
            loadEquities: fakeLoadEquities,
            getToday: fakeToday,
            getSymbols: () => ['ALPHA'],
            delay: 0,
        });

        const r1 = await scanner.startScan({ force: true });
        assert.equal(r1.started, true);
        const r2 = await scanner.startScan({ force: true });
        assert.equal(r2.started, false);
        assert.match(r2.reason, /already running/i);

        // Wait for the first scan to finish
        await new Promise(r => {
            const check = () => {
                if (scanner.getState().status === 'done') return r();
                setTimeout(check, 50);
            };
            check();
        });
        console.log('PASS: 14 - concurrent scan prevention');
    }

    // ── 15–18. Route tests ──
    {
        const app = express();
        app.use(express.json());
        app.use('/api/signals', createSignalsRouter({
            db,
            fetchCandles: fakeFetchCandles,
            loadEquities: fakeLoadEquities,
            getToday: fakeToday,
            explainer: fakeExplainer,
universeSymbols: ['ALPHA', 'BETA', 'BROKEN'],
        }));
        server = app.listen(0);
        await new Promise(r => server.once('listening', r));
        const base = `http://127.0.0.1:${server.address().port}/api/signals`;

        const call = async (method, urlPath, body) => {
            const opts = { method, headers: { 'Content-Type': 'application/json' } };
            if (body) opts.body = JSON.stringify(body);
            const response = await fetch(base + urlPath, opts);
            return { status: response.status, data: await response.json() };
        };

        // 15. GET /scan — initially idle
        {
            const { status, data } = await call('GET', '/scan');
            assert.equal(status, 200);
            assert.equal(data.status, 'idle');
            console.log('PASS: 15 - GET /scan (idle)');
        }

        // 16. POST /scan/start — starts a scan
        {
            const { status, data } = await call('POST', '/scan/start');
            assert.equal(status, 200);
            assert.equal(data.started, true);

            // Wait for scan to finish
            await new Promise(r => {
                const check = async () => {
                    const { data } = await call('GET', '/scan');
                    if (data.status === 'done') return r();
                    setTimeout(check, 100);
                };
                check();
            });

            const { data: scanData } = await call('GET', '/scan');
            assert.equal(scanData.status, 'done');
            assert.ok(scanData.results.length > 0, 'Should have results');
            console.log('PASS: 16 - POST /scan/start + poll until done');
        }

        // 17. GET /stock/:symbol — full detail
        {
            const { status, data } = await call('GET', '/stock/ALPHA');
            assert.equal(status, 200);
            assert.ok(data.signal, 'Should have signal');
            assert.ok(data.chart, 'Should have chart');
            assert.ok(data.chart.length > 0, 'Chart should have points');
            assert.equal(data.signal.symbol, 'ALPHA');
            assert.ok(data.signal.indicators, 'Should have indicators');

            const { status: s404 } = await call('GET', '/stock/NOSYMBOL');
            assert.equal(s404, 404);
            console.log('PASS: 17 - GET /stock/:symbol');
        }

        // 18. POST /explain
        {
            const { status, data } = await call('POST', '/explain', { symbol: 'ALPHA' });
            assert.equal(status, 200);
            assert.ok(data.explanation, 'Should have explanation');
            assert.equal(data.aiGenerated, false);

            const { status: s400 } = await call('POST', '/explain', {});
            assert.equal(s400, 400);
            console.log('PASS: 18 - POST /explain');
        }
    }

    console.log('\nAll 18 tests passed.');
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
