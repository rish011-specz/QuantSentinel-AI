// src/features/analytics/analyticsMath.js
// Pure maths for the Analytics page: portfolio vs NIFTY 50, monthly returns and daily statistics.
// Inputs: portfolio points [{ date, cumReturn, dailyReturn, dailyPnl }] and benchmark candles [{ date, close }]
// (both ascending by date).

export const PERIOD_DAYS = { '1M': 30, '3M': 91, '6M': 182, '1Y': 365 };

const round = (value, decimals) => {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
};

function shiftDate(dateStr, days) {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

export function closeOnOrBefore(candles, date) {
    let found = null;
    for (const candle of candles) {
        if (candle.date <= date) found = candle;
        else break;
    }
    return found ? found.close : null;
}

// Starting point of a period. If your history is shorter than the period, it starts at your first record.
function baseFor(points, period) {
    const first = points[0];
    if (period === 'ALL') return { point: first, truncated: false };
    if (!Object.hasOwn(PERIOD_DAYS, period)) throw new Error(`Unknown period: ${period}`);

    const cutoff = shiftDate(points[points.length - 1].date, -PERIOD_DAYS[period]);
    let base = null;
    for (const point of points) {
        if (point.date <= cutoff) base = point;
        else break;
    }
    return base ? { point: base, truncated: false } : { point: first, truncated: true };
}

export function comparePeriod({ points, candles, period }) {
    if (points.length < 2) return null;
    const { point: base, truncated } = baseFor(points, period);
    const last = points[points.length - 1];

    const portfolioRaw = ((1 + last.cumReturn) / (1 + base.cumReturn) - 1) * 100;

    const baseClose = closeOnOrBefore(candles, base.date);
    const endClose = closeOnOrBefore(candles, last.date);
    const benchmarkRaw = baseClose !== null && endClose !== null ? (endClose / baseClose - 1) * 100 : null;

    return {
        from: base.date,
        to: last.date,
        truncated,
        portfolioPercent: round(portfolioRaw, 2),
        benchmarkPercent: benchmarkRaw === null ? null : round(benchmarkRaw, 2),
        excessPercent: benchmarkRaw === null ? null : round(portfolioRaw - benchmarkRaw, 2),
    };
}

// Both lines start at 0% on the same day, so they are directly comparable.
export function chartSeries({ points, candles, period }) {
    if (points.length < 2) return [];
    const { point: base } = baseFor(points, period);
    const baseClose = closeOnOrBefore(candles, base.date);

    return points
        .filter((point) => point.date >= base.date)
        .map((point) => {
            const close = closeOnOrBefore(candles, point.date);
            return {
                date: point.date,
                portfolio: round(((1 + point.cumReturn) / (1 + base.cumReturn) - 1) * 100, 2),
                benchmark: baseClose !== null && close !== null ? round((close / baseClose - 1) * 100, 2) : null,
            };
        });
}

export function monthlyReturns(points, candles) {
    if (points.length < 2) return [];

    const groups = [];
    points.forEach((point, index) => {
        const month = point.date.slice(0, 7);
        const group = groups[groups.length - 1];
        if (group && group.month === month) group.lastIndex = index;
        else groups.push({ month, lastIndex: index });
    });

    const rows = [];
    groups.forEach((group, groupIndex) => {
        const end = points[group.lastIndex];
        const base = groupIndex === 0 ? points[0] : points[groups[groupIndex - 1].lastIndex];
        if (base.date === end.date) return;

        const portfolio = ((1 + end.cumReturn) / (1 + base.cumReturn) - 1) * 100;
        const endClose = closeOnOrBefore(candles, end.date);
        const baseClose = closeOnOrBefore(candles, base.date);
        rows.push({
            month: group.month,
            portfolio: round(portfolio, 2),
            benchmark: endClose !== null && baseClose !== null ? round((endClose / baseClose - 1) * 100, 2) : null,
            partial: groupIndex === 0 || groupIndex === groups.length - 1,
        });
    });
    return rows;
}

export function dailyStats(points) {
    const days = points.filter((point) => point.dailyReturn !== null && point.dailyReturn !== undefined);
    if (days.length === 0) return null;

    let best = days[0];
    let worst = days[0];
    let positive = 0;
    for (const day of days) {
        if (day.dailyReturn > best.dailyReturn) best = day;
        if (day.dailyReturn < worst.dailyReturn) worst = day;
        if (day.dailyReturn > 0) positive += 1;
    }

    const summarise = (day) => ({
        date: day.date,
        returnPercent: round(day.dailyReturn * 100, 2),
        pnl: day.dailyPnl,
    });
    return {
        best: summarise(best),
        worst: summarise(worst),
        totalDays: days.length,
        positiveDays: positive,
        winRatePercent: round((positive / days.length) * 100, 1),
    };
}