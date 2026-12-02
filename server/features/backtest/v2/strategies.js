// server/features/backtest/v2/strategies.js
// Five strategies. Every indicator has one stated purpose. Parameter grids are SMALL on purpose
// (fewer knobs = less overfitting). Grids are tuned on train/validation data only (see validate.js).

import { sma, ema, rsi, atr, adx, rollMaxPrev, rollMinPrev, roc } from './ind.js';

const ok = (...v) => v.every((x) => x !== null && x !== undefined);

function baseArrays(ctx) {
    const { closes, highs, lows } = ctx;
    return { atr14: atr(highs, lows, closes, 14) };
}

// 1) BASELINE: your existing rules.js signal. bullish = enter, bearish = exit. No stops. Not tuned.
const baseline = {
    id: 'baseline',
    name: 'Baseline (rules.js)',
    grid: { v: [1] },
    build(ctx) {
        const cache = (ctx.sigCache ||= new Map()); // shared across runs so each day is computed once
        const bias = (i) => {
            if (!cache.has(i)) cache.set(i, ctx.computeSignal(ctx.candles.slice(0, i + 1), { symbol: '', name: '' }).bias);
            return cache.get(i);
        };
        return {
            entry: (i) => i >= 209 && bias(i) === 'bullish',
            exit: (i) => bias(i) === 'bearish',
            atr: null, stopAtr: null, trailAtr: null, maxHold: null,
        };
    },
};

// 2) TREND FOLLOWING
//   long SMA = is the long-term trend up?   EMA20 > EMA50 = is the medium trend up?
//   ADX = is the trend strong enough to trust (filters sideways noise)?   ATR trailing stop = let winners run, cut losers.
const trend = {
    id: 'trend',
    name: 'Trend following',
    grid: { trendLen: [100, 200], adxMin: [15, 20, 25], trailAtr: [2.5, 3.5] },
    build(ctx, p) {
        const { closes, highs, lows } = ctx;
        const longMa = sma(closes, p.trendLen), eF = ema(closes, 20), eS = ema(closes, 50);
        const adxA = adx(highs, lows, closes, 14);
        const { atr14 } = baseArrays(ctx);
        return {
            entry: (i) => ok(longMa[i], eF[i], eS[i], adxA[i], atr14[i]) &&
                closes[i] > longMa[i] && eF[i] > eS[i] && adxA[i] > p.adxMin,
            exit: (i) => ok(eF[i], eS[i]) && eF[i] < eS[i],
            atr: atr14, stopAtr: p.trailAtr, trailAtr: p.trailAtr, maxHold: null,
        };
    },
};

// 3) MOMENTUM (breakout)
//   ROC > 0 = positive medium-term momentum.   Close above the N-day high = breakout.
//   Volume above its 20-day average = confirmation (filters false breakouts).   Exit under the shorter N-day low or ATR trail.
const momentum = {
    id: 'momentum',
    name: 'Momentum breakout',
    grid: { lookback: [60, 120], breakout: [55, 100], trailAtr: [3, 4] },
    build(ctx, p) {
        const { closes, highs, lows, vols } = ctx;
        const r = roc(closes, p.lookback);
        const hi = rollMaxPrev(closes, p.breakout);
        const lo = rollMinPrev(closes, Math.round(p.breakout / 2));
        const av = sma(vols, 20);
        const { atr14 } = baseArrays(ctx);
        return {
            entry: (i) => ok(r[i], hi[i], av[i], atr14[i]) && r[i] > 0 && closes[i] > hi[i] && vols[i] > av[i],
            exit: (i) => ok(lo[i]) && closes[i] < lo[i],
            atr: atr14, stopAtr: p.trailAtr, trailAtr: p.trailAtr, maxHold: null,
        };
    },
};

// 4) MEAN REVERSION (buy dips inside an uptrend)
//   Short RSI very low = short-term oversold.   Close above SMA200 = only buy dips in long-term uptrends.
//   Exit when RSI recovers, with a fixed ATR stop and a time limit (dips that do not bounce are abandoned).
const meanrev = {
    id: 'meanrev',
    name: 'Mean reversion',
    grid: { rsiEntry: [20, 30], rsiExit: [55, 65], stopAtr: [2, 3] },
    build(ctx, p) {
        const { closes } = ctx;
        const r = rsi(closes, 5), s200 = sma(closes, 200);
        const { atr14 } = baseArrays(ctx);
        return {
            entry: (i) => ok(r[i], s200[i], atr14[i]) && r[i] < p.rsiEntry && closes[i] > s200[i],
            exit: (i) => ok(r[i]) && r[i] > p.rsiExit,
            atr: atr14, stopAtr: p.stopAtr, trailAtr: null, maxHold: 15,
        };
    },
};

// 5) REGIME-AWARE HYBRID
//   Market regime comes from an equal-weight index of the stock universe (causal):
//     bull = index > SMA200 and SMA50 > SMA200,  bear = index < SMA200 and SMA50 < SMA200,  else sideways.
//   bull -> trend entries, sideways -> mean-reversion entries, bear -> stay in cash (and exit).
//   A position is exited by the rule of the sub-strategy that opened it.
const hybrid = {
    id: 'hybrid',
    name: 'Regime-aware hybrid',
    grid: { adxMin: [15, 20], rsiEntry: [25, 30], trailAtr: [3, 4] },
    build(ctx, p) {
        const t = trend.build(ctx, { trendLen: 200, adxMin: p.adxMin, trailAtr: p.trailAtr });
        const m = meanrev.build(ctx, { rsiEntry: p.rsiEntry, rsiExit: 60, stopAtr: 2.5 });
        const regime = ctx.regime;
        let type = null; // which sub-strategy opened the current position
        return {
            entry: (i) => {
                const g = regime ? regime[i] : null;
                if (g === 'bull' && t.entry(i)) { type = 'trend'; return true; }
                if (g === 'side' && m.entry(i)) { type = 'meanrev'; return true; }
                return false;
            },
            exit: (i) => {
                if (regime && regime[i] === 'bear') return true;
                return type === 'meanrev' ? m.exit(i) : t.exit(i);
            },
            // the engine reads the stop settings once per trade from these (trend settings; mean-rev uses time exit)
            atr: t.atr, stopAtr: p.trailAtr, trailAtr: p.trailAtr, maxHold: null,
        };
    },
};

export const STRATEGIES = [baseline, trend, momentum, meanrev, hybrid];
