import { describe, expect, it } from 'vitest';
import { filterCandlesByRange, withTechnicalIndicators } from './chartIndicators';

describe('daily chart technical indicators', () => {
    it('filters actual daily history into a one-day bar and calendar lookback windows', () => {
        const candles = [
            { date: '2026-03-01', close: 10 },
            { date: '2026-03-04', close: 11 },
            { date: '2026-03-05', close: 12 },
            { date: '2026-03-06', close: 13 },
        ];

        expect(filterCandlesByRange(candles, '1D')).toEqual(candles.slice(-1));
        expect(filterCandlesByRange(candles, '1W')).toEqual(candles);
        expect(filterCandlesByRange(candles, 'ALL')).toEqual(candles);
    });

    it('aligns SMA, EMA, Bollinger and volume averages with candle dates', () => {
        const candles = Array.from({ length: 25 }, (_, index) => ({
            date: `2026-01-${String(index + 1).padStart(2, '0')}`,
            open: 100 + index,
            high: 102 + index,
            low: 99 + index,
            close: 100 + index,
            volume: 1000 + index * 10,
        }));

        const result = withTechnicalIndicators(candles);

        expect(result).toHaveLength(25);
        expect(result[18].sma20).toBeNull();
        expect(result[19].sma20).toBe(109.5);
        expect(result[19].ema20).toBe(109.5);
        expect(result[19].bollingerUpper).toBeGreaterThan(result[19].bollingerMiddle);
        expect(result[19].bollingerLower).toBeLessThan(result[19].bollingerMiddle);
        expect(result[19].volumeSma20).toBe(1095);
    });

    it('returns RSI and MACD only after their input history is sufficient', () => {
        const candles = Array.from({ length: 40 }, (_, index) => ({
            date: `2026-02-${String(index + 1).padStart(2, '0')}`,
            open: 50 + index,
            high: 51 + index,
            low: 49 + index,
            close: 50 + index,
            volume: 100,
        }));

        const result = withTechnicalIndicators(candles);

        expect(result[13].rsi14).toBeNull();
        expect(result[14].rsi14).toBe(100);
        expect(result[24].macd).toBeNull();
        expect(result[32].macdSignal).toBeNull();
        expect(result[33].macdSignal).not.toBeNull();
        expect(result[39].macdHistogram).not.toBeNull();
    });
});
