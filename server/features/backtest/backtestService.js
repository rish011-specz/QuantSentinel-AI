// server/features/backtest/backtestService.js
// Connects the backtest engine to your real rule-based signals and Upstox candles.
// computeSignal and fetchCandles are passed in, so this file is easy to test.

import backtest from './backtest.cjs';

const { runBacktest } = backtest;

export const WARMUP = 210; // same minimum as rules.js (needs enough candles for SMA200)
const MAX_DAILY_MOVE_WARN = 0.25; // a >25% one-day move may mean a split/bonus not adjusted

// rules.js bias -> trading action (long-only):
// bullish = BUY (only acts when we hold nothing), bearish = SELL (only acts when we hold shares)
export function signalFromRules(computeSignal) {
    return (candles) => {
        const s = computeSignal(candles, { symbol: '', name: '' });
        if (s.bias === 'bullish') return 'BUY';
        if (s.bias === 'bearish') return 'SELL';
        return 'HOLD';
    };
}

function downsample(curve, maxPoints = 300) {
    if (curve.length <= maxPoints) return curve;
    const step = Math.ceil(curve.length / maxPoints);
    const out = curve.filter((_, i) => i % step === 0);
    if (out[out.length - 1] !== curve[curve.length - 1]) out.push(curve[curve.length - 1]);
    return out;
}

export async function backtestSymbol({
    symbol, equities, fetchCandles, computeSignal, fromDate, toDate, options = {},
}) {
    const instrument = equities[symbol];
    if (!instrument) {
        const err = new Error(`Symbol ${symbol} not found in the NSE instrument list.`);
        err.status = 404;
        throw err;
    }

    const candles = await fetchCandles(instrument.instrumentKey, fromDate, toDate);
    if (candles.length < WARMUP + 20) {
        const err = new Error(`Only ${candles.length} candles for ${symbol}; need at least ${WARMUP + 20}.`);
        err.status = 422;
        throw err;
    }

    const r = runBacktest(candles, { signalFn: signalFromRules(computeSignal), warmup: WARMUP, ...options });

    let maxMove = 0;
    for (let i = 1; i < candles.length; i++) {
        maxMove = Math.max(maxMove, Math.abs(candles[i].close / candles[i - 1].close - 1));
    }

    return {
        symbol,
        name: instrument.name,
        candles: candles.length,
        period: r.period,
        initialCapital: r.initialCapital,
        finalEquity: r.finalEquity,
        totalReturn: r.totalReturn,
        buyAndHoldReturn: r.buyAndHoldReturn,
        buyAndHoldMaxDrawdown: r.buyAndHoldMaxDrawdown,
        cagr: r.cagr,
        sharpe: r.sharpe,
        maxDrawdown: r.maxDrawdown,
        trades: r.trades,
        winRate: r.winRate,
        avgTradeReturn: r.avgTradeReturn,
        profitFactor: Number.isFinite(r.profitFactor) ? r.profitFactor : null,
        tradeList: r.tradeList,
        equityCurve: downsample(r.equityCurve),
        dataWarning: maxMove > MAX_DAILY_MOVE_WARN
            ? `Largest one-day move was ${(maxMove * 100).toFixed(1)}%. Check for an unadjusted split or bonus.`
            : null,
    };
}
