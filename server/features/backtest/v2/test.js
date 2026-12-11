// server/features/backtest/v2/test.js
// Run: node server/features/backtest/v2/test.js   (no internet needed)

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sma, ema, rsi, atr, adx, rollMaxPrev, rollMinPrev, roc } from './ind.js';
import { runSegment, buyAndHold, computeMetrics, maxDrawdownOf } from './engine.js';
import { STRATEGIES } from './strategies.js';
import { buildMarketProxy, regimeSeries, makeCuts, makeSegments, selectParams, expandGrid, regimeFor } from './validate.js';
import { signTestP, aggregate, buildMarkdown, buildHtml } from './report.js';
import { runExperiment, toDashboardJson, toSeriesJson, DEFAULT_CFG } from './pipeline.js';
import { buildSeriesFromStored } from './generateSeries.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('PASS', name); };

// ---- synthetic data ----
function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }
function fakeCandles(n, seed = 1, drift = 0.0004, startDate = '2018-01-01') {
    const r = rng(seed); const out = []; let p = 100;
    for (let i = 0; i < n; i++) {
        const phase = Math.sin(i / 180) * 0.0012;
        const o = p * (1 + (r() - 0.5) * 0.006);
        p = p * (1 + drift + phase + (r() - 0.5) * 0.03);
        out.push({
            date: new Date(Date.UTC(2018, 0, 1) + i * 86400000).toISOString().slice(0, 10),
            open: o, high: Math.max(o, p) * (1 + r() * 0.006), low: Math.min(o, p) * (1 - r() * 0.006), close: p, volume: 1000 + Math.floor(r() * 1000),
        });
    }
    return out;
}
const arrs = (c) => ({ closes: c.map((x) => x.close), highs: c.map((x) => x.high), lows: c.map((x) => x.low), vols: c.map((x) => x.volume) });
const mkCtx = (c, regime = null, computeSignal = null) => ({ candles: c, ...arrs(c), regime, computeSignal });
const scripted = (entries, exits, extra = {}) => ({
    entry: (i) => entries.includes(i), exit: (i) => exits.includes(i),
    atr: null, stopAtr: null, trailAtr: null, maxHold: null, ...extra,
});
const flat = (n, price = 100) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10), open: price, high: price, low: price, close: price, volume: 1 }));
const NOCOST = { capital: 1000, fee: 0, slip: 0, riskPct: null, cooldown: 3 };

// ---- indicators are causal ----
test('indicators never use future data (prefix invariance)', () => {
    const c = fakeCandles(400, 7); const { closes, highs, lows } = arrs(c);
    const full = { sma: sma(closes, 20), ema: ema(closes, 20), rsi: rsi(closes, 14), atr: atr(highs, lows, closes, 14), adx: adx(highs, lows, closes, 14), mx: rollMaxPrev(closes, 30), mn: rollMinPrev(closes, 30), roc: roc(closes, 20) };
    for (const cut of [120, 250, 399]) {
        const cl = closes.slice(0, cut + 1), h = highs.slice(0, cut + 1), l = lows.slice(0, cut + 1);
        const part = { sma: sma(cl, 20), ema: ema(cl, 20), rsi: rsi(cl, 14), atr: atr(h, l, cl, 14), adx: adx(h, l, cl, 14), mx: rollMaxPrev(cl, 30), mn: rollMinPrev(cl, 30), roc: roc(cl, 20) };
        for (const k of Object.keys(full)) assert.strictEqual(part[k][cut], full[k][cut], `${k} at ${cut}`);
    }
});

test('indicator sanity values', () => {
    assert.deepStrictEqual(sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
    const up = Array.from({ length: 30 }, (_, i) => i + 1);
    assert.strictEqual(rsi(up, 14)[29], 100);
    const c = flat(60); const a = adx(c.map((x) => x.high), c.map((x) => x.low), c.map((x) => x.close), 14);
    assert.strictEqual(a[59], 0);
});

// ---- engine execution ----
test('signal at close fills at NEXT open (no costs), hand-checked', () => {
    const c = flat(8); c[2].open = 100; c[2].close = 100; c[3].open = 110; c[3].close = 110; c[3].high = 110; c[3].low = 110;
    c[5].open = 130; c[5].close = 130; c[5].high = 130; c[5].low = 130; c[4].open = 120; c[4].close = 120; c[4].high = 120; c[4].low = 120;
    const r = runSegment(c, scripted([2], [4]), 0, 7, NOCOST);
    assert.strictEqual(r.trades.length, 1);
    assert.strictEqual(r.trades[0].entryPrice, 110);   // decided at close of day 2, filled at open of day 3
    assert.strictEqual(r.trades[0].exitPrice, 130);    // decided at close of day 4, filled at open of day 5
    assert.ok(Math.abs(r.totalReturn - (130 / 110 - 1)) < 0.01);
});

test('stop: gap below stop fills at the open, intraday touch fills at the stop', () => {
    const base = () => { const c = flat(10); return c; };
    const atrArr = new Array(10).fill(2);
    // intraday touch: entry at open of day 1 = 100, stop = 100 - 2*2 = 96, day 2 low = 95
    let c = base(); c[2].low = 95;
    let r = runSegment(c, scripted([0], [], { atr: atrArr, stopAtr: 2 }), 0, 9, NOCOST);
    assert.strictEqual(r.trades[0].reason, 'stop'); assert.strictEqual(r.trades[0].exitPrice, 96);
    // gap: day 2 opens at 90 (below the 96 stop)
    c = base(); c[2].open = 90; c[2].low = 90; c[2].close = 90; c[2].high = 90; for (let i = 3; i < 10; i++) { c[i].open = c[i].close = c[i].high = c[i].low = 90; }
    r = runSegment(c, scripted([0], [], { atr: atrArr, stopAtr: 2 }), 0, 9, NOCOST);
    assert.strictEqual(r.trades[0].reason, 'stop-gap'); assert.strictEqual(r.trades[0].exitPrice, 90);
});

test('trailing stop ratchets up and never down', () => {
    const c = flat(12); const atrArr = new Array(12).fill(1);
    for (let i = 2; i <= 5; i++) { c[i].open = c[i].close = c[i].high = c[i].low = 100 + i * 5; }
    // after the rise, price falls back and touches the trailing stop
    c[6].open = 124; c[6].close = 124; c[6].high = 124; c[6].low = 100;
    const r = runSegment(c, scripted([0], [], { atr: atrArr, stopAtr: 3, trailAtr: 3 }), 0, 11, NOCOST);
    assert.strictEqual(r.trades[0].reason, 'stop');
    assert.ok(r.trades[0].exitPrice > 100 + 5 * 5 - 5, 'stop should have trailed up to about high-3');
});

test('buy-and-hold uses the same engine; costs reduce its result; zero-cost matches the price move', () => {
    const c = fakeCandles(300, 3);
    const a = runSegment(c, buyAndHold(), 50, 299, { ...NOCOST, capital: 100000 });
    const approx = c[299].close / c[51].open - 1;
    assert.ok(Math.abs(a.totalReturn - approx) < 0.01, `${a.totalReturn} vs ${approx}`);
    const b = runSegment(c, buyAndHold(), 50, 299, DEFAULT_CFG);
    assert.ok(b.totalReturn < a.totalReturn);
});

test('stop-out cooldown prevents instant re-entry', () => {
    const c = flat(15); const atrArr = new Array(15).fill(2); c[2].low = 90;
    const always = { entry: () => true, exit: () => false, atr: atrArr, stopAtr: 2, trailAtr: null, maxHold: null };
    const r = runSegment(c, always, 0, 14, { ...NOCOST, cooldown: 3 });
    assert.ok(r.trades.length >= 1);
    const second = r.trades[1];
    if (second) assert.ok(new Date(second.entryDate) - new Date(r.trades[0].exitDate) >= 3 * 86400000);
});

test('risk sizing limits position size', () => {
    const c = flat(10); const atrArr = new Array(10).fill(2);
    const r = runSegment(c, scripted([0], [], { atr: atrArr, stopAtr: 2 }), 0, 9, { ...NOCOST, capital: 100000, riskPct: 0.01 });
    assert.strictEqual(r.trades[0].qty, Math.floor((0.01 * 100000) / 4)); // 1% of 100k / stop distance 4
});

// ---- no look-ahead end-to-end ----
test('changing FUTURE candles never changes past equity (all non-baseline strategies)', () => {
    const c = fakeCandles(700, 11); const cut = 500;
    const altered = c.map((x, i) => (i <= cut ? x : { ...x, open: x.open * 3, high: x.high * 3.2, low: x.low * 2.8, close: x.close * 3, volume: x.volume * 5 }));
    const regime = c.map(() => 'bull');
    for (const def of STRATEGIES.filter((d) => d.id !== 'baseline')) {
        const grid = expandGrid(def.grid)[0];
        const r1 = runSegment(c, def.build(mkCtx(c, regime), grid), 250, 699, DEFAULT_CFG);
        const r2 = runSegment(altered, def.build(mkCtx(altered, regime), grid), 250, 699, DEFAULT_CFG);
        for (let i = 0; i <= cut - 250; i++) assert.strictEqual(r1.equity[i].equity, r2.equity[i].equity, `${def.id} day ${i}`);
    }
});

test('baseline adapter only passes past candles to computeSignal', () => {
    const c = fakeCandles(400, 5); let maxLen = 0;
    const spy = (candles) => { maxLen = Math.max(maxLen, candles.length); assert.strictEqual(candles[candles.length - 1].date, c[candles.length - 1].date); return { bias: 'neutral' }; };
    const strat = STRATEGIES[0].build(mkCtx(c, null, spy));
    for (let i = 250; i < 300; i++) { strat.entry(i); strat.exit(i); }
    assert.ok(maxLen <= 300);
});

// ---- splits, regime, selection ----
test('segments are chronological and do not overlap', () => {
    const c = fakeCandles(2200, 2); const cuts = makeCuts(c[c.length - 1].date, 2, 2);
    const s = makeSegments(c, cuts);
    assert.ok(s.train && s.val && s.test);
    assert.ok(s.train[1] < s.val[0] && s.val[1] < s.test[0] && s.test[1] === c.length - 1);
    assert.ok(s.train[0] >= 210);
});

test('market regime at a date does not change when later data changes', () => {
    const u = { A: fakeCandles(600, 1), B: fakeCandles(600, 2) };
    const r1 = regimeSeries(buildMarketProxy(u));
    const u2 = { A: u.A.map((x, i) => (i > 400 ? { ...x, close: x.close * 2 } : x)), B: u.B };
    const r2 = regimeSeries(buildMarketProxy(u2));
    for (let i = 0; i <= 400; i++) assert.strictEqual(r1[u.A[i].date], r2[u.A[i].date]);
});

test('parameter selection is blind to the test period', () => {
    const mk = (seed, mult) => { const c = fakeCandles(2200, seed); const cuts = makeCuts(c[c.length - 1].date, 2, 2); const t = c.findIndex((x) => x.date >= cuts.testStart); return { c: c.map((x, i) => (i >= t ? { ...x, open: x.open * mult, high: x.high * mult, low: x.low * mult, close: x.close * mult } : x)), cuts }; };
    const pick = (mult) => {
        const stocks = [1, 2, 3].map((seed) => { const { c, cuts } = mk(seed, mult); const segs = makeSegments(c, cuts); return { symbol: 'S' + seed, ctx: mkCtx(c, c.map(() => 'bull')), segs: { train: segs.train, val: segs.val } }; });
        return selectParams(STRATEGIES[1], stocks, DEFAULT_CFG).params;
    };
    assert.deepStrictEqual(pick(1), pick(0.2)); // wildly different test prices, same chosen parameters
});

// ---- statistics ----
test('sign test and metrics', () => {
    assert.ok(Math.abs(signTestP(8, 10) - 0.109375) < 1e-9);
    assert.strictEqual(signTestP(5, 10), 1);
    assert.strictEqual(maxDrawdownOf([100, 120, 90, 130]), 90 / 120 - 1);
    const eq = [100, 101, 102, 101, 103].map((e, i) => ({ date: `2020-01-0${i + 1}`, equity: e }));
    const m = computeMetrics(eq, [], 0, 100);
    assert.ok(Math.abs(m.totalReturn - 0.03) < 1e-12 && m.sharpe > 0 && m.sortino > 0);
});

// ---- full pipeline smoke test ----
test('full experiment runs and produces reports', () => {
    const universe = {};
    for (let k = 1; k <= 5; k++) universe['S' + k] = fakeCandles(2300, 20 + k, 0.0003 + k * 0.0001);
    const fakeSignal = (candles) => ({ bias: candles.length % 60 < 30 ? 'bullish' : 'bearish' });
    const out = runExperiment({ universe, computeSignal: fakeSignal, cfg: DEFAULT_CFG, original10: ['S1', 'S2'] });
    assert.strictEqual(out.strategies.length, 5);
    assert.strictEqual(out.meta.stocksUsed.length, 5);
    for (const s of out.strategies) { assert.ok(s.aggregate.test.stocks === 5); assert.ok(Number.isFinite(s.aggregate.test.avgSharpe)); }
    const md = buildMarkdown(out); assert.ok(md.includes('Out-of-sample TEST') && md.includes('Limitations'));
    const html = buildHtml(out); assert.ok(html.includes('<svg') && html.includes('Buy & hold'));
    const json = toDashboardJson(out); assert.ok(!JSON.stringify(json).includes('"equity"'));
    const seriesPayload = toSeriesJson(out);
    const s1 = seriesPayload.series.trend.test.S1;
    assert.ok(s1 && s1.dates.length > 10 && s1.dates.length === s1.strategyEquity.length && s1.dates.length === s1.buyAndHoldEquity.length);
    assert.ok(Array.isArray(s1.trades));
    if (s1.trades.length > 0) {
        assert.ok('entryDate' in s1.trades[0] && 'return' in s1.trades[0] && 'holdDays' in s1.trades[0] && 'exitReason' in s1.trades[0]);
    }
    const replayed = buildSeriesFromStored({ stored: json, universe, computeSig: fakeSignal });
    assert.deepStrictEqual(replayed.series.trend.test.S1.strategyEquity, s1.strategyEquity);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt2-'));
    fs.writeFileSync(path.join(dir, 'report.html'), html);
    fs.writeFileSync(path.join(dir, 'report.md'), md);
    console.log('   smoke-test report written to', dir);
});

console.log(`\n${passed} tests passed`);
