// server/features/consensus/test.js
// Tests the /api/consensus route with fake candle & ML handlers (no internet or running ML server needed).

import assert from 'node:assert/strict';
import express from 'express';
import { createConsensusRouter } from './routes.js';
import { shiftDays } from '../marketdata/dates.js';

function makeCandles(count, trend = 0.001) {
    const out = [];
    let date = '2025-01-01';
    let price = 100;
    for (let i = 0; i < count; i++) {
        price = price * (1 + trend);
        out.push({ date, open: price, high: price * 1.01, low: price * 0.99, close: price, volume: 100000 });
        date = shiftDays(date, 1);
    }
    return out;
}

const equities = {
    TCS: { symbol: 'TCS', name: 'Tata Consultancy Services', instrumentKey: 'NSE_EQ|TCS' },
    SHORT: { symbol: 'SHORT', name: 'Short Co', instrumentKey: 'NSE_EQ|SHORT' },
};

const longCandles = makeCandles(250, 0.002);
const shortCandles = makeCandles(50, 0.001);

let server;
let capturedMlPayload = null;
try {
    let mlMode = 'ok';
    const app = express();
    app.use('/api/consensus', createConsensusRouter({
        fetchEquities: async () => equities,
        fetchCandles: async (key) => (key === 'NSE_EQ|TCS' ? longCandles : shortCandles),
        getToday: () => longCandles[longCandles.length - 1].date,
        getWeights: () => ({ version: 2, rules: 0.45, lstm: 0.3, sentiment: 0.25 }),
        runMlConsensus: async (payload) => {
            capturedMlPayload = payload;
            if (mlMode === 'down') throw new Error('ECONNREFUSED');
            return {
                symbol: payload.symbol,
                verdict: 'Conflict: the sources disagree',
                votes: {
                    rules: { vote: payload.rule_bias === 'bullish' ? 1 : 0, counted: true },
                    lstm: { vote: -1, counted: false },
                    sentiment: { vote: -1, counted: true },
                    risk: { vote: 1, approved: true, status: 'approved', counted: true },
                },
                summary: [`Rule-based signal: ${payload.rule_bias}.`, 'LSTM: 42%', 'News: 2 negative', 'Risk guardrail: Within limits (R=1)'],
                risk: { ok: true, status: 'approved', approved: true, metrics: payload.risk_metrics, reasons: ['ATR 1.4% <= 3.5%'] },
                notes: [],
            };
        },
    }));

    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${server.address().port}/api/consensus`;

    // 1. Validation & missing data
    assert.equal((await fetch(`${base}/BAD!`)).status, 400);
    assert.equal((await fetch(`${base}/UNKNOWN`)).status, 404);
    assert.equal((await fetch(`${base}/SHORT`)).status, 422);
    console.log('PASS: 1 - symbol and candle count validation');

    // 2. Normal consensus flow + risk telemetry forwarded
    const okRes = await fetch(`${base}/tcs`);
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.symbol, 'TCS');
    assert.equal(okBody.rule.bias, 'bullish');
    assert.ok(okBody.risk && typeof okBody.risk.atrPct === 'number' && typeof okBody.risk.volatilityPct === 'number');
    assert.ok(capturedMlPayload?.risk_metrics && typeof capturedMlPayload.risk_metrics.max_drawdown_pct === 'number');
    assert.equal(capturedMlPayload?.weights?.version, 2);
    assert.equal(okBody.activeWeights?.rules, 0.45);
    assert.equal(okBody.consensus.verdict, 'Conflict: the sources disagree');
    console.log('PASS: 2 - normal consensus response with risk telemetry');

    // 3. ML service unavailable -> 503
    mlMode = 'down';
    const errRes = await fetch(`${base}/TCS`);
    assert.equal(errRes.status, 503);
    const errBody = await errRes.json();
    assert.match(errBody.error, /ML service/i);
    console.log('PASS: 3 - graceful 503 when ML service is unavailable');

    console.log('All 3 tests passed.');
} finally {
    if (server) server.close();
}
