// server/features/marketdata/analytics.js
// Pure maths for portfolio series and risk metrics. Uses only closing prices and your transactions.
// Method: each day's portfolio return = (price change on the shares you held at the PREVIOUS close)
// divided by their value at that close. Buying or selling therefore never distorts the return.
// Ignores brokerage, taxes and dividends.

export const TRADING_DAYS = 252;
export const RISK_FREE_ANNUAL = 0.065; // an ASSUMPTION, shown to the user

const round = (value, decimals) => {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
};

export function mean(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function sampleCovariance(a, b) {
    const meanA = mean(a);
    const meanB = mean(b);
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) sum += (a[i] - meanA) * (b[i] - meanB);
    return sum / (a.length - 1);
}

export function sampleStdev(values) {
    return Math.sqrt(sampleCovariance(values, values));
}

// Last known close on each date (null before the first price).
export function forwardFill(dates, closes) {
    let last = null;
    return dates.map((date) => {
        if (closes.has(date)) last = closes.get(date);
        return last;
    });
}

const byDate = (a, b) =>
    a.trade_date < b.trade_date ? -1 : a.trade_date > b.trade_date ? 1 : (a.id ?? 0) - (b.id ?? 0);

// transactions: { id, stock_id, type, quantity, trade_date }; closesByStock: { stockId: Map(date -> close) }
// dates: sorted trading dates.
export function buildPortfolioSeries({ transactions, closesByStock, dates }) {
    const stockIds = [...new Set(transactions.map((tx) => tx.stock_id))];
    const closeAt = {};
    const qtyAt = {};

    for (const id of stockIds) {
        closeAt[id] = forwardFill(dates, closesByStock[id] ?? new Map());
        const txs = transactions.filter((tx) => tx.stock_id === id).sort(byDate);
        qtyAt[id] = [];
        let quantity = 0;
        let next = 0;
        for (const date of dates) {
            while (next < txs.length && txs[next].trade_date <= date) {
                quantity += txs[next].type === 'BUY' ? txs[next].quantity : -txs[next].quantity;
                next += 1;
            }
            qtyAt[id].push(Math.abs(quantity) < 1e-9 ? 0 : quantity);
        }
    }

    // Market value at index i; null if a held stock has no price yet.
    const marketValueAt = (i) => {
        let value = 0;
        for (const id of stockIds) {
            const quantity = qtyAt[id][i];
            if (quantity > 0) {
                const close = closeAt[id][i];
                if (close === null) return null;
                value += quantity * close;
            }
        }
        return value;
    };

    const points = [];
    let cumulative = 1;
    for (let i = 0; i < dates.length; i += 1) {
        const value = marketValueAt(i);
        let dailyPnl = null;
        let dailyReturn = null;

        if (i > 0) {
            const previousValue = marketValueAt(i - 1);
            if (previousValue !== null && previousValue > 0) {
                let pnl = 0;
                let complete = true;
                for (const id of stockIds) {
                    const quantity = qtyAt[id][i - 1];
                    if (quantity > 0) {
                        const before = closeAt[id][i - 1];
                        const after = closeAt[id][i];
                        if (before === null || after === null) {
                            complete = false;
                            break;
                        }
                        pnl += quantity * (after - before);
                    }
                }
                if (complete) {
                    dailyPnl = pnl;
                    dailyReturn = pnl / previousValue;
                    cumulative *= 1 + dailyReturn;
                }
            }
        }

        if ((value === null || value <= 0) && dailyPnl === null) continue; // nothing held yet

        points.push({
            date: dates[i],
            value: value === null ? null : round(value, 2),
            dailyPnl: dailyPnl === null ? null : round(dailyPnl, 2),
            dailyReturn,
            cumReturn: cumulative - 1,
        });
    }
    return { points };
}

export function returnsFromPoints(points) {
    return points.filter((p) => p.dailyReturn !== null).map((p) => ({ date: p.date, r: p.dailyReturn }));
}

export function benchmarkReturns(dates, closes) {
    const filled = forwardFill(dates, closes);
    const out = [];
    for (let i = 1; i < dates.length; i += 1) {
        if (filled[i] !== null && filled[i - 1] !== null) out.push({ date: dates[i], r: filled[i] / filled[i - 1] - 1 });
    }
    return out;
}

// portfolioReturns / benchmarkReturns: arrays of { date, r }
export function computeRiskMetrics({
    portfolioReturns,
    benchmarkReturns: benchmark,
    minObs = 30,
    riskFreeAnnual = RISK_FREE_ANNUAL,
}) {
    const n = portfolioReturns.length;
    const unavailable = (reason) => ({ available: false, reason });
    const tooFew = `Needs at least ${minObs} trading days of history. You have ${n}.`;

    const result = {
        observations: n,
        volatility: unavailable(tooFew),
        sharpe: unavailable(tooFew),
        maxDrawdown: unavailable(tooFew),
        beta: unavailable(tooFew),
    };
    if (n < minObs) return result;

    const returns = portfolioReturns.map((item) => item.r);
    const stdev = sampleStdev(returns);
    const volatility = stdev * Math.sqrt(TRADING_DAYS);
    result.volatility = { available: true, annualPercent: round(volatility * 100, 2) };

    result.sharpe =
        stdev > 0
            ? {
                available: true,
                value: round((mean(returns) * TRADING_DAYS - riskFreeAnnual) / volatility, 2),
                assumedRiskFreePercent: round(riskFreeAnnual * 100, 2),
            }
            : unavailable('Your returns did not vary, so the Sharpe ratio is undefined.');

    let equity = 1;
    let peak = 1;
    let peakDate = portfolioReturns[0].date;
    let worst = 0;
    let worstPeakDate = peakDate;
    let worstTroughDate = peakDate;
    for (const { date, r } of portfolioReturns) {
        equity *= 1 + r;
        if (equity > peak) {
            peak = equity;
            peakDate = date;
        }
        const drawdown = equity / peak - 1;
        if (drawdown < worst) {
            worst = drawdown;
            worstPeakDate = peakDate;
            worstTroughDate = date;
        }
    }
    result.maxDrawdown = {
        available: true,
        percent: round(worst * 100, 2),
        peakDate: worstPeakDate,
        troughDate: worstTroughDate,
    };

    const benchmarkByDate = new Map(benchmark.map((item) => [item.date, item.r]));
    const pairs = portfolioReturns
        .filter((item) => benchmarkByDate.has(item.date))
        .map((item) => [item.r, benchmarkByDate.get(item.date)]);

    if (pairs.length < minObs) {
        result.beta = unavailable(
            benchmark.length === 0
                ? 'NIFTY 50 history is not available right now.'
                : `Needs at least ${minObs} days that overlap with NIFTY 50. You have ${pairs.length}.`
        );
    } else {
        const p = pairs.map((pair) => pair[0]);
        const b = pairs.map((pair) => pair[1]);
        const benchmarkVariance = sampleCovariance(b, b);
        result.beta =
            benchmarkVariance > 0
                ? { available: true, value: round(sampleCovariance(p, b) / benchmarkVariance, 2), observations: pairs.length }
                : unavailable('NIFTY 50 did not move in this period, so beta is undefined.');
    }
    return result;
}

// closeAtById: { stockId: forward-filled closes aligned with dates }. Uses days when ALL stocks have prices.
export function alignedStockReturns({ dates, closeAtById, lastN = TRADING_DAYS }) {
    const ids = Object.keys(closeAtById);
    const returnsById = Object.fromEntries(ids.map((id) => [id, []]));
    const used = [];

    for (let i = 1; i < dates.length; i += 1) {
        if (ids.every((id) => closeAtById[id][i] !== null && closeAtById[id][i - 1] !== null)) {
            for (const id of ids) returnsById[id].push(closeAtById[id][i] / closeAtById[id][i - 1] - 1);
            used.push(dates[i]);
        }
    }

    const start = Math.max(0, used.length - lastN);
    for (const id of ids) returnsById[id] = returnsById[id].slice(start);
    return { dates: used.slice(start), returnsById };
}

// Share of total portfolio variance contributed by each stock (percentages add up to 100).
export function computeRiskContributions({ returnsByStock, weights, minObs = 30 }) {
    const ids = Object.keys(returnsByStock);
    const n = ids.length > 0 ? returnsByStock[ids[0]].length : 0;
    if (ids.length === 0 || n < minObs) {
        return {
            available: false,
            reason: `Needs at least ${minObs} trading days of history for all your holdings. You have ${n}.`,
        };
    }

    const w = ids.map((id) => weights[id]);
    const covariance = ids.map((a) => ids.map((b) => sampleCovariance(returnsByStock[a], returnsByStock[b])));
    const covTimesW = ids.map((_, i) => covariance[i].reduce((sum, c, j) => sum + c * w[j], 0));
    const variance = w.reduce((sum, weight, i) => sum + weight * covTimesW[i], 0);

    if (!(variance > 0)) return { available: false, reason: 'Your holdings did not move in this period.' };

    return {
        available: true,
        observations: n,
        items: ids.map((id, i) => ({ id: Number(id), percent: round(((w[i] * covTimesW[i]) / variance) * 100, 2) })),
    };
}