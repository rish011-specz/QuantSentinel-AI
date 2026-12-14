// src/features/screener/filters.js
// Pure filtering for the Screener table. A stock missing the data for an ACTIVE filter is left out.

export const DEFAULT_FILTERS = {
    text: '',
    period: '3M',
    minPrice: null,
    maxPrice: null,
    minChange: null,
    maxChange: null,
    minReturn: null,
    maxReturn: null,
    withinHighPercent: null,
    aboveSma50: false,
    aboveSma200: false,
    rsiMin: null,
    rsiMax: null,
    minAvgVolume: null,
    minVolumeRatio: null,
};

export const PRESETS = [
    { id: 'momentum', label: 'Strong 3-month momentum', filters: { period: '3M', minReturn: 10, aboveSma50: true, aboveSma200: true } },
    { id: 'nearHigh', label: 'Within 5% of available high', filters: { withinHighPercent: 5 } },
    { id: 'oversold', label: 'RSI below 30 (oversold)', filters: { rsiMax: 30 } },
    { id: 'volume', label: 'Volume at least 2x average', filters: { minVolumeRatio: 2 } },
];

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

// rows: [{ symbol, name, metrics }]
export function applyFilters(rows, filters) {
    const f = { ...DEFAULT_FILTERS, ...filters };
    const text = (f.text ?? '').trim().toLowerCase();

    return rows.filter((row) => {
        const m = row.metrics;
        if (!m) return false;
        if (text && !(row.symbol.toLowerCase().includes(text) || (row.name ?? '').toLowerCase().includes(text))) return false;

        if (isNumber(f.minPrice) || isNumber(f.maxPrice)) {
            if (!isNumber(m.lastClose)) return false;
            if (isNumber(f.minPrice) && m.lastClose < f.minPrice) return false;
            if (isNumber(f.maxPrice) && m.lastClose > f.maxPrice) return false;
        }
        if (isNumber(f.minChange) || isNumber(f.maxChange)) {
            if (!isNumber(m.changePercent)) return false;
            if (isNumber(f.minChange) && m.changePercent < f.minChange) return false;
            if (isNumber(f.maxChange) && m.changePercent > f.maxChange) return false;
        }
        if (isNumber(f.minReturn) || isNumber(f.maxReturn)) {
            const value = m[`ret${f.period}`];
            if (!isNumber(value)) return false;
            if (isNumber(f.minReturn) && value < f.minReturn) return false;
            if (isNumber(f.maxReturn) && value > f.maxReturn) return false;
        }
        if (isNumber(f.withinHighPercent)) {
            if (!isNumber(m.fromHighPercent) || m.fromHighPercent < -f.withinHighPercent) return false;
        }
        if (f.aboveSma50 === true && m.aboveSma50 !== true) return false;
        if (f.aboveSma200 === true && m.aboveSma200 !== true) return false;
        if (isNumber(f.rsiMin) && (!isNumber(m.rsi14) || m.rsi14 < f.rsiMin)) return false;
        if (isNumber(f.rsiMax) && (!isNumber(m.rsi14) || m.rsi14 > f.rsiMax)) return false;
        if (isNumber(f.minAvgVolume) && (!isNumber(m.avgVolume20) || m.avgVolume20 < f.minAvgVolume)) return false;
        if (isNumber(f.minVolumeRatio) && (!isNumber(m.volumeRatio) || m.volumeRatio < f.minVolumeRatio)) return false;
        return true;
    });
}