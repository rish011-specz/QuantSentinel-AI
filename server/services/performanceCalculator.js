// server/services/performanceCalculator.js
// Builds the performance timeline from TRANSACTIONS ONLY (no market prices).
//  - investedCapital = cost of the shares held on that date (weighted-average cost)
//  - realizedPnl     = cumulative profit/loss from sales up to that date
// Portfolio VALUE over time is NOT calculated, because that needs historical prices.

import { calculatePosition } from './portfolioCalculator.js';

export const RANGES = ['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL'];

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

// Moves a YYYY-MM-DD date back by the range. Month-based ranges clamp to the last day of the
// target month (for example 31 Mar minus 1 month is 28 Feb).
export function shiftDate(dateStr, range) {
    const [year, month, day] = dateStr.split('-').map(Number);

    if (range === '1D' || range === '1W') {
        const date = new Date(Date.UTC(year, month - 1, day));
        date.setUTCDate(date.getUTCDate() - (range === '1D' ? 1 : 7));
        return date.toISOString().slice(0, 10);
    }

    const months = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 }[range];
    if (!months) throw new Error(`Unknown range: ${range}`);

    const total = year * 12 + (month - 1) - months;
    const newYear = Math.floor(total / 12);
    const newMonth = total % 12;
    const lastDay = new Date(Date.UTC(newYear, newMonth + 1, 0)).getUTCDate();
    const date = new Date(Date.UTC(newYear, newMonth, Math.min(day, lastDay)));
    return date.toISOString().slice(0, 10);
}

function stateAt(byStock, dateStr) {
    let investedCapital = 0;
    let realizedPnl = 0;

    for (const list of byStock.values()) {
        const upToDate = list.filter((tx) => tx.trade_date <= dateStr);
        if (upToDate.length === 0) continue;
        const position = calculatePosition(upToDate);
        investedCapital += position.totalCost;
        realizedPnl += position.realizedPnl;
    }

    return {
        date: dateStr,
        investedCapital: round2(investedCapital),
        realizedPnl: round2(realizedPnl),
    };
}

function buildMonthly(transactions) {
    const months = new Map();

    for (const tx of transactions) {
        const month = tx.trade_date.slice(0, 7);
        if (!months.has(month)) {
            months.set(month, { month, buyCount: 0, sellCount: 0, bought: 0, sold: 0 });
        }
        const entry = months.get(month);
        if (tx.type === 'BUY') {
            entry.buyCount += 1;
            entry.bought += tx.quantity * tx.price + tx.fees;
        } else {
            entry.sellCount += 1;
            entry.sold += tx.quantity * tx.price - tx.fees;
        }
    }

    return [...months.values()]
        .sort((a, b) => (a.month < b.month ? -1 : 1))
        .map((entry) => ({ ...entry, bought: round2(entry.bought), sold: round2(entry.sold) }));
}

// transactions: rows with id, stock_id, type, quantity, price, fees, trade_date (YYYY-MM-DD)
// range: one of RANGES. today: YYYY-MM-DD.
export function buildPerformance(transactions, range, today) {
    if (!RANGES.includes(range)) {
        throw new Error(`Unknown range: ${range}`);
    }

    if (transactions.length === 0) {
        return { hasData: false, range, points: [], summary: null, monthly: [] };
    }

    const byStock = new Map();
    for (const tx of transactions) {
        if (!byStock.has(tx.stock_id)) byStock.set(tx.stock_id, []);
        byStock.get(tx.stock_id).push(tx);
    }

    const allDates = [...new Set(transactions.map((tx) => tx.trade_date))].sort();
    const firstDate = allDates[0];
    const lastDate = allDates[allDates.length - 1];

    const to = today > lastDate ? today : lastDate;
    let from = range === 'ALL' ? firstDate : shiftDate(today, range);
    if (from < firstDate) from = firstDate; // nothing exists before your first transaction
    if (from > to) from = to;

    const dateSet = new Set([from, to]);
    for (const date of allDates) {
        if (date > from && date < to) dateSet.add(date);
    }

    const points = [...dateSet].sort().map((date) => stateAt(byStock, date));
    const start = points[0];
    const end = points[points.length - 1];

    return {
        hasData: true,
        range,
        points,
        summary: {
            from,
            to,
            startInvestedCapital: start.investedCapital,
            endInvestedCapital: end.investedCapital,
            investedChange: round2(end.investedCapital - start.investedCapital),
            realizedInRange: round2(end.realizedPnl - start.realizedPnl),
        },
        monthly: buildMonthly(transactions),
    };
}