// server/features/backtest/v2/validate.js
// Chronological split, causal market regime, and parameter selection that never sees the test period.

import { sma } from './ind.js';
import { runSegment } from './engine.js';

const DAY = 86400000;
const isoShift = (date, days) => new Date(new Date(date).getTime() + days * DAY).toISOString().slice(0, 10);

// ---------- market proxy: equal-weight index of the universe (causal) ----------
export function buildMarketProxy(universe) {
    const byDate = new Map();
    for (const candles of Object.values(universe)) {
        for (let i = 1; i < candles.length; i++) {
            const r = candles[i].close / candles[i - 1].close - 1;
            if (!byDate.has(candles[i].date)) byDate.set(candles[i].date, []);
            byDate.get(candles[i].date).push(r);
        }
    }
    const dates = [...byDate.keys()].sort();
    const close = [];
    let level = 100;
    for (const d of dates) {
        const rs = byDate.get(d);
        level *= 1 + rs.reduce((s, x) => s + x, 0) / rs.length;
        close.push(level);
    }
    return { dates, close };
}

export function regimeSeries(proxy) {
    const s50 = sma(proxy.close, 50), s200 = sma(proxy.close, 200);
    const out = {};
    for (let i = 0; i < proxy.dates.length; i++) {
        if (s50[i] === null || s200[i] === null) { out[proxy.dates[i]] = null; continue; }
        const c = proxy.close[i];
        out[proxy.dates[i]] = c > s200[i] && s50[i] > s200[i] ? 'bull' : c < s200[i] && s50[i] < s200[i] ? 'bear' : 'side';
    }
    return out;
}

export const regimeFor = (regimeByDate, candles) => candles.map((c) => regimeByDate[c.date] ?? null);

// ---------- chronological split ----------
export function makeCuts(lastDate, testYears = 2, valYears = 2) {
    const testStart = isoShift(lastDate, -Math.round(testYears * 365.25));
    const valStart = isoShift(testStart, -Math.round(valYears * 365.25));
    return { valStart, testStart };
}

const firstIdxOnOrAfter = (candles, date) => {
    for (let i = 0; i < candles.length; i++) if (candles[i].date >= date) return i;
    return candles.length;
};

// Returns { train:[s,e], val:[s,e], test:[s,e] } (null for a part that is too short).
export function makeSegments(candles, cuts, warmup = 210, minLen = 60) {
    const first = Math.min(warmup, candles.length);
    const v = firstIdxOnOrAfter(candles, cuts.valStart);
    const t = firstIdxOnOrAfter(candles, cuts.testStart);
    const seg = (s, e) => (e - s >= minLen ? [s, e] : null);
    return {
        train: seg(first, v - 1),
        val: seg(Math.max(first, v), t - 1),
        test: seg(Math.max(first, t), candles.length - 1),
    };
}

// ---------- grid + selection ----------
export function expandGrid(grid) {
    let combos = [{}];
    for (const [k, values] of Object.entries(grid)) {
        const next = [];
        for (const c of combos) for (const v of values) next.push({ ...c, [k]: v });
        combos = next;
    }
    return combos;
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

function score(def, params, stocks, part, cfg) {
    const sharpes = [];
    for (const s of stocks) {
        const seg = s.segs[part];
        if (!seg) continue;
        sharpes.push(runSegment(s.ctx.candles, def.build(s.ctx, params), seg[0], seg[1], cfg).sharpe);
    }
    return sharpes.length ? mean(sharpes) : -Infinity;
}

// `stocks` entries must contain only train and val segments: the test segment is never passed in.
// Procedure: rank all combos by mean TRAIN Sharpe, keep the top K, pick the best by mean VALIDATION Sharpe.
export function selectParams(def, stocks, cfg, topK = 3) {
    const grid = expandGrid(def.grid);
    const rows = grid.map((params) => ({ params, train: score(def, params, stocks, 'train', cfg) }));
    rows.sort((a, b) => b.train - a.train);
    const top = rows.slice(0, topK);
    for (const r of top) r.val = score(def, r.params, stocks, 'val', cfg);
    const best = top.reduce((b, r) => (r.val > b.val ? r : b), top[0]);
    return { params: best.params, trainScore: best.train, valScore: best.val, combosTried: grid.length, shortlisted: top };
}
