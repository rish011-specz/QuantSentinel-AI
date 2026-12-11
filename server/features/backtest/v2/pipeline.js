// server/features/backtest/v2/pipeline.js
// Orchestrates the whole experiment. Used by run.js (real data) and test.js (synthetic data).

import { runSegment, buyAndHold } from './engine.js';
import { STRATEGIES } from './strategies.js';
import { buildMarketProxy, regimeSeries, regimeFor, makeCuts, makeSegments, selectParams } from './validate.js';
import { aggregate } from './report.js';

export const DEFAULT_CFG = { capital: 100000, fee: 0.001, slip: 0.0005, riskPct: null, cooldown: 3 };

export const LIMITATIONS = [
    'The stocks are today\'s large caps, so the universe has survivorship bias (companies that did badly and dropped out are missing).',
    'The test window is one ~2 year market phase. Results can differ in other phases. The sign-test p-values treat stocks as independent, but large caps move together, so they are optimistic.',
    'The market regime comes from an equal-weight index of the same universe, not from the official Nifty 50 index.',
    'Prices come from Upstox daily candles. Corporate-action adjustment is not verified here (see dataWarnings in the JSON).',
    'Slippage and fees are simple fixed percentages. No taxes, no market impact, and each stock is traded alone with 100% of its capital (no portfolio-level risk sizing unless --risk is used).',
    'Idle cash earns 0%, so strategies that are often out of the market are penalised against buy-and-hold in rising markets. Look at Sharpe, Sortino and drawdown, not only return.',
    'The 9-out-of-10 outperformance goal was NOT used to select anything. Strategy and parameters were chosen on train/validation data only, and the test period was run once at the end.',
];

export function runExperiment({ universe, computeSignal, testYears = 2, valYears = 2, cfg = DEFAULT_CFG, log = () => {}, original10 = [] }) {
    const symbols = Object.keys(universe);
    const lastDate = symbols.map((s) => universe[s][universe[s].length - 1].date).sort().pop();
    const cuts = makeCuts(lastDate, testYears, valYears);
    const regimeByDate = regimeSeries(buildMarketProxy(universe));

    const stocks = symbols.map((symbol) => {
        const candles = universe[symbol];
        const ctx = {
            candles, closes: candles.map((c) => c.close), highs: candles.map((c) => c.high),
            lows: candles.map((c) => c.low), vols: candles.map((c) => c.volume),
            regime: regimeFor(regimeByDate, candles), computeSignal,
        };
        return { symbol, ctx, segs: makeSegments(candles, cuts) };
    }).filter((s) => s.segs.train && s.segs.val && s.segs.test);
    if (stocks.length === 0) throw new Error('No stock has enough history for train, validation and test.');

    // The selection step receives stocks WITHOUT the test segment.
    const selectionView = stocks.map((s) => ({ symbol: s.symbol, ctx: s.ctx, segs: { train: s.segs.train, val: s.segs.val } }));

    const outStrategies = [];
    const curves = { bh: {}, strategies: {} };
    const series = {};
    const bhBy = { train: {}, val: {}, test: {} };

    for (const def of STRATEGIES) {
        log(`Selecting parameters for ${def.name} (train/validation only)...`);
        const selection = selectParams(def, selectionView, cfg);
        const perStock = { train: [], val: [], test: [] };
        curves.strategies[def.id] = {};
        series[def.id] = { train: {}, val: {}, test: {} };
        for (const part of ['train', 'val', 'test']) {   // the test part is run exactly once, with the final parameters
            for (const s of stocks) {
                const [a, b] = s.segs[part];
                const m = runSegment(s.ctx.candles, def.build(s.ctx, selection.params), a, b, cfg);
                if (!bhBy[part][s.symbol]) bhBy[part][s.symbol] = runSegment(s.ctx.candles, buyAndHold(), a, b, cfg);
                const bh = bhBy[part][s.symbol];
                if (part === 'test') {
                    curves.strategies[def.id][s.symbol] = m.equity;
                    curves.bh[s.symbol] = bh.equity;
                }
                series[def.id][part][s.symbol] = {
                    dates: m.equity.map((p) => p.date),
                    strategyEquity: m.equity.map((p) => Math.round(p.equity * 100) / 100),
                    buyAndHoldEquity: bh.equity.map((p) => Math.round(p.equity * 100) / 100),
                    trades: m.trades.map((t) => ({
                        entryDate: t.entryDate,
                        exitDate: t.exitDate,
                        entryPrice: Math.round(t.entryPrice * 100) / 100,
                        exitPrice: Math.round(t.exitPrice * 100) / 100,
                        qty: t.qty,
                        pnl: Math.round(t.pnl * 100) / 100,
                        return: t.returnPct,
                        holdDays: t.days,
                        exitReason: t.reason,
                    })),
                };
                perStock[part].push({ symbol: s.symbol, m, bh });
            }
        }
        const agg = { train: aggregate(perStock.train), val: aggregate(perStock.val), test: aggregate(perStock.test) };
        const orig = original10.length ? aggregate(perStock.test.filter((r) => original10.includes(r.symbol))) : null;
        outStrategies.push({ id: def.id, name: def.name, params: selection.params, selection, aggregate: agg, originalTen: orig, perStock });
    }

    const best = outStrategies.reduce((b, s) => (s.selection.valScore > b.selection.valScore ? s : b), outStrategies[0]);

    return {
        meta: {
            generatedOn: new Date().toISOString().slice(0, 10), cfg, cuts, testYears, valYears,
            stocksUsed: stocks.map((s) => s.symbol), stocksSkipped: symbols.filter((s) => !stocks.find((x) => x.symbol === s)),
            dataFrom: stocks.map((s) => s.ctx.candles[0].date).sort()[0], dataTo: lastDate,
        },
        selectedByValidation: { id: best.id, name: best.name },
        strategies: outStrategies,
        limitations: LIMITATIONS,
        _curves: curves,
        _series: series,
    };
}

// JSON for the dashboard: metrics only, no heavy curves/trade lists.
export function toDashboardJson(out) {
    const slim = (r) => ({ symbol: r.symbol, strategy: strip(r.m), buyAndHold: strip(r.bh) });
    const strip = (m) => { const { trades, equity, ...rest } = m; return { ...rest, tradeCount: trades.length }; };
    return {
        meta: out.meta, selectedByValidation: out.selectedByValidation, limitations: out.limitations,
        strategies: out.strategies.map((s) => ({
            id: s.id, name: s.name, params: s.params, selection: { trainScore: s.selection.trainScore, valScore: s.selection.valScore, combosTried: s.selection.combosTried },
            aggregate: s.aggregate, originalTen: s.originalTen,
            perStock: { train: s.perStock.train.map(slim), val: s.perStock.val.map(slim), test: s.perStock.test.map(slim) },
        })),
    };
}

// Series JSON for /api/backtest-v2/series/:strategy/:period/:symbol (equity curves + trade history).
export function toSeriesJson(out) {
    return {
        meta: {
            generatedOn: out.meta.generatedOn,
            dataFrom: out.meta.dataFrom,
            dataTo: out.meta.dataTo,
            cuts: out.meta.cuts,
        },
        series: out._series,
    };
}
