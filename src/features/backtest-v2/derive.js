// src/features/backtest-v2/derive.js
// Pure functions that turn the generated Backtest V2 JSON into table rows and chart series.
// Nothing here invents data: if a number is not in the file it is returned as null and shown as "n/a".

export const PARTS = ['test', 'val', 'train'];
export const PART_LABELS = { test: 'Test (out-of-sample)', val: 'Validation', train: 'Train' };
export const BH_ID = 'bh';
export const ALL_ID = 'ALL';

// Series colours. Chosen to be readable on both light and dark backgrounds.
export const SERIES_COLORS = { bh: '#94a3b8', baseline: '#ef4444', trend: '#3b82f6', momentum: '#22c55e', meanrev: '#f59e0b', hybrid: '#a855f7' };
export const colorOf = (id) => SERIES_COLORS[id] || '#06b6d4';

const finite = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const mean = (a) => { const v = a.map(finite).filter((x) => x !== null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

export const fmtPct = (x, d = 1) => (finite(x) === null ? 'n/a' : `${(x * 100).toFixed(d)}%`);
export const fmtNum = (x, d = 2) => (finite(x) === null ? 'n/a' : x.toFixed(d));
export const fmtMoney = (x) => (finite(x) === null ? 'n/a' : Math.round(x).toLocaleString('en-IN'));

export function validateShape(data) {
    if (!data || !Array.isArray(data.strategies) || !data.strategies.length || !data.meta) throw new Error('The results file does not look like a Backtest V2 result (missing meta or strategies).');
    for (const s of data.strategies) if (!s.perStock || !s.aggregate || !s.id) throw new Error(`Strategy "${s.name || s.id}" is missing per-stock results.`);
    return data;
}

export const capabilities = (data) => ({
    curves: Boolean(data?.curves?.symbols),
    trades: Boolean(data?.trades),
    portfolio: Boolean(data?.portfolio?.test),
    verified: data?.source?.verifiedAgainstStored === true,
});

export const symbolsOf = (data) => data.meta.stocksUsed || [];
export const strategyById = (data, id) => data.strategies.find((s) => s.id === id);
export const defaultStrategyId = (data) => data.selectedByValidation?.id || data.strategies[0].id;
export const seriesList = (data) => [{ id: BH_ID, name: 'Buy & hold' }, ...data.strategies.map((s) => ({ id: s.id, name: s.name }))];

// Buy-and-hold is identical in every strategy's perStock list, so read it from the first one.
export function buyAndHoldRows(data, part) { return data.strategies[0].perStock[part] || []; }

export function buyAndHoldSummary(data, part) {
    const rows = buyAndHoldRows(data, part).map((r) => r.buyAndHold);
    return {
        id: BH_ID, name: 'Buy & hold', isBH: true, stocks: rows.length,
        avgReturn: mean(rows.map((r) => r.totalReturn)), cagr: mean(rows.map((r) => r.cagr)), sharpe: mean(rows.map((r) => r.sharpe)),
        sortino: mean(rows.map((r) => r.sortino)), maxDD: mean(rows.map((r) => r.maxDrawdown)), exposure: mean(rows.map((r) => r.exposure)),
        winRate: null, profitFactor: null, trades: null, avgHoldDays: null, beatReturn: null, beatSharpe: null, lowerDrawdown: null, // not applicable to a single buy-and-hold position
    };
}

export function comparisonRows(data, part) {
    const bh = buyAndHoldSummary(data, part);
    const rows = data.strategies.map((s) => {
        const a = s.aggregate[part];
        if (!a) return { id: s.id, name: s.name, isBH: false, missing: true };
        return {
            id: s.id, name: s.name, isBH: false, stocks: a.stocks, avgReturn: a.avgReturn, cagr: a.avgCagr, sharpe: a.avgSharpe, sortino: a.avgSortino, maxDD: a.avgMaxDD,
            winRate: a.winRate, profitFactor: a.profitFactor, trades: a.trades, avgHoldDays: a.avgHoldDays, exposure: a.exposure,
            beatReturn: a.beatReturn, beatSharpe: a.beatSharpe, lowerDrawdown: a.lowerDrawdown, pReturn: a.pReturn, pSharpe: a.pSharpe,
            vsBHReturn: finite(a.avgReturn) === null || bh.avgReturn === null ? null : a.avgReturn - bh.avgReturn,
        };
    });
    return [bh, ...rows];
}

// A plain-language summary computed from the file. No claims beyond what the numbers say.
export function summarize(data, part) {
    const bh = buyAndHoldSummary(data, part), rows = comparisonRows(data, part).filter((r) => !r.isBH && !r.missing);
    if (!rows.length || bh.avgReturn === null) return null;
    const beatReturn = rows.filter((r) => r.avgReturn > bh.avgReturn).length, beatSharpe = rows.filter((r) => r.sharpe > bh.sharpe).length;
    const lowerDD = rows.filter((r) => r.maxDD > bh.maxDD).length;
    const best = rows.reduce((b, r) => (r.sharpe > b.sharpe ? r : b), rows[0]);
    return { n: rows.length, beatReturn, beatSharpe, lowerDD, bhReturn: bh.avgReturn, bhSharpe: bh.sharpe, bestSharpeName: best.name, bestSharpe: best.sharpe, allNegative: rows.every((r) => r.avgReturn < 0) };
}

export function stockRows(data, strategyId, part) {
    const s = strategyById(data, strategyId);
    return ((s && s.perStock[part]) || []).map((r) => ({
        key: r.symbol, symbol: r.symbol, ret: r.strategy.totalReturn, bhRet: r.buyAndHold.totalReturn, diff: r.strategy.totalReturn - r.buyAndHold.totalReturn,
        cagr: r.strategy.cagr, sharpe: r.strategy.sharpe, bhSharpe: r.buyAndHold.sharpe, sortino: r.strategy.sortino, maxDD: r.strategy.maxDrawdown, bhMaxDD: r.buyAndHold.maxDrawdown,
        winRate: r.strategy.winRate, profitFactor: r.strategy.profitFactor, trades: r.strategy.tradeCount, avgHold: r.strategy.avgHoldDays, avgWin: r.strategy.avgWin, avgLoss: r.strategy.avgLoss,
        beat: r.strategy.totalReturn > r.buyAndHold.totalReturn,
    }));
}

// One stock, every strategy next to buy-and-hold.
export function stockDetail(data, symbol, part) {
    const out = [];
    const bhRow = buyAndHoldRows(data, part).find((r) => r.symbol === symbol);
    if (bhRow) out.push({ key: BH_ID, id: BH_ID, name: 'Buy & hold', isBH: true, ret: bhRow.buyAndHold.totalReturn, cagr: bhRow.buyAndHold.cagr, sharpe: bhRow.buyAndHold.sharpe, sortino: bhRow.buyAndHold.sortino, maxDD: bhRow.buyAndHold.maxDrawdown, winRate: null, profitFactor: null, trades: null });
    for (const s of data.strategies) {
        const r = (s.perStock[part] || []).find((x) => x.symbol === symbol);
        if (r) out.push({ key: s.id, id: s.id, name: s.name, isBH: false, ret: r.strategy.totalReturn, cagr: r.strategy.cagr, sharpe: r.strategy.sharpe, sortino: r.strategy.sortino, maxDD: r.strategy.maxDrawdown, winRate: r.strategy.winRate, profitFactor: r.strategy.profitFactor, trades: r.strategy.tradeCount });
    }
    return out;
}

// Chart points for one stock (or ALL) and one kind ('eq' or 'dd'): [{ date, bh, baseline, ... }]
export function curvePoints(data, symbol, kind) {
    const c = data?.curves?.symbols?.[symbol];
    if (!c) return [];
    return c.dates.map((date, i) => {
        const p = { date };
        for (const [id, s] of Object.entries(c.series)) p[id] = s[kind][i];
        return p;
    });
}

export function tradesFor(data, strategyId, symbol, part) {
    const t = data?.trades?.[strategyId];
    if (!t) return null;
    const syms = symbol === ALL_ID ? Object.keys(t) : [symbol];
    const out = [];
    for (const sym of syms) for (const tr of t[sym]?.[part] || []) out.push({ ...tr, symbol: sym, key: `${sym}-${tr.entryDate}-${tr.exitDate}` });
    return out.sort((a, b) => (a.entryDate < b.entryDate ? 1 : -1));
}
