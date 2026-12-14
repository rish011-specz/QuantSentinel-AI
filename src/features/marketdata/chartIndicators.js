const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const RANGE_DAYS = { '1D': 1, '1W': 7, '1M': 31, '3M': 93, '6M': 186, '1Y': 366 };

export function filterCandlesByRange(candles, range) {
    if (!Array.isArray(candles) || range === 'ALL' || !RANGE_DAYS[range] || candles.length === 0) {
        return candles || [];
    }
    if (range === '1D') return candles.slice(-1);
    const lastDate = new Date(`${candles[candles.length - 1].date}T00:00:00.000Z`);
    lastDate.setUTCDate(lastDate.getUTCDate() - RANGE_DAYS[range]);
    const from = lastDate.toISOString().slice(0, 10);
    return candles.filter((candle) => candle.date >= from);
}

function rollingMean(values, period) {
    return values.map((_, index) => (
        index + 1 < period ? null : mean(values.slice(index + 1 - period, index + 1))
    ));
}

function exponentialMean(values, period) {
    const output = values.map(() => null);
    if (values.length < period) return output;

    let average = mean(values.slice(0, period));
    output[period - 1] = average;
    const multiplier = 2 / (period + 1);
    for (let index = period; index < values.length; index += 1) {
        average = (values[index] - average) * multiplier + average;
        output[index] = average;
    }
    return output;
}

function relativeStrength(values, period = 14) {
    const output = values.map(() => null);
    if (values.length <= period) return output;

    let gains = 0;
    let losses = 0;
    for (let index = 1; index <= period; index += 1) {
        const change = values[index] - values[index - 1];
        gains += Math.max(change, 0);
        losses += Math.max(-change, 0);
    }

    let averageGain = gains / period;
    let averageLoss = losses / period;
    output[period] = averageLoss === 0
        ? (averageGain === 0 ? 50 : 100)
        : 100 - 100 / (1 + averageGain / averageLoss);

    for (let index = period + 1; index < values.length; index += 1) {
        const change = values[index] - values[index - 1];
        averageGain = (averageGain * (period - 1) + Math.max(change, 0)) / period;
        averageLoss = (averageLoss * (period - 1) + Math.max(-change, 0)) / period;
        output[index] = averageLoss === 0
            ? (averageGain === 0 ? 50 : 100)
            : 100 - 100 / (1 + averageGain / averageLoss);
    }
    return output;
}

function bollingerBands(values, period = 20, deviations = 2) {
    const middle = rollingMean(values, period);
    const upper = values.map(() => null);
    const lower = values.map(() => null);

    for (let index = period - 1; index < values.length; index += 1) {
        const window = values.slice(index + 1 - period, index + 1);
        const average = middle[index];
        const standardDeviation = Math.sqrt(mean(window.map((value) => (value - average) ** 2)));
        upper[index] = average + deviations * standardDeviation;
        lower[index] = average - deviations * standardDeviation;
    }
    return { middle, upper, lower };
}

export function withTechnicalIndicators(candles) {
    const closes = candles.map((candle) => Number(candle.close));
    const volumes = candles.map((candle) => Number(candle.volume) || 0);
    const sma20 = rollingMean(closes, 20);
    const ema20 = exponentialMean(closes, 20);
    const bands = bollingerBands(closes);
    const rsi14 = relativeStrength(closes);
    const ema12 = exponentialMean(closes, 12);
    const ema26 = exponentialMean(closes, 26);
    const macd = closes.map((_, index) => (
        ema12[index] === null || ema26[index] === null ? null : ema12[index] - ema26[index]
    ));
    const firstMacdIndex = macd.findIndex((value) => value !== null);
    const macdValues = macd.slice(firstMacdIndex).filter((value) => value !== null);
    const signalValues = exponentialMean(macdValues, 9);
    const macdSignal = macd.map(() => null);
    signalValues.forEach((value, index) => {
        macdSignal[firstMacdIndex + index] = value;
    });
    const volumeSma20 = rollingMean(volumes, 20);

    return candles.map((candle, index) => ({
        ...candle,
        sma20: sma20[index],
        ema20: ema20[index],
        bollingerMiddle: bands.middle[index],
        bollingerUpper: bands.upper[index],
        bollingerLower: bands.lower[index],
        rsi14: rsi14[index],
        macd: macd[index],
        macdSignal: macdSignal[index],
        macdHistogram: macd[index] === null || macdSignal[index] === null
            ? null
            : macd[index] - macdSignal[index],
        volumeSma20: volumeSma20[index],
    }));
}
