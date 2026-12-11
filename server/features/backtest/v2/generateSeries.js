// server/features/backtest/v2/generateSeries.js
// Generates backtest-v2-series.json from the ALREADY stored backtest-v2.json parameters/cuts
// and the cached Upstox candles in backtest-cache/*.json.
// Never modifies backtest-v2.json; verifies exact metric match before writing.
//
// Run from project root:
//   node server/features/backtest/v2/generateSeries.js

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runSegment, buyAndHold } from './engine.js';
import { STRATEGIES } from './strategies.js';
import { buildMarketProxy, regimeSeries, regimeFor, makeSegments } from './validate.js';
import { computeSignal } from '../../signals/rules.js';

const PARTS = ['train', 'val', 'test'];
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

export function buildSeriesFromStored({ stored, universe, computeSig = computeSignal }) {
    const cfg = stored.meta.cfg;
    const cuts = stored.meta.cuts;
    const proxy = buildMarketProxy(universe);
    const regimeByDate = regimeSeries(proxy);

    const stocks = stored.meta.stocksUsed
        .filter((s) => universe[s])
        .map((symbol) => {
            const candles = universe[symbol];
            const ctx = {
                candles,
                closes: candles.map((c) => c.close),
                highs: candles.map((c) => c.high),
                lows: candles.map((c) => c.low),
                vols: candles.map((c) => c.volume),
                regime: regimeFor(regimeByDate, candles),
                computeSignal: computeSig,
            };
            return { symbol, ctx, segs: makeSegments(candles, cuts) };
        });

    const bhBy = { train: {}, val: {}, test: {} };
    for (const s of stocks) {
        for (const p of PARTS) {
            const [a, b] = s.segs[p];
            bhBy[p][s.symbol] = runSegment(s.ctx.candles, buyAndHold(), a, b, cfg);
        }
    }

    const series = {};
    const mismatches = [];

    for (const st of stored.strategies) {
        const def = STRATEGIES.find((d) => d.id === st.id);
        if (!def) throw new Error(`Unknown strategy id: ${st.id}`);
        series[st.id] = { train: {}, val: {}, test: {} };

        for (const p of PARTS) {
            const storedMap = new Map((st.perStock?.[p] || []).map((row) => [row.symbol, row]));
            for (const s of stocks) {
                const [a, b] = s.segs[p];
                const m = runSegment(s.ctx.candles, def.build(s.ctx, st.params), a, b, cfg);
                const bh = bhBy[p][s.symbol];

                const expected = storedMap.get(s.symbol)?.strategy;
                if (expected && Math.abs(m.totalReturn - expected.totalReturn) > 1e-6) {
                    mismatches.push({ strategy: st.id, period: p, symbol: s.symbol, expected: expected.totalReturn, actual: m.totalReturn });
                }

                series[st.id][p][s.symbol] = {
                    dates: m.equity.map((pt) => pt.date),
                    strategyEquity: m.equity.map((pt) => round2(pt.equity)),
                    buyAndHoldEquity: bh.equity.map((pt) => round2(pt.equity)),
                    trades: m.trades.map((t) => ({
                        entryDate: t.entryDate,
                        exitDate: t.exitDate,
                        entryPrice: round2(t.entryPrice),
                        exitPrice: round2(t.exitPrice),
                        qty: t.qty,
                        pnl: round2(t.pnl),
                        return: t.returnPct,
                        holdDays: t.days,
                        exitReason: t.reason,
                    })),
                };
            }
        }
    }

    if (mismatches.length > 0) {
        const first = mismatches[0];
        throw new Error(`Reproduction mismatch (${mismatches.length}): ${first.strategy}/${first.period}/${first.symbol}`);
    }

    return {
        meta: {
            generatedOn: stored.meta.generatedOn,
            dataFrom: stored.meta.dataFrom,
            dataTo: stored.meta.dataTo,
            cuts: stored.meta.cuts,
            source: 'Reproduced from backtest-v2.json parameters and backtest-cache/*.json',
        },
        series,
    };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const storedPath = path.resolve('backtest-v2.json');
    const outPath = path.resolve('backtest-v2-series.json');
    const stored = JSON.parse(fs.readFileSync(storedPath, 'utf8'));
    const universe = {};
    for (const sym of stored.meta.stocksUsed) {
        const f = path.resolve('backtest-cache', `${sym}.json`);
        if (!fs.existsSync(f)) throw new Error(`Missing cached candles: ${f}`);
        universe[sym] = JSON.parse(fs.readFileSync(f, 'utf8')).candles;
    }
    console.log(`Reproducing equity & trade series for ${stored.strategies.length} strategies × 3 periods × ${stored.meta.stocksUsed.length} stocks...`);
    const payload = buildSeriesFromStored({ stored, universe });
    fs.writeFileSync(outPath, JSON.stringify(payload));
    const sizeMb = (fs.statSync(outPath).size / (1024 * 1024)).toFixed(2);
    console.log(`Verified 100% match with backtest-v2.json and wrote ${outPath} (${sizeMb} MB).`);
}
