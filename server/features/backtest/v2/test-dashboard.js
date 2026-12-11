// server/features/backtest/v2/test-dashboard.js
// Run: node server/features/backtest/v2/test-dashboard.js   (synthetic data, no internet)

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { runExperiment, toDashboardJson, DEFAULT_CFG } from './pipeline.js';
import { buildDashboardData } from './export-dashboard.js';
import { createBacktestV2Router } from './dashboardRoutes.js';

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }
function fake(n, seed, drift) {
    const r = rng(seed); const out = []; let p = 100;
    for (let i = 0; i < n; i++) {
        const o = p * (1 + (r() - 0.5) * 0.006); p *= 1 + drift + Math.sin(i / 150) * 0.001 + (r() - 0.5) * 0.03;
        out.push({ date: new Date(Date.UTC(2018, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: o, high: Math.max(o, p) * 1.004, low: Math.min(o, p) * 0.996, close: p, volume: 1000 + Math.floor(r() * 900) });
    }
    return out;
}
let passed = 0; const test = async (n, f) => { await f(); passed++; console.log('PASS', n); };

const universe = {}; for (let k = 1; k <= 5; k++) universe['S' + k] = fake(2300, 60 + k, 0.0002 + k * 0.0001);
const sig = (c) => ({ bias: c.length % 60 < 30 ? 'bullish' : 'bearish' });
const stored = JSON.parse(JSON.stringify(toDashboardJson(runExperiment({ universe, computeSignal: sig, cfg: DEFAULT_CFG }))));
const D = buildDashboardData({ universe, stored, computeSignal: sig });

await test('exporter verifies against stored results and keeps the stored shape', () => {
    assert.strictEqual(D.source.verifiedAgainstStored, true);
    assert.strictEqual(D.kind, 'backtest-v2-dashboard');
    assert.strictEqual(D.strategies.length, 5);
    assert.deepStrictEqual(D.strategies.map((s) => s.aggregate), stored.strategies.map((s) => s.aggregate));
});
await test('every curve ends exactly at 1 + the stored test return', () => {
    for (const st of stored.strategies) for (const row of st.perStock.test) {
        const c = D.curves.symbols[row.symbol];
        assert.ok(Math.abs(c.series[st.id].eq.at(-1) - (1 + row.strategy.totalReturn)) < 1e-4, `${st.id} ${row.symbol}`);
        assert.ok(Math.abs(c.series.bh.eq.at(-1) - (1 + row.buyAndHold.totalReturn)) < 1e-4);
        assert.ok(Math.min(...c.series[st.id].dd) >= row.strategy.maxDrawdown - 1e-4 && Math.min(...c.series[st.id].dd) <= row.strategy.maxDrawdown + 1e-4, 'drawdown trough preserved');
    }
});
await test('curves are downsampled but keep the same dates for all series', () => {
    const c = D.curves.symbols.S1; assert.ok(c.dates.length <= 260);
    for (const s of Object.values(c.series)) { assert.strictEqual(s.eq.length, c.dates.length); assert.strictEqual(s.dd.length, c.dates.length); }
    assert.ok(D.curves.symbols.ALL && D.curves.symbols.ALL.series.bh);
});
await test('trade lists match the stored trade counts', () => {
    for (const st of stored.strategies) for (const p of ['train', 'val', 'test']) for (const row of st.perStock[p]) assert.strictEqual(D.trades[st.id][row.symbol][p].length, row.strategy.tradeCount);
});
await test('portfolio view is present for buy-and-hold and all strategies', () => {
    for (const id of ['bh', ...stored.strategies.map((s) => s.id)]) { const p = D.portfolio.test[id]; assert.ok(Number.isFinite(p.totalReturn) && Number.isFinite(p.sharpe) && p.maxDrawdown <= 0); }
});
await test('exporter refuses to write when results do not match the stored file', () => {
    const bad = JSON.parse(JSON.stringify(stored)); bad.strategies[1].perStock.test[0].strategy.totalReturn += 0.05;
    assert.throws(() => buildDashboardData({ universe, stored: bad, computeSignal: sig }), /do not match/);
});
await test('exporter does not mutate the stored results', () => {
    const copy = JSON.stringify(stored); buildDashboardData({ universe, stored, computeSignal: sig }); assert.strictEqual(JSON.stringify(stored), copy);
});

// ---- API router ----
const get = (port, p = '/api/backtest-v2') => new Promise((res, rej) => http.get({ port, path: p }, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, body: b })); }).on('error', rej));
const serve = (dir) => new Promise((res) => { const app = express(); app.use('/api/backtest-v2', createBacktestV2Router({ dir })); const s = app.listen(0, () => res({ s, port: s.address().port })); });

await test('API: 404 with a hint when nothing has been generated', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-')); const { s, port } = await serve(dir);
    const r = await get(port); s.close(); assert.strictEqual(r.status, 404); assert.ok(JSON.parse(r.body).hint.includes('run.js'));
});
await test('API: serves metrics-only file, then prefers the dashboard file, reflects changes, and rejects corrupt files', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-')); const { s, port } = await serve(dir);
    fs.writeFileSync(path.join(dir, 'backtest-v2.json'), JSON.stringify(stored));
    let r = await get(port); assert.strictEqual(r.status, 200); assert.strictEqual(r.headers['x-backtest-source'], 'metrics-only'); assert.ok(!JSON.parse(r.body).curves);
    fs.writeFileSync(path.join(dir, 'backtest-v2-dashboard.json'), JSON.stringify(D));
    r = await get(port); assert.strictEqual(r.headers['x-backtest-source'], 'dashboard'); assert.ok(JSON.parse(r.body).curves);
    fs.writeFileSync(path.join(dir, 'backtest-v2-dashboard.json'), '{ broken'); await new Promise((x) => setTimeout(x, 20));
    r = await get(port); s.close(); assert.strictEqual(r.status, 500);
});
await test('API only reads: the result files are unchanged after requests', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-')); const f = path.join(dir, 'backtest-v2.json'); fs.writeFileSync(f, JSON.stringify(stored));
    const before = fs.readFileSync(f, 'utf8'); const { s, port } = await serve(dir); await get(port); s.close(); assert.strictEqual(fs.readFileSync(f, 'utf8'), before);
});

// keep a copy for the front-end render test (kept outside the project, in the temp folder)
fs.writeFileSync(path.join(os.tmpdir(), 'bt2-dashboard-fixture.json'), JSON.stringify(D));
fs.writeFileSync(path.join(os.tmpdir(), 'bt2-slim-fixture.json'), JSON.stringify(stored));
console.log(`\n${passed} tests passed`);
