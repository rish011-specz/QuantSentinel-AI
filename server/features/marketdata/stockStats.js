// server/features/marketdata/stockStats.js
// Summary numbers for one stock, from its stored daily candles only.

import { shiftDays } from './dates.js';

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const WINDOWS = { '1M': 30, '3M': 91, '6M': 182, '1Y': 365 };

// candles: ascending by date, each { date, high, low, close, volume }
export function computeStockStats(candles) {
    if (candles.length < 2) return null;

    const last = candles[candles.length - 1];
    const previous = candles[candles.length - 2];

    const returns = {};
    for (const [label, days] of Object.entries(WINDOWS)) {
        const target = shiftDays(last.date, -days);
        let base = null;
        for (let i = candles.length - 1; i >= 0; i -= 1) {
            if (candles[i].date <= target) {
                base = candles[i];
                break;
            }
        }
        returns[label] = base ? round2((last.close / base.close - 1) * 100) : null;
    }

    const yearAgo = shiftDays(last.date, -365);
    const window = candles.filter((candle) => candle.date > yearAgo);
    const volumes = candles.slice(-20).map((candle) => candle.volume);
    const averageVolume = volumes.reduce((sum, volume) => sum + volume, 0) / volumes.length;

    return {
        asOf: last.date,
        lastClose: last.close,
        previousClose: previous.close,
        change: round2(last.close - previous.close),
        changePercent: round2((last.close / previous.close - 1) * 100),
        returns,
        high52: Math.max(...window.map((candle) => candle.high)),
        low52: Math.min(...window.map((candle) => candle.low)),
        windowStart: window[0].date,
        fullYear: candles[0].date <= yearAgo,
        avgVolume20: averageVolume > 0 ? Math.round(averageVolume) : null,
    };
}