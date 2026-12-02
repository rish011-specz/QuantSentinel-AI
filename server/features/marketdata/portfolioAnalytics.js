// server/features/marketdata/portfolioAnalytics.js
// Builds portfolio value, daily P&L and risk metrics from your transactions and end-of-day prices.
// All-or-nothing: if ANY stock you have traded has no price history, nothing partial is shown.

import { INDICES } from '../../config/market.js';
import { calculatePosition } from '../../services/portfolioCalculator.js';
import { shiftDays } from './dates.js';
import { ensureHistory, getCandles, resolveInstrument } from './priceStore.js';
import {
    RISK_FREE_ANNUAL,
    TRADING_DAYS,
    alignedStockReturns,
    benchmarkReturns,
    buildPortfolioSeries,
    computeRiskContributions,
    computeRiskMetrics,
    forwardFill,
    returnsFromPoints,
} from './analytics.js';

const SOURCE = 'Upstox daily candles (end of day, not live)';
const MAX_HISTORY_DAYS = 3300;

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export async function buildPortfolioAnalytics({ db, fetchCandles, loadEquities, today }) {
    const transactions = db
        .prepare('SELECT id, stock_id, type, quantity, price, fees, trade_date FROM transactions ORDER BY trade_date, id')
        .all()
        .map((row) => ({ ...row }));

    if (transactions.length === 0) return { hasData: false, reason: 'You have no transactions yet.' };

    const stocks = db.prepare('SELECT * FROM stocks').all();
    const stockById = Object.fromEntries(stocks.map((stock) => [stock.id, stock]));
    const stockIds = [...new Set(transactions.map((tx) => tx.stock_id))];

    const firstDate = transactions[0].trade_date;
    const earliest = shiftDays(today, -MAX_HISTORY_DAYS);
    const fromDate = shiftDays(firstDate, -10) < earliest ? earliest : shiftDays(firstDate, -10);

    const closesByStock = {};
    const problems = [];
    for (const id of stockIds) {
        const stock = stockById[id];
        if (!stock) continue;
        if (stock.exchange !== 'NSE') {
            problems.push(`${stock.symbol}: only NSE stocks are supported for price history right now.`);
            continue;
        }
        try {
            const instrument = await resolveInstrument({ db, symbol: stock.symbol, loadEquities });
            if (!instrument) {
                problems.push(`${stock.symbol}: symbol not found in the NSE instrument list.`);
                continue;
            }
            await ensureHistory({ db, key: instrument.instrumentKey, fromDate, today, fetcher: fetchCandles });
            const candles = getCandles(db, instrument.instrumentKey, fromDate);
            if (candles.length === 0) {
                problems.push(`${stock.symbol}: no price history was returned.`);
                continue;
            }
            closesByStock[id] = new Map(candles.map((candle) => [candle.date, candle.close]));
        } catch (error) {
            problems.push(`${stock.symbol}: ${error.message}`);
        }
    }

    if (problems.length > 0) {
        const reason = problems.join(' ');
        return {
            hasData: true,
            source: SOURCE,
            series: { available: false, reason },
            lastSession: null,
            risk: { available: false, reason },
        };
    }

    // NIFTY 50 is the benchmark and also defines the trading calendar.
    const nifty = INDICES.find((index) => index.id === 'nifty50');
    let benchmarkCloses = null;
    try {
        await ensureHistory({ db, key: nifty.instrumentKey, fromDate, today, fetcher: fetchCandles });
        const candles = getCandles(db, nifty.instrumentKey, fromDate);
        if (candles.length > 0) benchmarkCloses = new Map(candles.map((candle) => [candle.date, candle.close]));
    } catch {
        benchmarkCloses = null;
    }

    const dateSet = benchmarkCloses
        ? new Set(benchmarkCloses.keys())
        : new Set(Object.values(closesByStock).flatMap((closes) => [...closes.keys()]));
    const dates = [...dateSet].filter((date) => date >= firstDate).sort();

    if (dates.length === 0) {
        const reason = 'No trading days with price data were found since your first transaction.';
        return { hasData: true, source: SOURCE, series: { available: false, reason }, lastSession: null, risk: { available: false, reason } };
    }

    const { points } = buildPortfolioSeries({ transactions, closesByStock, dates });

    const lastDate = dates[dates.length - 1];
    const lastPoint = points[points.length - 1];
    const lastSession =
        lastPoint && lastPoint.date === lastDate && lastPoint.dailyPnl !== null
            ? { date: lastPoint.date, pnl: lastPoint.dailyPnl, pnlPercent: round2(lastPoint.dailyReturn * 100) }
            : null;

    const metrics = computeRiskMetrics({
        portfolioReturns: returnsFromPoints(points),
        benchmarkReturns: benchmarkCloses ? benchmarkReturns(dates, benchmarkCloses) : [],
    });

    // Risk contribution: only stocks you hold now, weighted by their latest market value.
    const held = [];
    const closeAtById = {};
    let totalValue = 0;
    for (const id of stockIds) {
        const position = calculatePosition(transactions.filter((tx) => tx.stock_id === id));
        if (position.quantity <= 0) continue;
        const filled = forwardFill(dates, closesByStock[id]);
        const lastClose = filled[filled.length - 1];
        if (lastClose === null) continue;
        held.push({ id, value: position.quantity * lastClose });
        totalValue += position.quantity * lastClose;
        closeAtById[id] = filled;
    }

    let contributions;
    if (held.length === 0 || totalValue <= 0) {
        contributions = { available: false, reason: 'You hold no stocks right now.' };
    } else {
        const weights = Object.fromEntries(held.map((item) => [item.id, item.value / totalValue]));
        const aligned = alignedStockReturns({ dates, closeAtById, lastN: TRADING_DAYS });
        contributions = computeRiskContributions({ returnsByStock: aligned.returnsById, weights });
        if (contributions.available) {
            contributions.items = contributions.items.map((item) => ({
                ...item,
                symbol: stockById[item.id].symbol,
                exchange: stockById[item.id].exchange,
            }));
        }
    }

    return {
        hasData: true,
        source: SOURCE,
        asOf: lastDate,
        series: { available: true, points },
        lastSession,
        risk: {
            available: true,
            assumptions: {
                riskFreeAnnualPercent: round2(RISK_FREE_ANNUAL * 100),
                tradingDaysPerYear: TRADING_DAYS,
                note: 'Calculated from closing prices and your holdings at each previous close. Brokerage, taxes and dividends are ignored. The risk-free rate is an assumption.',
            },
            ...metrics,
            contributions,
        },
    };
}