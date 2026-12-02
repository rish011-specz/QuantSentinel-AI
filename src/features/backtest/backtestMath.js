// src/features/backtest/backtestMath.js
// Formatting and small calculations for the Backtest V2 page. A missing value is always shown as an em dash.
// Nothing here estimates or replaces a metric that is missing from the results file.

export const GREEN = '#00c853';
export const RED = '#ff3d5a';

export const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

// value is a fraction: 0.123 means 12.3%
export function pct(value, digits = 1, signed = false) {
    if (!isNumber(value)) return '—';
    return `${signed && value > 0 ? '+' : ''}${(value * 100).toFixed(digits)}%`;
}

export function num(value, digits = 2) {
    return isNumber(value) ? value.toFixed(digits) : '—';
}

// The engine stores 99 for "no losing trade", so 99 or more is shown as 99+.
export function profitFactor(value) {
    if (!isNumber(value)) return '—';
    return value >= 99 ? '99+' : value.toFixed(2);
}

export function pValue(value) {
    if (!isNumber(value)) return '—';
    return value < 0.001 ? '<0.001' : value.toFixed(3);
}

export function ratio(count, total) {
    return isNumber(count) && isNumber(total) ? `${count} / ${total}` : '—';
}

export function ppDiff(a, b) {
    return isNumber(a) && isNumber(b) ? a - b : null;
}

export function tone(value) {
    if (!isNumber(value) || value === 0) return undefined;
    return value > 0 ? GREEN : RED;
}

export function stockSymbols(results) {
    const used = results?.meta?.stocksUsed;
    if (Array.isArray(used) && used.length > 0) return used.filter((symbol) => typeof symbol === 'string');
    const first = results?.strategies?.[0]?.perStock?.test;
    return Array.isArray(first) ? first.map((entry) => entry?.symbol).filter(Boolean) : [];
}

// entries: perStock rows { symbol, strategy, buyAndHold }. Rows without both returns are left out.
export function stockDifferences(entries) {
    if (!Array.isArray(entries)) return [];
    return entries
        .filter((entry) => isNumber(entry?.strategy?.totalReturn) && isNumber(entry?.buyAndHold?.totalReturn))
        .map((entry) => ({
            symbol: entry.symbol,
            strategy: entry.strategy.totalReturn,
            buyAndHold: entry.buyAndHold.totalReturn,
            difference: entry.strategy.totalReturn - entry.buyAndHold.totalReturn,
        }))
        .sort((a, b) => b.difference - a.difference);
}

export function beatCount(differences) {
    return { beat: differences.filter((row) => row.difference > 0).length, total: differences.length };
}

// Drawdown in percent from the stored equity values. 0 means a new high.
export function drawdownPercent(values) {
    let peak = -Infinity;
    return values.map((value) => {
        if (!isNumber(value) || value <= 0) return null;
        if (value > peak) peak = value;
        return Math.round((value / peak - 1) * 10000) / 100;
    });
}

export function equityRows(series) {
    return series.dates.map((date, i) => ({
        date,
        strategy: series.strategyEquity[i],
        buyAndHold: series.buyAndHoldEquity[i],
    }));
}

export function drawdownRows(series) {
    const strategy = drawdownPercent(series.strategyEquity);
    const buyAndHold = drawdownPercent(series.buyAndHoldEquity);
    return series.dates.map((date, i) => ({ date, strategy: strategy[i], buyAndHold: buyAndHold[i] }));
}