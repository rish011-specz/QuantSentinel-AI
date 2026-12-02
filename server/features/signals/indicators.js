// server/features/signals/indicators.js
// Pure functions for technical indicators. No dependencies. Never returns NaN.

const round = (v, d = 4) => { const f = 10 ** d; return Math.round((v + Number.EPSILON) * f) / f; };

/** Simple moving average. Returns null if data is too short. */
export function sma(closes, period) {
    if (!closes || closes.length < period) return null;
    const result = [];
    let sum = 0;
    for (let i = 0; i < closes.length; i++) {
        sum += closes[i];
        if (i >= period) sum -= closes[i - period];
        if (i >= period - 1) result.push(round(sum / period));
        else result.push(null);
    }
    return result;
}

/** Exponential moving average (multiplier = 2/(period+1)). */
export function ema(closes, period) {
    if (!closes || closes.length < period) return null;
    const k = 2 / (period + 1);
    const result = [];
    // Seed with SMA of the first `period` values.
    let sum = 0;
    for (let i = 0; i < period; i++) { sum += closes[i]; result.push(null); }
    let prev = sum / period;
    result[period - 1] = round(prev);
    for (let i = period; i < closes.length; i++) {
        prev = closes[i] * k + prev * (1 - k);
        result.push(round(prev));
    }
    return result;
}

/**
 * RSI with Wilder smoothing (period 14 default).
 * First average: arithmetic mean of first `period` changes.
 * Subsequent: smoothed = (prev * (period-1) + current) / period.
 * Returns null where insufficient data.
 */
export function rsi(closes, period = 14) {
    if (!closes || closes.length < period + 1) return null;
    const result = new Array(closes.length).fill(null);
    let gainSum = 0, lossSum = 0;
    for (let i = 1; i <= period; i++) {
        const change = closes[i] - closes[i - 1];
        if (change > 0) gainSum += change; else lossSum += Math.abs(change);
    }
    let avgGain = gainSum / period;
    let avgLoss = lossSum / period;
    const rsiVal = (ag, al) => al === 0 ? 100 : round(100 - 100 / (1 + ag / al), 2);
    result[period] = rsiVal(avgGain, avgLoss);
    for (let i = period + 1; i < closes.length; i++) {
        const change = closes[i] - closes[i - 1];
        const gain = change > 0 ? change : 0;
        const loss = change < 0 ? Math.abs(change) : 0;
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
        result[i] = rsiVal(avgGain, avgLoss);
    }
    return result;
}

/**
 * MACD(fast, slow, signal). Returns { macdLine[], signalLine[], histogram[] }.
 * Null where data is insufficient.
 */
export function macd(closes, fast = 12, slow = 26, signal = 9) {
    const emaFast = ema(closes, fast);
    const emaSlow = ema(closes, slow);
    if (!emaFast || !emaSlow) return null;

    const macdLine = [];
    for (let i = 0; i < closes.length; i++) {
        if (emaFast[i] !== null && emaSlow[i] !== null) macdLine.push(round(emaFast[i] - emaSlow[i]));
        else macdLine.push(null);
    }

    // EMA of the MACD line (only over non-null values)
    const nonNullStart = macdLine.findIndex(v => v !== null);
    if (nonNullStart === -1) return null;
    const macdVals = macdLine.slice(nonNullStart);
    const signalEma = ema(macdVals, signal);
    if (!signalEma) return null;

    const signalLine = new Array(nonNullStart).fill(null).concat(signalEma);
    const histogram = [];
    for (let i = 0; i < closes.length; i++) {
        if (macdLine[i] !== null && signalLine[i] !== null)
            histogram.push(round(macdLine[i] - signalLine[i]));
        else histogram.push(null);
    }
    return { macdLine, signalLine, histogram };
}

/** Bollinger Bands (period, stdDevMultiplier). Returns { upper[], middle[], lower[] }. */
export function bollingerBands(closes, period = 20, mult = 2) {
    if (!closes || closes.length < period) return null;
    const middle = sma(closes, period);
    if (!middle) return null;
    const upper = [], lower = [];
    for (let i = 0; i < closes.length; i++) {
        if (middle[i] === null) { upper.push(null); lower.push(null); continue; }
        let sumSq = 0;
        for (let j = i - period + 1; j <= i; j++) sumSq += (closes[j] - middle[i]) ** 2;
        const std = Math.sqrt(sumSq / period);
        upper.push(round(middle[i] + mult * std));
        lower.push(round(middle[i] - mult * std));
    }
    return { upper, middle, lower };
}

/** Average True Range (Wilder smoothing). */
export function atr(candles, period = 14) {
    if (!candles || candles.length < period + 1) return null;
    const result = new Array(candles.length).fill(null);
    const tr = (i) => {
        const h = candles[i].high, l = candles[i].low, pc = candles[i - 1].close;
        return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    };
    let sum = 0;
    for (let i = 1; i <= period; i++) sum += tr(i);
    let prev = sum / period;
    result[period] = round(prev);
    for (let i = period + 1; i < candles.length; i++) {
        prev = (prev * (period - 1) + tr(i)) / period;
        result[i] = round(prev);
    }
    return result;
}

/** Average volume over the last `period` bars (default 20). */
export function avgVolume(candles, period = 20) {
    if (!candles || candles.length < period) return null;
    let sum = 0;
    for (let i = candles.length - period; i < candles.length; i++) sum += candles[i].volume;
    return round(sum / period, 0);
}

/** Distance from 52-week (252 trading day) high and low, in percent. */
export function fiftyTwoWeek(candles) {
    if (!candles || candles.length < 2) return null;
    const lookback = Math.min(candles.length, 252);
    let high = -Infinity, low = Infinity;
    for (let i = candles.length - lookback; i < candles.length; i++) {
        if (candles[i].high > high) high = candles[i].high;
        if (candles[i].low < low) low = candles[i].low;
    }
    const close = candles[candles.length - 1].close;
    return {
        high,
        low,
        distFromHighPct: round((close - high) / high * 100, 2),
        distFromLowPct: round((close - low) / low * 100, 2),
    };
}
