// server/features/backtest/v2/diagnostics/test-diagnose.js
// Run: node server/features/backtest/v2/diagnostics/test-diagnose.js   (synthetic data, no internet)

import assert from 'node:assert';
import { runExperiment, toDashboardJson, DEFAULT_CFG } from '../pipeline.js';
import { diagnose, toMarkdown } from './diagnose.js';

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }
function fake(n, seed, drift) {
    const r = rng(seed); const out = []; let p = 100;
    for (let i = 0; i < n; i++) {
        const o = p * (1 + (r() - 0.5) * 0.006); p *= 1 + drift + Math.sin(i / 150) * 0.001 + (r() - 0.5) * 0.03;
        out.push({ date: new Date(Date.UTC(2018, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: o, high: Math.max(o, p) * 1.004, low: Math.min(o, p) * 0.996, close: p, volume: 1000 + Math.floor(r() * 900) });
    }
    return out;
}
let passed = 0; const test = (n, f) => { f(); passed++; console.log('PASS', n); };

const universe = {}; for (let k = 1; k <= 5; k++) universe['S' + k] = fake(2300, 40 + k, 0.0002 + k * 0.0001);
// inject an unadjusted 10:1 split into S3 two years before the end
universe.S3 = universe.S3.map((c, i) => (i >= 2000 ? { ...c, open: c.open / 10, high: c.high / 10, low: c.low / 10, close: c.close / 10 } : c));
const sig = (c) => ({ bias: c.length % 60 < 30 ? 'bullish' : 'bearish' });
const out = runExperiment({ universe, computeSignal: sig, cfg: DEFAULT_CFG });
const stored = JSON.parse(JSON.stringify(toDashboardJson(out)));
const before = JSON.stringify(stored);
const D = diagnose({ universe, stored, computeSignal: sig, mcRuns: 8 });
const md = toMarkdown(D);

test('re-running with stored parameters reproduces the stored numbers exactly', () => { assert.ok(D.reproduction.every((r) => r.matches), JSON.stringify(D.reproduction)); });
test('strategy and buy-and-hold use identical dates and costs', () => { assert.strictEqual(D.benchmark.dateMismatches, 0); assert.ok(D.benchmark.noStrategyEntersBeforeBuyAndHold); });
test('mean of stock returns equals the static equal-weight portfolio return', () => {
    for (const v of Object.values(D.averageMeaning)) assert.ok(Math.abs(v.meanOfStockReturns - v.staticEqualWeightPortfolioReturn) < 0.02, `${v.meanOfStockReturns} vs ${v.staticEqualWeightPortfolioReturn}`);
});
test('exit reasons add up to the trade count', () => {
    for (const d of D.defs) for (const p of ['train', 'val', 'test']) { const x = D.strategies[d.id].parts[p]; assert.strictEqual(x.reasons.reduce((s, r) => s + r.n, 0), x.trades); }
});
test('removing costs never makes a strategy worse on average', () => { for (const c of D.costs) assert.ok(c.grossAvgReturn_noFeesNoSlippage >= c.netAvgReturn - 1e-9); });
test('the injected unadjusted split is detected in data quality and flagged for the market index', () => {
    assert.ok(D.dataQuality.find((q) => q.symbol === 'S3').suspectedSplits.length >= 1);
    assert.ok(D.proxyVulnerability.some((x) => x.symbol === 'S3'));
});
test('random-entry control exists for non-hybrid strategies', () => { assert.ok(D.strategies.trend.randomControl.test.randomEntryMean !== undefined); assert.strictEqual(D.strategies.hybrid.randomControl.test, null); });
test('diagnostics never mutate the stored results', () => { assert.strictEqual(JSON.stringify(stored), before); });
test('markdown report has every section', () => { for (const h of ['## 1.', '## 2.', '## 3.', '## 4.', '## 5.', '## 6.', '## 7.']) assert.ok(md.includes(h), h); });

console.log(`\n${passed} tests passed`);
