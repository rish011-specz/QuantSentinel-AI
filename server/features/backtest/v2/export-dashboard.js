// server/features/backtest/v2/export-dashboard.js
// READ-ONLY exporter for the dashboard. It does NOT change the engine, the strategies or backtest-v2.json.
//  - reads   backtest-v2.json (stored parameters, split dates) and backtest-cache/*.json (candles)
//  - re-runs the same strategies with the same stored parameters
//  - VERIFIES the recomputed numbers equal the stored ones (refuses to write if they do not)
//  - writes  backtest-v2-dashboard.json  (same shape as backtest-v2.json, plus equity curves, drawdowns, portfolio view and trades)
//
// Run from the project folder:  node server/features/backtest/v2/export-dashboard.js

import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { runSegment, buyAndHold } from './engine.js';
import { STRATEGIES } from './strategies.js';
import { buildMarketProxy, regimeSeries, regimeFor, makeSegments } from './validate.js';
import { averageCurve } from './report.js';

const PARTS = ['train', 'val', 'test'];
const r2 = (x) => Math.round(x * 100) / 100;
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

const drawdownOf = (eq) => { let peak = -Infinity; return eq.map((v) => { peak = Math.max(peak, v); return v / peak - 1; }); };

// Keep at most `k` points. Equity keeps the last value of each bucket; drawdown keeps the WORST value (so troughs are not hidden).
function bucketize(dates, eq, dd, k) {
    if (dates.length <= k) return { dates, eq: eq.map(r5), dd: dd.map(r5) };
    const step = Math.ceil(dates.length / k), o = { dates: [], eq: [], dd: [] };
    for (let s = 0; s < dates.length; s += step) {
        const e = Math.min(dates.length, s + step);
        o.dates.push(dates[e - 1]); o.eq.push(r5(eq[e - 1])); o.dd.push(r5(Math.min(...dd.slice(s, e))));
    }
    return o;
}

function portfolioStats(eq) {
    const rets = []; for (let i = 1; i < eq.length; i++) rets.push(eq[i] / eq[i - 1] - 1);
    const mu = mean(rets), sd = Math.sqrt(mean(rets.map((r) => (r - mu) ** 2)));
    const dd = drawdownOf(eq);
    return { totalReturn: eq[eq.length - 1] - 1, sharpe: sd > 0 ? (mu / sd) * Math.sqrt(252) : 0, maxDrawdown: Math.min(...dd) };
}

export function buildDashboardData({ universe, stored, computeSignal, maxPoints = 260, allowMismatch = false }) {
    const cfg = stored.meta.cfg, cuts = stored.meta.cuts;
    const regimeByDate = regimeSeries(buildMarketProxy(universe));
    const stocks = stored.meta.stocksUsed.filter((s) => universe[s]).map((symbol) => {
        const candles = universe[symbol];
        const ctx = { candles, closes: candles.map((c) => c.close), highs: candles.map((c) => c.high), lows: candles.map((c) => c.low), vols: candles.map((c) => c.volume), regime: regimeFor(regimeByDate, candles), computeSignal };
        return { symbol, ctx, segs: makeSegments(candles, cuts) };
    });
    if (stocks.length !== stored.meta.stocksUsed.length) throw new Error('Candle cache is missing for some stocks. Run run.js first.');

    const runs = { bh: { train: {}, val: {}, test: {} } };
    for (const s of stocks) for (const p of PARTS) runs.bh[p][s.symbol] = runSegment(s.ctx.candles, buyAndHold(), ...s.segs[p], cfg);
    for (const st of stored.strategies) {
        const def = STRATEGIES.find((d) => d.id === st.id);
        runs[st.id] = { train: {}, val: {}, test: {} };
        for (const s of stocks) for (const p of PARTS) runs[st.id][p][s.symbol] = runSegment(s.ctx.candles, def.build(s.ctx, st.params), ...s.segs[p], cfg);
    }

    // ---- verification against the stored numbers ----
    const problems = [];
    for (const st of stored.strategies) for (const p of PARTS) for (const row of st.perStock[p]) {
        const m = runs[st.id][p][row.symbol], b = runs.bh[p][row.symbol];
        const checks = [['strategy return', m.totalReturn, row.strategy.totalReturn], ['strategy sharpe', m.sharpe, row.strategy.sharpe], ['strategy maxDD', m.maxDrawdown, row.strategy.maxDrawdown], ['strategy trades', m.trades.length, row.strategy.tradeCount], ['buy&hold return', b.totalReturn, row.buyAndHold.totalReturn]];
        for (const [what, a, e] of checks) if (Math.abs(a - e) > 1e-9) problems.push(`${st.id}/${p}/${row.symbol}: ${what} recomputed ${a} vs stored ${e}`);
    }
    if (problems.length && !allowMismatch) throw new Error(`Recomputed results do not match backtest-v2.json (${problems.length} differences, first: ${problems[0]}). The candle cache or the code changed since the run, so no dashboard file was written.`);

    // ---- curves (test period), portfolio view ----
    const ids = ['bh', ...stored.strategies.map((s) => s.id)];
    const curves = { period: { from: null, to: null }, symbols: {} }, normLists = Object.fromEntries(ids.map((i) => [i, []]));
    for (const s of stocks) {
        const dates = runs.bh.test[s.symbol].equity.map((p) => p.date), series = {};
        for (const id of ids) {
            const e = runs[id].test[s.symbol].equity;
            if (e.length !== dates.length) throw new Error(`Date mismatch between ${id} and buy-and-hold for ${s.symbol}`);
            const base = e[0].equity, eq = e.map((p) => p.equity / base);
            const bk = bucketize(dates, eq, drawdownOf(eq), maxPoints); series[id] = { eq: bk.eq, dd: bk.dd };
            curves.symbols[s.symbol] = { ...(curves.symbols[s.symbol] || {}), dates: bk.dates, series };
            normLists[id].push(e);
        }
    }
    const portfolio = { test: {} }, allSeries = {}; let allDates = null;
    for (const id of ids) {
        const avg = averageCurve(normLists[id]), dd = drawdownOf(avg.eq);
        const bk = bucketize(avg.dates, avg.eq, dd, maxPoints); allSeries[id] = { eq: bk.eq, dd: bk.dd }; allDates = bk.dates;
        portfolio.test[id] = portfolioStats(avg.eq);
    }
    curves.symbols.ALL = { dates: allDates, series: allSeries };
    curves.period = { from: curves.symbols.ALL.dates[0], to: curves.symbols.ALL.dates[curves.symbols.ALL.dates.length - 1] };

    // ---- trades ----
    const trades = {};
    for (const st of stored.strategies) {
        trades[st.id] = {};
        for (const s of stocks) trades[st.id][s.symbol] = Object.fromEntries(PARTS.map((p) => [p, runs[st.id][p][s.symbol].trades.map((t) => ({
            entryDate: t.entryDate, exitDate: t.exitDate, entryPrice: r2(t.entryPrice), exitPrice: r2(t.exitPrice), qty: t.qty, pnl: r2(t.pnl), returnPct: r5(t.returnPct), days: t.days, reason: t.reason,
        }))]));
    }

    return {
        ...JSON.parse(JSON.stringify(stored)),
        schemaVersion: 2, kind: 'backtest-v2-dashboard',
        source: { derivedFrom: 'backtest-v2.json + backtest-cache', verifiedAgainstStored: problems.length === 0, differences: problems.length, note: 'Curves, portfolio view and trades are recomputed with the stored parameters; every number was checked against backtest-v2.json.' },
        curves, portfolio, trades,
    };
}

// ---------------- CLI ----------------
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const { computeSignal } = await import('../../signals/rules.js');
    const stored = JSON.parse(fs.readFileSync('backtest-v2.json', 'utf8'));
    const names = [...stored.meta.stocksUsed, ...(stored.meta.stocksSkipped || [])], universe = {};
    for (const s of names) { const f = `backtest-cache/${s}.json`; if (fs.existsSync(f)) universe[s] = JSON.parse(fs.readFileSync(f, 'utf8')).candles; }
    const missing = names.filter((s) => !universe[s]);
    if (missing.length) { console.log('Missing cache for: ' + missing.join(', ') + '. Run run.js first.'); process.exit(1); }
    console.log('Recomputing curves and trades and verifying against backtest-v2.json ...');
    const data = buildDashboardData({ universe, stored, computeSignal });
    fs.writeFileSync('backtest-v2-dashboard.json', JSON.stringify(data));
    console.log(`OK: every recomputed number matches backtest-v2.json. Wrote backtest-v2-dashboard.json (${(fs.statSync('backtest-v2-dashboard.json').size / 1024).toFixed(0)} KB). backtest-v2.json was not modified.`);
}
