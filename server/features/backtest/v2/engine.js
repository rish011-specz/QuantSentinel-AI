// server/features/backtest/v2/engine.js
// Daily execution engine + metrics.
//
// Execution rules (same for every strategy AND for buy-and-hold):
//  - A decision is made at the CLOSE of day i using data up to day i only.
//  - It is filled at the OPEN of day i+1, with slippage and a fee.
//  - Stops are checked inside the day using that day's low. A gap below the stop fills at the open.
//  - Trailing stops only ratchet up, and are updated at the close (used from the next day).
//  - After a stop-out, no re-entry for `cooldown` days (prevents instant churn).
//  - Whatever is still open on the last day is sold at that close (also with fee + slippage).
//  - Idle cash earns 0%.
//
// Strategy object: { entry(i)->bool, exit(i)->bool, atr:array|null, stopAtr:number|null,
//                    trailAtr:number|null, maxHold:number|null }

const DAY = 86400000;
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);

export function runSegment(candles, strat, segStart, segEnd, cfg = {}) {
    const { capital = 100000, fee = 0.001, slip = 0.0005, riskPct = null, cooldown = 3 } = cfg;
    let cash = capital, shares = 0, entry = null, pending = null;
    let lastStopDay = -1e9, inMarket = 0;
    const trades = [], equity = [];

    const sell = (i, price, reason) => {
        const gross = shares * price;
        const f = gross * fee;
        cash += gross - f;
        const cost = entry.qty * entry.price + entry.fee;
        const pnl = gross - f - cost;
        trades.push({
            entryDate: entry.date, exitDate: candles[i].date,
            entryPrice: entry.price, exitPrice: price, qty: shares,
            pnl, returnPct: pnl / cost, days: daysBetween(entry.date, candles[i].date), reason,
        });
        shares = 0;
        entry = null;
    };

    for (let i = segStart; i <= segEnd; i++) {
        const c = candles[i];

        // 1) fill yesterday's decision at today's open
        if (pending === 'BUY' && shares === 0) {
            const fill = c.open * (1 + slip);
            const a = strat.atr ? strat.atr[i - 1] : null;
            const stopDist = strat.stopAtr && a ? strat.stopAtr * a : null;
            let qty = Math.floor(cash / (fill * (1 + fee)));
            if (riskPct && stopDist) qty = Math.min(qty, Math.floor((riskPct * cash) / stopDist));
            if (qty > 0) {
                const f = qty * fill * fee;
                cash -= qty * fill + f;
                shares = qty;
                entry = {
                    i, date: c.date, price: fill, fee: f, qty, high: c.open,
                    stop: stopDist ? fill - stopDist : null,
                };
            }
        } else if (pending === 'SELL' && shares > 0) {
            sell(i, c.open * (1 - slip), 'signal');
        }
        pending = null;

        // 2) stop check inside the day
        if (shares > 0 && entry.stop !== null) {
            if (c.open <= entry.stop) { sell(i, c.open * (1 - slip), 'stop-gap'); lastStopDay = i; }
            else if (c.low <= entry.stop) { sell(i, entry.stop * (1 - slip), 'stop'); lastStopDay = i; }
        }

        // 3) end of day bookkeeping
        if (shares > 0) inMarket++;
        equity.push({ date: c.date, equity: cash + shares * c.close });

        if (shares > 0) {
            entry.high = Math.max(entry.high, c.close);
            const a = strat.atr ? strat.atr[i] : null;
            if (strat.trailAtr && a) {
                const t = entry.high - strat.trailAtr * a;
                entry.stop = entry.stop === null ? t : Math.max(entry.stop, t);
            }
        }

        // 4) decisions for tomorrow (information up to today only)
        if (i < segEnd) {
            if (shares > 0) {
                const timeUp = strat.maxHold && i - entry.i >= strat.maxHold;
                if (timeUp || strat.exit(i)) pending = 'SELL';
            } else if (i - lastStopDay > cooldown && strat.entry(i)) {
                pending = 'BUY';
            }
        }
    }

    if (shares > 0) {
        sell(segEnd, candles[segEnd].close * (1 - slip), 'end');
        equity[equity.length - 1].equity = cash;
    }

    return { ...computeMetrics(equity, trades, inMarket, capital), trades, equity };
}

export const buyAndHold = () => ({ entry: () => true, exit: () => false, atr: null, stopAtr: null, trailAtr: null, maxHold: null });

// ---------------- metrics ----------------
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const stdev = (a) => {
    if (a.length < 2) return 0;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};

export function maxDrawdownOf(values) {
    let peak = -Infinity, worst = 0;
    for (const v of values) {
        if (v > peak) peak = v;
        const dd = peak > 0 ? v / peak - 1 : 0;
        if (dd < worst) worst = dd;
    }
    return worst;
}

export function computeMetrics(equity, trades, inMarketDays, capital) {
    const eq = equity.map((p) => p.equity);
    const rets = [];
    for (let i = 1; i < eq.length; i++) rets.push(eq[i] / eq[i - 1] - 1);

    const final = eq[eq.length - 1];
    const totalReturn = final / capital - 1;
    const years = Math.max(daysBetween(equity[0].date, equity[equity.length - 1].date) / 365.25, 1e-9);
    const cagr = final > 0 ? Math.pow(final / capital, 1 / years) - 1 : -1;

    const sd = stdev(rets);
    const sharpe = sd > 0 ? (mean(rets) / sd) * Math.sqrt(252) : 0; // risk-free rate = 0
    const downside = Math.sqrt(mean(rets.map((r) => Math.min(r, 0) ** 2)));
    const sortino = downside > 0 ? (mean(rets) / downside) * Math.sqrt(252) : 0;

    const wins = trades.filter((t) => t.pnl > 0);
    const losses = trades.filter((t) => t.pnl <= 0);
    const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));

    return {
        from: equity[0].date, to: equity[equity.length - 1].date, days: equity.length,
        totalReturn, cagr, sharpe, sortino,
        maxDrawdown: maxDrawdownOf(eq),
        trades: trades.length,
        winRate: trades.length ? wins.length / trades.length : 0,
        profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 99 : 0,
        avgHoldDays: mean(trades.map((t) => t.days)),
        avgWin: mean(wins.map((t) => t.returnPct)),
        avgLoss: mean(losses.map((t) => t.returnPct)),
        exposure: equity.length ? inMarketDays / equity.length : 0,
    };
}
