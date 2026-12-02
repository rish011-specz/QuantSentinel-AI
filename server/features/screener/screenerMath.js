// server/features/screener/screenerMath.js
// Pure screening numbers for one stock, from its daily candles only.

import { shiftDays } from '../marketdata/dates.js';

const WINDOWS = { ret1M: 30, ret3M: 91, ret6M: 182, ret1Y: 365 };

function round(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function sma(values, period) {
    if (values.length < period) return null;
    return values.slice(-period).reduce((sum, value) => sum + value, 0) / period;
}

// RSI with Wilder smoothing. Needs period + 1 closes.
export function rsiWilder(closes, period = 14) {
    if (closes.length < period + 1) return null;
    let gain = 0;
    let loss = 0;
    for (let i = 1; i <= period; i += 1) {
        const change = closes[i] - closes[i - 1];
        if (change >= 0) gain += change;
        else loss -= change;
    }
    let avgGain = gain / period;
    let avgLoss = loss / period;
    for (let i = period + 1; i < closes.length; i += 1) {
        const change = closes[i] - closes[i - 1];
        avgGain = (avgGain * (period - 1) + Math.max(change, 0)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.max(-change, 0)) / period;
    }
    if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
    return 100 - 100 / (1 + avgGain / avgLoss);
}

// candles: ascending by date, each { date, high, low, close, volume }. Returns null if fewer than 2 candles.
export function computeMetrics(candles) {
    if (!Array.isArray(candles) || candles.length < 2) return null;

    const last = candles[candles.length - 1];
    const previous = candles[candles.length - 2];
    const closes = candles.map((candle) => candle.close);

    const result = {
        asOf: last.date,
        lastClose: last.close,
        changePercent: round((last.close / previous.close - 1) * 100, 2),
        candles: candles.length,
    };

    for (const [key, days] of Object.entries(WINDOWS)) {
        const target = shiftDays(last.date, -days);
        let base = null;
        for (let i = candles.length - 1; i >= 0; i -= 1) {
            if (candles[i].date <= target) {
                base = candles[i];
                break;
            }
        }
        result[key] = base ? round((last.close / base.close - 1) * 100, 2) : null;
    }

    const yearAgo = shiftDays(last.date, -365);
    const window = candles.filter((candle) => candle.date > yearAgo);
    const high52 = Math.max(...window.map((candle) => candle.high));
    const low52 = Math.min(...window.map((candle) => candle.low));
    result.high52 = high52;
    result.low52 = low52;
    result.fromHighPercent = high52 > 0 ? round((last.close / high52 - 1) * 100, 2) : null;
    result.fromLowPercent = low52 > 0 ? round((last.close / low52 - 1) * 100, 2) : null;
    result.fullYear = candles[0].date <= yearAgo;

    const sma50 = sma(closes, 50);
    const sma200 = sma(closes, 200);
    result.sma50 = sma50 === null ? null : round(sma50, 2);
    result.sma200 = sma200 === null ? null : round(sma200, 2);
    result.aboveSma50 = sma50 === null ? null : last.close > sma50;
    result.aboveSma200 = sma200 === null ? null : last.close > sma200;

    const rsi = rsiWilder(closes, 14);
    result.rsi14 = rsi === null ? null : round(rsi, 1);

    const volumes = candles.slice(-20).map((candle) => candle.volume);
    const averageVolume = volumes.reduce((sum, volume) => sum + volume, 0) / volumes.length;
    result.avgVolume20 = averageVolume > 0 ? Math.round(averageVolume) : null;
    result.volumeRatio = averageVolume > 0 ? round(last.volume / averageVolume, 2) : null;

    return result;
}