'use strict';
/**
 * QuantSentinel-AI : Backtesting engine (Step 1)
 *
 * Replays a trading signal over historical end-of-day candles and reports
 * what would have happened. Educational use only. Not investment advice.
 *
 * Honest-testing rules built in:
 *  1. NO LOOK-AHEAD: the signal for day i only sees candles 0..i.
 *  2. A signal made at the close of day i is executed at the OPEN of day i+1.
 *  3. A 0.1% fee is charged on every buy and every sell (same as Practice Trading).
 *  4. Long-only, one position at a time, all-in.
 *
 * Candle format: { date, open, high, low, close, volume }, oldest first.
 * Signal function: (candlesUpToToday) => 'BUY' | 'SELL' | 'HOLD'
 */

// ---------- small indicator helpers (used by the built-in demo signal) ----------
function sma(candles, period) {
    if (candles.length < period) return null;
    let sum = 0;
    for (let i = candles.length - period; i < candles.length; i++) sum += candles[i].close;
    return sum / period;
}

/**
 * Built-in demo signal: SMA(20) / SMA(50) crossover.
 * BUY when SMA20 crosses above SMA50, SELL when it crosses below.
 * Replace it with YOUR signal function (see README notes in the chat).
 */
function smaCrossSignal(candles) {
    const fastNow = sma(candles, 20);
    const slowNow = sma(candles, 50);
    const prev = candles.slice(0, -1);
    const fastPrev = sma(prev, 20);
    const slowPrev = sma(prev, 50);
    if ([fastNow, slowNow, fastPrev, slowPrev].some((v) => v === null)) return 'HOLD';
    if (fastPrev <= slowPrev && fastNow > slowNow) return 'BUY';
    if (fastPrev >= slowPrev && fastNow < slowNow) return 'SELL';
    return 'HOLD';
}

// ---------- Upstox candle normaliser ----------
/**
 * Upstox historical candles come as rows:
 *   [timestamp, open, high, low, close, volume, openInterest]
 * usually NEWEST FIRST. This converts them to our format, oldest first.
 * If your data is already objects, they are just sorted by date.
 */
function fromUpstoxCandles(rows) {
    const out = rows.map((r) =>
        Array.isArray(r)
            ? { date: String(r[0]).slice(0, 10), open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] }
            : { ...r }
    );
    out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return out;
}

// ---------- metrics ----------
function mean(a) {
    return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}
function stdev(a) {
    if (a.length < 2) return 0;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}
function maxDrawdown(equity) {
    let peak = -Infinity;
    let worst = 0;
    for (const e of equity) {
        if (e > peak) peak = e;
        const dd = peak > 0 ? (e - peak) / peak : 0;
        if (dd < worst) worst = dd;
    }
    return worst; // negative number, e.g. -0.18 = -18%
}

// ---------- the engine ----------
function runBacktest(candles, opts = {}) {
    const {
        signalFn = smaCrossSignal,
        initialCapital = 100000,
        feeRate = 0.001, // 0.1% per side
        warmup = 50, // candles needed before the first signal
        riskFreeRate = 0, // annual, for Sharpe (0.065 = 6.5%)
        tradingDays = 252,
    } = opts;

    if (!Array.isArray(candles) || candles.length < warmup + 2) {
        throw new Error(`Need at least ${warmup + 2} candles, got ${candles ? candles.length : 0}`);
    }

    let cash = initialCapital;
    let shares = 0;
    let entry = null;
    let pending = null; // decision made yesterday, executed at today's open
    const trades = [];
    const equityCurve = [];

    const closePosition = (date, price, forced) => {
        const gross = shares * price;
        const fee = gross * feeRate;
        cash += gross - fee;
        const cost = entry.qty * entry.price + entry.fee;
        const pnl = gross - fee - cost;
        trades.push({
            entryDate: entry.date,
            exitDate: date,
            entryPrice: entry.price,
            exitPrice: price,
            qty: shares,
            pnl,
            returnPct: pnl / cost,
            forcedExit: !!forced,
        });
        shares = 0;
        entry = null;
    };

    for (let i = 0; i < candles.length; i++) {
        const c = candles[i];

        // 1) execute yesterday's decision at today's OPEN
        if (pending === 'BUY' && shares === 0) {
            const qty = Math.floor(cash / (c.open * (1 + feeRate)));
            if (qty > 0) {
                const fee = qty * c.open * feeRate;
                cash -= qty * c.open + fee;
                shares = qty;
                entry = { date: c.date, price: c.open, qty, fee };
            }
        } else if (pending === 'SELL' && shares > 0) {
            closePosition(c.date, c.open, false);
        }
        pending = null;

        // 2) end of day: record equity
        equityCurve.push({ date: c.date, equity: cash + shares * c.close });

        // 3) end of day: decide for tomorrow (signal only sees candles 0..i)
        if (i >= warmup - 1 && i < candles.length - 1) {
            const s = signalFn(candles.slice(0, i + 1));
            if (s === 'BUY' || s === 'SELL') pending = s;
        }
    }

    // close any open position at the last close so the stats are complete
    if (shares > 0) {
        const last = candles[candles.length - 1];
        closePosition(last.date, last.close, true);
        equityCurve[equityCurve.length - 1].equity = cash;
    }

    // ---------- results ----------
    const startIdx = warmup - 1;
    const eq = equityCurve.slice(startIdx).map((p) => p.equity);
    const dailyReturns = [];
    for (let i = 1; i < eq.length; i++) dailyReturns.push(eq[i] / eq[i - 1] - 1);

    const finalEquity = eq[eq.length - 1];
    const totalReturn = finalEquity / initialCapital - 1;
    const years = Math.max(dailyReturns.length / tradingDays, 1e-9);
    const cagr = Math.pow(finalEquity / initialCapital, 1 / years) - 1;

    const sd = stdev(dailyReturns);
    const sharpe = sd > 0 ? ((mean(dailyReturns) - riskFreeRate / tradingDays) / sd) * Math.sqrt(tradingDays) : 0;

    const wins = trades.filter((t) => t.pnl > 0);
    const losses = trades.filter((t) => t.pnl <= 0);
    const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));

    // buy-and-hold benchmark over the same period (no fees, for comparison)
    const bhStart = candles[startIdx].close;
    const bhEnd = candles[candles.length - 1].close;

    const bhCloses = candles.slice(startIdx).map((c) => c.close);
    const buyAndHoldMaxDrawdown = maxDrawdown(bhCloses);


    return {
        period: { from: candles[startIdx].date, to: candles[candles.length - 1].date, days: eq.length },
        initialCapital,
        finalEquity,
        totalReturn,
        cagr,
        sharpe,
        maxDrawdown: maxDrawdown(eq),
        trades: trades.length,
        winRate: trades.length ? wins.length / trades.length : 0,
        avgTradeReturn: trades.length ? mean(trades.map((t) => t.returnPct)) : 0,
        profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
        buyAndHoldReturn: bhEnd / bhStart - 1,
        buyAndHoldMaxDrawdown,
        tradeList: trades,
        equityCurve,
    };
}

function formatReport(r) {
    const pct = (x) => (x * 100).toFixed(2) + '%';
    return [
        `Period            : ${r.period.from} to ${r.period.to} (${r.period.days} days)`,
        `Final equity      : ${r.finalEquity.toFixed(2)} (start ${r.initialCapital})`,
        `Total return      : ${pct(r.totalReturn)}`,
        `Buy & hold return : ${pct(r.buyAndHoldReturn)}`,
        `Buy & hold max DD : ${pct(r.buyAndHoldMaxDrawdown)}`,
        `CAGR              : ${pct(r.cagr)}`,
        `Sharpe ratio      : ${r.sharpe.toFixed(2)}`,
        `Max drawdown      : ${pct(r.maxDrawdown)}`,
        `Trades            : ${r.trades}`,
        `Win rate          : ${pct(r.winRate)}`,
        `Avg trade return  : ${pct(r.avgTradeReturn)}`,
        `Profit factor     : ${Number.isFinite(r.profitFactor) ? r.profitFactor.toFixed(2) : 'n/a'}`,
    ].join('\n');
}

module.exports = { runBacktest, formatReport, fromUpstoxCandles, smaCrossSignal, sma };