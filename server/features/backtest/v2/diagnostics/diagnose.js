// server/features/backtest/v2/diagnostics/diagnose.js
// READ-ONLY forensic analysis of a finished backtest-v2 run.
//  - reads  backtest-v2.json (for the chosen parameters and split dates) and backtest-cache/*.json
//  - writes ONLY into backtest-v2-diagnostics/  (never touches backtest-v2.json / .md / .html)
//  - changes no strategy, no parameter, no split. It re-runs the SAME strategies with the SAME parameters.
//
// Run from the project folder:  node server/features/backtest/v2/diagnostics/diagnose.js

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runSegment, buyAndHold } from '../engine.js';
import { STRATEGIES } from '../strategies.js';
import { adx, rsi, sma, atr } from '../ind.js';
import { buildMarketProxy, regimeSeries, regimeFor, makeSegments } from '../validate.js';
import { averageCurve } from '../report.js';

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const sum = (a) => a.reduce((s, x) => s + x, 0);
const median = (a) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); const h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };
const quant = (a, q) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const fx = (x, d = 2) => Number(x).toFixed(d);
const PARTS = ['train', 'val', 'test'];

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }
function groupBy(arr, f) { const m = new Map(); for (const x of arr) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }
const tradeStats = (t) => ({ n: t.length, winRate: t.length ? t.filter((x) => x.pnl > 0).length / t.length : 0, avgReturn: mean(t.map((x) => x.returnPct)), totalPnl: sum(t.map((x) => x.pnl)) });

function portfolioMetrics(equityLists) {
    const avg = averageCurve(equityLists);
    const rets = []; for (let i = 1; i < avg.eq.length; i++) rets.push(avg.eq[i] / avg.eq[i - 1] - 1);
    const mu = mean(rets), sd = Math.sqrt(mean(rets.map((r) => (r - mu) ** 2)));
    let peak = -Infinity, worst = 0; for (const v of avg.eq) { peak = Math.max(peak, v); worst = Math.min(worst, v / peak - 1); }
    return { totalReturn: avg.eq[avg.eq.length - 1] - 1, sharpe: sd > 0 ? (mu / sd) * Math.sqrt(252) : 0, maxDrawdown: worst };
}

export function diagnose({ universe, stored, computeSignal, mcRuns = 100, cashYield = 0.06, log = () => {} }) {
    const cfg = stored.meta.cfg, cuts = stored.meta.cuts;
    const proxy = buildMarketProxy(universe);
    const regimeByDate = regimeSeries(proxy);

    const stocks = stored.meta.stocksUsed.filter((s) => universe[s]).map((symbol) => {
        const candles = universe[symbol];
        const closes = candles.map((c) => c.close), highs = candles.map((c) => c.high), lows = candles.map((c) => c.low);
        const ctx = {
            candles, closes, highs, lows, vols: candles.map((c) => c.volume), regime: regimeFor(regimeByDate, candles), computeSignal,
            f: { adx: adx(highs, lows, closes, 14), rsi: rsi(closes, 14), sma50: sma(closes, 50), atr: atr(highs, lows, closes, 14) },
        };
        return { symbol, ctx, segs: makeSegments(candles, cuts), idx: new Map(candles.map((c, i) => [c.date, i])) };
    });
    const D = { meta: { generatedOn: new Date().toISOString().slice(0, 10), mcRuns, cashYield, stocks: stocks.length } };

    // ---------- run every strategy (same params as the stored run) ----------
    const R = {}; const BH = { train: {}, val: {}, test: {} };
    for (const s of stocks) for (const p of PARTS) { const [a, b] = s.segs[p]; BH[p][s.symbol] = runSegment(s.ctx.candles, buyAndHold(), a, b, cfg); }
    const defs = stored.strategies.map((st) => ({ st, def: STRATEGIES.find((d) => d.id === st.id) }));
    for (const { st, def } of defs) {
        log(`running ${st.name}...`);
        R[st.id] = { train: {}, val: {}, test: {}, gross: {} };
        for (const s of stocks) for (const p of PARTS) {
            const [a, b] = s.segs[p];
            R[st.id][p][s.symbol] = runSegment(s.ctx.candles, def.build(s.ctx, st.params), a, b, cfg);
            if (p === 'test') R[st.id].gross[s.symbol] = runSegment(s.ctx.candles, def.build(s.ctx, st.params), a, b, { ...cfg, fee: 0, slip: 0 });
        }
    }

    // ---------- 1. reproduction + benchmark validation ----------
    D.reproduction = defs.map(({ st }) => {
        const now = mean(stocks.map((s) => R[st.id].test[s.symbol].totalReturn));
        return { strategy: st.name, storedAvgReturn: st.aggregate.test.avgReturn, recomputed: now, matches: Math.abs(now - st.aggregate.test.avgReturn) < 1e-6 };
    });
    let mismatches = 0, checks = 0;
    for (const { st } of defs) for (const s of stocks) for (const p of PARTS) {
        const m = R[st.id][p][s.symbol], b = BH[p][s.symbol]; checks++;
        if (m.from !== b.from || m.to !== b.to || m.days !== b.days) mismatches++;
    }
    const earliestEntryOk = defs.every(({ st }) => stocks.every((s) => R[st.id].test[s.symbol].trades.every((t) => t.entryDate >= s.ctx.candles[s.segs.test[0] + 1].date)));
    D.benchmark = {
        checks, dateMismatches: mismatches, sameCapital: cfg.capital, fee: cfg.fee, slip: cfg.slip,
        buyAndHoldEntryDateExample: stocks[0].ctx.candles[stocks[0].segs.test[0] + 1].date, noStrategyEntersBeforeBuyAndHold: earliestEntryOk,
    };
    D.averageMeaning = {};
    for (const key of ['buyAndHold', ...defs.map((d) => d.st.id)]) {
        const res = stocks.map((s) => (key === 'buyAndHold' ? BH.test[s.symbol] : R[key].test[s.symbol]));
        const pm = portfolioMetrics(res.map((r) => r.equity));
        D.averageMeaning[key] = {
            meanOfStockReturns: mean(res.map((r) => r.totalReturn)), medianStockReturn: median(res.map((r) => r.totalReturn)),
            staticEqualWeightPortfolioReturn: pm.totalReturn, portfolioSharpe: pm.sharpe, portfolioMaxDrawdown: pm.maxDrawdown,
            meanOfPerStockSharpe: mean(res.map((r) => r.sharpe)), meanOfPerStockMaxDD: mean(res.map((r) => r.maxDrawdown)),
        };
    }

    // ---------- 2. per-stock performance (test) ----------
    D.perStock = stocks.map((s) => ({ symbol: s.symbol, buyAndHold: BH.test[s.symbol].totalReturn, ...Object.fromEntries(defs.map(({ st }) => [st.id, R[st.id].test[s.symbol].totalReturn])) }))
        .sort((a, b) => b.buyAndHold - a.buyAndHold);
    const bhSorted = D.perStock.map((r) => r.buyAndHold);
    D.buyAndHoldBreadth = { mean: mean(bhSorted), median: median(bhSorted), meanWithoutTop3: mean(bhSorted.slice(3)), positiveStocks: bhSorted.filter((x) => x > 0).length, of: bhSorted.length };

    // ---------- 3. data quality ----------
    D.dataQuality = stocks.map((s) => {
        const c = s.ctx.candles; let maxUp = 0, maxDown = 0, big = 0, gap = 0, zeroVol = 0, badOhlc = 0; const suspects = [];
        for (let i = 1; i < c.length; i++) {
            const r = c[i].close / c[i - 1].close - 1; maxUp = Math.max(maxUp, r); maxDown = Math.min(maxDown, r);
            if (Math.abs(r) > 0.10) big++;
            if (r < -0.35 || r > 0.5) suspects.push({ date: c[i].date, move: r });
            if ((new Date(c[i].date) - new Date(c[i - 1].date)) / 864e5 > 7) gap++;
            if (c[i].volume === 0) zeroVol++;
            if (c[i].high < c[i].low || c[i].open > c[i].high * 1.0001 || c[i].open < c[i].low * 0.9999) badOhlc++;
        }
        return { symbol: s.symbol, candles: c.length, first: c[0].date, last: c[c.length - 1].date, maxUp, maxDown, daysOver10pct: big, gapsOver7d: gap, zeroVolumeDays: zeroVol, badOhlcRows: badOhlc, suspectedSplits: suspects };
    });

    // ---------- 4. exits, holding periods, stop behaviour, MFE/MAE ----------
    D.strategies = {};
    for (const { st } of defs) {
        const out = { name: st.name, params: st.params, parts: {} };
        for (const p of PARTS) {
            const trades = stocks.flatMap((s) => R[st.id][p][s.symbol].trades.map((t) => ({ ...t, symbol: s.symbol, _s: s })));
            const reasons = [...groupBy(trades, (t) => t.reason)].map(([reason, g]) => ({ reason, share: g.length / (trades.length || 1), ...tradeStats(g) }));
            const hold = [['1-5d', (d) => d <= 5], ['6-30d', (d) => d > 5 && d <= 30], ['31-90d', (d) => d > 30 && d <= 90], ['91d+', (d) => d > 90]].map(([name, f]) => ({ bucket: name, ...tradeStats(trades.filter((t) => f(t.days))) }));
            // MFE / MAE and stop whipsaw
            let gaveBack = 0, losers = 0, stopRecovered = 0, stopCount = 0; const mfes = [], maes = [], afterStop = [];
            for (const t of trades) {
                const c = t._s.ctx.candles, ei = t._s.idx.get(t.entryDate), xi = t._s.idx.get(t.exitDate);
                if (ei === undefined || xi === undefined) continue;
                let hi = -Infinity, lo = Infinity; for (let i = ei; i <= xi; i++) { hi = Math.max(hi, c[i].high); lo = Math.min(lo, c[i].low); }
                const mfe = hi / t.entryPrice - 1, mae = lo / t.entryPrice - 1; mfes.push(mfe); maes.push(mae);
                if (t.pnl <= 0) { losers++; if (mfe >= 0.03) gaveBack++; }
                if (t.reason === 'stop' || t.reason === 'stop-gap') { stopCount++; const j = Math.min(c.length - 1, xi + 20); const f = c[j].close / t.exitPrice - 1; afterStop.push(f); if (f > 0) stopRecovered++; }
            }
            const costTotal = sum(trades.map((t) => t.qty * (t.entryPrice + t.exitPrice) * cfg.fee));
            out.parts[p] = {
                trades: trades.length, perStockPerYear: trades.length / stocks.length / (D.meta.testYears || 2),
                reasons, holding: hold, stopShare: trades.length ? stopCount / trades.length : 0,
                avgMFE: mean(mfes), avgMAE: mean(maes), losersThatWereUp3pct: losers ? gaveBack / losers : 0,
                stopExits: { n: stopCount, meanReturn20dAfterStop: mean(afterStop), shareRecovered: stopCount ? stopRecovered / stopCount : 0 },
                avgReturnWinners: mean(trades.filter((t) => t.pnl > 0).map((t) => t.returnPct)), avgReturnLosers: mean(trades.filter((t) => t.pnl <= 0).map((t) => t.returnPct)),
                explicitFeesPaid: costTotal,
            };
        }
        D.strategies[st.id] = out;
    }

    // ---------- 5. cost impact + exposure + hypothetical cash yield (test) ----------
    D.costs = defs.map(({ st }) => {
        const net = mean(stocks.map((s) => R[st.id].test[s.symbol].totalReturn)), gross = mean(stocks.map((s) => R[st.id].gross[s.symbol].totalReturn));
        const exposure = mean(stocks.map((s) => R[st.id].test[s.symbol].exposure));
        const years = stocks[0] ? R[st.id].test[stocks[0].symbol].days / 252 : 0;
        const nTrades = sum(stocks.map((s) => R[st.id].test[s.symbol].trades.length));
        return {
            strategy: st.name, netAvgReturn: net, grossAvgReturn_noFeesNoSlippage: gross, costDrag: gross - net, tradesPerStockPerYear: nTrades / stocks.length / Math.max(years, 1e-9),
            exposure, hypotheticalCashYield: cashYield, netPlusIdleCashYield_HYPOTHETICAL: net + (1 - exposure) * cashYield * years,
        };
    });

    // ---------- 6. entry quality: forward returns after entry signals, and a random-entry control ----------
    for (const { st, def } of defs) {
        const out = D.strategies[st.id]; out.signalForward = {}; out.randomControl = {};
        for (const p of ['train', 'val', 'test']) {
            const H = [5, 20, 60], rows = [];
            for (const h of H) {
                const sig = [], all = [];
                for (const s of stocks) {
                    const [a, b] = s.segs[p], c = s.ctx.candles, strat = def.build(s.ctx, st.params);
                    for (let i = a; i <= b - 1 && i + h < c.length; i++) {
                        const f = c[i + h].close / c[i + 1].open - 1; all.push(f);
                        if (strat.entry(i)) sig.push(f);
                    }
                }
                rows.push({ horizon: h, signalDays: sig.length, signalMean: mean(sig), signalMedian: median(sig), signalHitRate: sig.length ? sig.filter((x) => x > 0).length / sig.length : 0, allDaysMean: mean(all), allDaysHitRate: all.length ? all.filter((x) => x > 0).length / all.length : 0 });
            }
            out.signalForward[p] = rows;
            if (st.id === 'hybrid') { out.randomControl[p] = null; continue; }   // hybrid exit depends on which leg opened the trade
            const r = rng(12345); const perRun = Array.from({ length: mcRuns }, () => []);
            for (const s of stocks) {
                const [a, b] = s.segs[p]; const real = R[st.id][p][s.symbol];
                const flatDays = Math.max(1, real.days * (1 - real.exposure)), prob = Math.min(0.5, Math.max(real.trades.length, 1) / flatDays);
                for (let k = 0; k < mcRuns; k++) {
                    const base = def.build(s.ctx, st.params);
                    perRun[k].push(runSegment(s.ctx.candles, { ...base, entry: () => r() < prob }, a, b, cfg).totalReturn);
                }
            }
            const randAvg = perRun.map((x) => mean(x)), actual = mean(stocks.map((s) => R[st.id][p][s.symbol].totalReturn));
            out.randomControl[p] = { actualAvgReturn: actual, randomEntryMean: mean(randAvg), randomP5: quant(randAvg, 0.05), randomP95: quant(randAvg, 0.95), actualPercentileVsRandom: randAvg.filter((x) => x < actual).length / randAvg.length };
        }
    }

    // ---------- 7. best / worst entry conditions (actual trades) ----------
    const bucketers = {
        regimeAtEntry: (f) => f.regime ?? 'n/a',
        adx: (f) => (f.adx == null ? 'n/a' : f.adx < 20 ? 'ADX<20' : f.adx < 30 ? 'ADX 20-30' : 'ADX>30'),
        rsi14: (f) => (f.rsi == null ? 'n/a' : f.rsi < 40 ? 'RSI<40' : f.rsi < 60 ? 'RSI 40-60' : 'RSI>60'),
        extensionAboveSma50: (f) => (f.ext == null ? 'n/a' : f.ext < 0 ? 'below SMA50' : f.ext < 0.05 ? '0-5% above' : '>5% above'),
        atrPercent: (f) => (f.atrp == null ? 'n/a' : f.atrp < 1.5 ? 'ATR<1.5%' : f.atrp < 2.5 ? 'ATR 1.5-2.5%' : 'ATR>2.5%'),
    };
    for (const { st } of defs) {
        D.strategies[st.id].entryConditions = {};
        for (const [group, parts] of [['trainPlusVal', ['train', 'val']], ['test', ['test']]]) {
            const feats = [];
            for (const p of parts) for (const s of stocks) for (const t of R[st.id][p][s.symbol].trades) {
                const d = s.idx.get(t.entryDate) - 1; if (d < 0) continue; const F = s.ctx.f, c = s.ctx.candles[d].close;
                feats.push({ t, f: { regime: s.ctx.regime[d], adx: F.adx[d], rsi: F.rsi[d], ext: F.sma50[d] ? c / F.sma50[d] - 1 : null, atrp: F.atr[d] ? (F.atr[d] / c) * 100 : null } });
            }
            D.strategies[st.id].entryConditions[group] = Object.fromEntries(Object.entries(bucketers).map(([name, fn]) =>
                [name, [...groupBy(feats, (x) => fn(x.f))].map(([bucket, g]) => ({ bucket, ...tradeStats(g.map((x) => x.t)) })).sort((a, b) => a.bucket.localeCompare(b.bucket))]));
        }
    }

    // ---------- 8. market regime classification ----------
    const cut = (d) => (d < cuts.valStart ? 'train' : d < cuts.testStart ? 'val' : 'test');
    D.regime = {};
    for (const p of PARTS) {
        const rows = []; for (let i = 0; i < proxy.dates.length; i++) if (cut(proxy.dates[i]) === p) rows.push(i);
        const labels = ['bull', 'side', 'bear', null];
        D.regime[p] = {
            marketProxyReturn: rows.length ? proxy.close[rows[rows.length - 1]] / proxy.close[rows[0]] - 1 : 0,
            byLabel: labels.map((lab) => {
                const idxs = rows.filter((i) => (regimeByDate[proxy.dates[i]] ?? null) === lab);
                const fwd = idxs.filter((i) => i + 20 < proxy.close.length).map((i) => proxy.close[i + 20] / proxy.close[i] - 1);
                return { label: lab ?? 'warm-up', days: idxs.length, share: rows.length ? idxs.length / rows.length : 0, meanForward20d: mean(fwd), hitRate20d: fwd.length ? fwd.filter((x) => x > 0).length / fwd.length : 0 };
            }),
        };
    }
    D.proxyVulnerability = stocks.map((s) => ({ symbol: s.symbol, suspects: D.dataQuality.find((q) => q.symbol === s.symbol).suspectedSplits })).filter((x) => x.suspects.length);
    D.fromStored = Object.fromEntries(stored.strategies.map((st) => [st.id, { trainSharpe: st.aggregate.train?.avgSharpe, valSharpe: st.aggregate.val?.avgSharpe, testSharpe: st.aggregate.test?.avgSharpe }]));
    D.defs = defs.map(({ st }) => ({ id: st.id, name: st.name }));
    return D;
}

// ---------------- markdown ----------------
export function toMarkdown(D) {
    const L = []; const name = (id) => D.defs.find((d) => d.id === id)?.name ?? (id === 'buyAndHold' ? 'Buy & hold' : id);
    L.push('# Backtest v2 forensic diagnostics (read-only)', '', `Generated ${D.meta.generatedOn}. ${D.meta.stocks} stocks. Nothing was optimised or changed. Decisions must use TRAIN/VALIDATION columns; TEST columns are for diagnosis only.`, '');
    L.push('## 1. Reproduction and benchmark validation', '');
    for (const r of D.reproduction) L.push(`- ${r.strategy}: stored test avg return ${pct(r.storedAvgReturn, 2)}, recomputed ${pct(r.recomputed, 2)} -> ${r.matches ? 'MATCH' : '**MISMATCH (data cache or code changed since the run)**'}`);
    L.push('', `Date/length checks strategy vs buy-and-hold: ${D.benchmark.checks} checks, **${D.benchmark.dateMismatches} mismatches**. Capital ${D.benchmark.sameCapital}, fee ${pct(D.benchmark.fee, 2)}, slippage ${pct(D.benchmark.slip, 2)} for all. Buy-and-hold enters at the first open of the segment (e.g. ${D.benchmark.buyAndHoldEntryDateExample}); no strategy enters earlier: ${D.benchmark.noStrategyEntersBeforeBuyAndHold}.`, '');
    L.push('### What "average return" means', '', 'Reported "Avg return" = arithmetic mean of each stock\'s own return (each stock traded alone with the full capital). That equals the total return of a STATIC equal-weight portfolio that is never rebalanced. Reported Sharpe and Max DD are means of per-stock numbers, NOT portfolio numbers (a portfolio is smoother because stocks do not move together).', '');
    L.push('| Series | Mean of stock returns | Median stock | Static equal-weight portfolio return | Portfolio Sharpe | Portfolio Max DD | Mean per-stock Sharpe | Mean per-stock Max DD |', '|---|---|---|---|---|---|---|---|');
    for (const [k, v] of Object.entries(D.averageMeaning)) L.push(`| ${name(k)} | ${pct(v.meanOfStockReturns)} | ${pct(v.medianStockReturn)} | ${pct(v.staticEqualWeightPortfolioReturn)} | ${fx(v.portfolioSharpe)} | ${pct(v.portfolioMaxDrawdown)} | ${fx(v.meanOfPerStockSharpe)} | ${pct(v.meanOfPerStockMaxDD)} |`);
    L.push('', '## 2. Stock-level performance (TEST period, total return)', '', `Buy-and-hold: mean ${pct(D.buyAndHoldBreadth.mean)}, median ${pct(D.buyAndHoldBreadth.median)}, mean without the top 3 stocks ${pct(D.buyAndHoldBreadth.meanWithoutTop3)}, ${D.buyAndHoldBreadth.positiveStocks} of ${D.buyAndHoldBreadth.of} stocks positive.`, '');
    L.push(`| Stock | Buy & hold | ${D.defs.map((d) => d.name).join(' | ')} |`, `|---|---|${D.defs.map(() => '---').join('|')}|`);
    for (const r of D.perStock) L.push(`| ${r.symbol} | ${pct(r.buyAndHold)} | ${D.defs.map((d) => pct(r[d.id])).join(' | ')} |`);
    L.push('', '## 3. Data quality', '');
    const sus = D.dataQuality.filter((q) => q.suspectedSplits.length || q.badOhlcRows || q.gapsOver7d);
    if (!sus.length) L.push('No suspected splits (moves below -35% or above +50%), OHLC errors or gaps over 7 days were found.');
    for (const q of sus) L.push(`- ${q.symbol}: suspected splits ${JSON.stringify(q.suspectedSplits.map((x) => x.date + ' ' + pct(x.move, 0)))}, bad OHLC rows ${q.badOhlcRows}, gaps>7d ${q.gapsOver7d}`);
    L.push('', `Candles per stock: ${Math.min(...D.dataQuality.map((q) => q.candles))} to ${Math.max(...D.dataQuality.map((q) => q.candles))}. Zero-volume days total: ${sum(D.dataQuality.map((q) => q.zeroVolumeDays))}. Days with |move| over 10% total: ${sum(D.dataQuality.map((q) => q.daysOver10pct))}.`, '');
    L.push('## 4. Costs, exposure and idle cash (TEST)', '', '| Strategy | Net avg return | Gross (no fee/slippage) | Cost drag | Trades/stock/yr | Exposure | Net + idle cash at hypothetical yield (NOT a result, a what-if) |', '|---|---|---|---|---|---|---|');
    for (const c of D.costs) L.push(`| ${c.strategy} | ${pct(c.netAvgReturn)} | ${pct(c.grossAvgReturn_noFeesNoSlippage)} | ${pct(c.costDrag)} | ${fx(c.tradesPerStockPerYear, 1)} | ${pct(c.exposure, 0)} | ${pct(c.netPlusIdleCashYield_HYPOTHETICAL)} (at ${pct(c.hypotheticalCashYield, 0)}/yr) |`);
    L.push('', '## 5. Trade analysis per strategy', '');
    for (const d of D.defs) {
        const S = D.strategies[d.id]; L.push(`### ${S.name}  params ${JSON.stringify(S.params)}`, '');
        L.push('| Part | Trades | Stops share | Avg winner | Avg loser | Avg MFE | Avg MAE | Losers that were up 3%+ | After stop: 20d fwd mean | Recovered after stop |', '|---|---|---|---|---|---|---|---|---|---|');
        for (const p of PARTS) { const x = S.parts[p]; L.push(`| ${p} | ${x.trades} | ${pct(x.stopShare, 0)} | ${pct(x.avgReturnWinners)} | ${pct(x.avgReturnLosers)} | ${pct(x.avgMFE)} | ${pct(x.avgMAE)} | ${pct(x.losersThatWereUp3pct, 0)} | ${pct(x.stopExits.meanReturn20dAfterStop)} | ${pct(x.stopExits.shareRecovered, 0)} |`); }
        L.push('', 'Exit reasons (TEST): ' + S.parts.test.reasons.map((r) => `${r.reason} ${r.n} trades, win ${pct(r.winRate, 0)}, avg ${pct(r.avgReturn)}, pnl ${fx(r.totalPnl, 0)}`).join(' | '));
        L.push('', 'Holding period (TEST): ' + S.parts.test.holding.map((h) => `${h.bucket}: ${h.n} trades, win ${pct(h.winRate, 0)}, avg ${pct(h.avgReturn)}`).join(' | '));
        L.push('Holding period (TRAIN): ' + S.parts.train.holding.map((h) => `${h.bucket}: ${h.n}, win ${pct(h.winRate, 0)}, avg ${pct(h.avgReturn)}`).join(' | '), '');
        L.push('Entry signal forward returns (from next open). Edge = signal mean minus all-days mean:', '', '| Part | Horizon | Signal days | Signal mean | All-days mean | Edge | Signal hit rate | All-days hit rate |', '|---|---|---|---|---|---|---|---|');
        for (const p of PARTS) for (const r of S.signalForward[p]) L.push(`| ${p} | ${r.horizon}d | ${r.signalDays} | ${pct(r.signalMean, 2)} | ${pct(r.allDaysMean, 2)} | ${pct(r.signalMean - r.allDaysMean, 2)} | ${pct(r.signalHitRate, 0)} | ${pct(r.allDaysHitRate, 0)} |`);
        L.push('', 'Random-entry control (same exits, stops and costs, entries at random days with the same frequency):');
        for (const p of PARTS) { const c = S.randomControl[p]; L.push(c ? `- ${p}: actual ${pct(c.actualAvgReturn)} vs random mean ${pct(c.randomEntryMean)} (5th-95th pct ${pct(c.randomP5)} to ${pct(c.randomP95)}); actual beats ${pct(c.actualPercentileVsRandom, 0)} of random runs` : `- ${p}: not computed for this strategy`); }
        L.push('', 'Best/worst entry conditions (train+validation, then test):');
        for (const g of ['trainPlusVal', 'test']) for (const [feat, rows] of Object.entries(S.entryConditions[g])) L.push(`- [${g}] ${feat}: ` + rows.map((r) => `${r.bucket} n=${r.n} win ${pct(r.winRate, 0)} avg ${pct(r.avgReturn)}`).join('; '));
        L.push('');
    }
    L.push('## 6. Market regime classification', '', 'Does the regime label tell us anything about the next 20 days of the equal-weight market index?', '', '| Part | Index return in part | Label | Days | Share | Mean next-20d index return | Hit rate |', '|---|---|---|---|---|---|---|');
    for (const p of PARTS) for (const b of D.regime[p].byLabel) L.push(`| ${p} | ${pct(D.regime[p].marketProxyReturn)} | ${b.label} | ${b.days} | ${pct(b.share, 0)} | ${pct(b.meanForward20d, 2)} | ${pct(b.hitRate20d, 0)} |`);
    L.push('', D.proxyVulnerability.length ? `**WARNING: suspected unadjusted corporate actions inside the market-index inputs:** ${JSON.stringify(D.proxyVulnerability.map((x) => x.symbol + ' ' + x.suspects.map((s) => s.date).join('/')))}. One bad stock can flip the regime label for weeks.` : 'No suspected corporate-action jumps in the index inputs.', '');
    L.push('## 7. Train vs validation vs test Sharpe (overfitting or regime change?)', '', '| Strategy | Train | Validation | Test |', '|---|---|---|---|');
    for (const d of D.defs) { const f = D.fromStored[d.id]; L.push(`| ${d.name} | ${fx(f.trainSharpe ?? 0)} | ${fx(f.valSharpe ?? 0)} | ${fx(f.testSharpe ?? 0)} |`); }
    return L.join('\n');
}

// ---------------- CLI ----------------
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const { computeSignal } = await import('../../../signals/rules.js');
    const stored = JSON.parse(fs.readFileSync('backtest-v2.json', 'utf8'));
    const names = [...stored.meta.stocksUsed, ...(stored.meta.stocksSkipped || [])];
    const universe = {};
    for (const s of names) { const f = `backtest-cache/${s}.json`; if (fs.existsSync(f)) universe[s] = JSON.parse(fs.readFileSync(f, 'utf8')).candles; }
    const missing = names.filter((s) => !universe[s]);
    if (missing.length) { console.log('Missing cache for: ' + missing.join(', ') + '. Run run.js first.'); process.exit(1); }
    const D = diagnose({ universe, stored, computeSignal, log: console.log });
    const dir = 'backtest-v2-diagnostics'; fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'diagnostics.json'), JSON.stringify(D, null, 2));
    const md = toMarkdown(D); fs.writeFileSync(path.join(dir, 'diagnostics.md'), md);
    console.log('\n' + md);
    console.log(`\nSaved to ${dir}/ (originals backtest-v2.* were not touched)`);
}
