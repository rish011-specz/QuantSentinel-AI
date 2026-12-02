// server/features/signals/rules.js
// Turns indicators into an explainable, rule-based signal.
// Output is educational only; never a recommendation to buy or sell.

import { sma, ema, rsi, macd, bollingerBands, atr, avgVolume, fiftyTwoWeek } from './indicators.js';

const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
const last = (arr) => { if (!arr) return null; for (let i = arr.length - 1; i >= 0; i--) if (arr[i] !== null) return arr[i]; return null; };
const prevNonNull = (arr) => { if (!arr) return null; let found = 0; for (let i = arr.length - 1; i >= 0; i--) { if (arr[i] !== null) { found++; if (found === 2) return arr[i]; } } return null; };

const MIN_CANDLES = 210; // need enough for SMA200

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function computeSignal(candles, { symbol, name }) {
    const n = candles.length;
    const dataQuality = { candles: n, enough: n >= MIN_CANDLES };

    if (!dataQuality.enough) {
        return {
            symbol, name,
            asOf: n > 0 ? candles[n - 1].date : null,
            close: n > 0 ? candles[n - 1].close : null,
            bias: 'unavailable',
            score: 0,
            strength: 'Unavailable',
            reasons: [{ rule: 'Data', text: `Only ${n} daily candles available, need at least ${MIN_CANDLES} for the full rule set.`, effect: 0 }],
            indicators: {},
            dataQuality,
        };
    }

    const closes = candles.map(c => c.close);
    const close = closes[n - 1];
    const asOf = candles[n - 1].date;

    // Compute indicators
    const sma20 = sma(closes, 20);
    const sma50 = sma(closes, 50);
    const sma200 = sma(closes, 200);
    const ema12 = ema(closes, 12);
    const ema26 = ema(closes, 26);
    const rsi14 = rsi(closes, 14);
    const macdData = macd(closes, 12, 26, 9);
    const bbands = bollingerBands(closes, 20, 2);
    const atr14 = atr(candles, 14);
    const avgVol = avgVolume(candles, 20);
    const w52 = fiftyTwoWeek(candles);

    const s20 = last(sma20), s50 = last(sma50), s200 = last(sma200);
    const r = last(rsi14);
    const ml = last(macdData?.macdLine), sl = last(macdData?.signalLine), hist = last(macdData?.histogram);
    const prevHist = prevNonNull(macdData?.histogram);
    const bbUp = last(bbands?.upper), bbLo = last(bbands?.lower), bbMid = last(bbands?.middle);
    const atrVal = last(atr14);
    const atrPct = atrVal && close > 0 ? round2(atrVal / close * 100) : null;

    const indicators = {
        close, sma20: s20, sma50: s50, sma200: s200,
        rsi: r, macdLine: ml, macdSignal: sl, macdHistogram: hist,
        bbUpper: bbUp, bbMiddle: bbMid, bbLower: bbLo,
        atr: atrVal, atrPercent: atrPct,
        avgVolume20: avgVol,
        volume: candles[n - 1].volume,
        week52High: w52?.high, week52Low: w52?.low,
        distFromHighPct: w52?.distFromHighPct, distFromLowPct: w52?.distFromLowPct,
    };

    // ── Score rules (each adds or subtracts from -100..+100 range) ──
    const reasons = [];
    let score = 0;

    // 1. Price vs SMA50
    if (s50 !== null) {
        if (close > s50) {
            const pts = 15;
            score += pts;
            reasons.push({ rule: 'Price > SMA 50', text: `Price ₹${close} is above 50-day SMA ₹${s50}, suggesting an intermediate uptrend.`, effect: pts });
        } else {
            const pts = -15;
            score += pts;
            reasons.push({ rule: 'Price < SMA 50', text: `Price ₹${close} is below 50-day SMA ₹${s50}, suggesting intermediate weakness.`, effect: pts });
        }
    }

    // 2. Price vs SMA200
    if (s200 !== null) {
        if (close > s200) {
            const pts = 15;
            score += pts;
            reasons.push({ rule: 'Price > SMA 200', text: `Price is above the 200-day SMA ₹${s200}, suggesting a long-term uptrend.`, effect: pts });
        } else {
            const pts = -15;
            score += pts;
            reasons.push({ rule: 'Price < SMA 200', text: `Price is below the 200-day SMA ₹${s200}, suggesting a long-term downtrend.`, effect: pts });
        }
    }

    // 3. Golden/Death cross (SMA50 vs SMA200)
    if (s50 !== null && s200 !== null) {
        if (s50 > s200) {
            const pts = 10;
            score += pts;
            reasons.push({ rule: 'SMA 50 > SMA 200', text: 'The 50-day SMA is above the 200-day SMA ("golden cross" territory).', effect: pts });
        } else {
            const pts = -10;
            score += pts;
            reasons.push({ rule: 'SMA 50 < SMA 200', text: 'The 50-day SMA is below the 200-day SMA ("death cross" territory).', effect: pts });
        }
    }

    // 4. RSI zones
    if (r !== null) {
        if (r >= 70) {
            const pts = -15;
            score += pts;
            reasons.push({ rule: 'RSI overbought', text: `RSI is ${r}, above 70 (overbought zone). Price may be extended.`, effect: pts });
        } else if (r <= 30) {
            const pts = 15;
            score += pts;
            reasons.push({ rule: 'RSI oversold', text: `RSI is ${r}, below 30 (oversold zone). Price may be near a bottom.`, effect: pts });
        } else if (r > 50) {
            const pts = 5;
            score += pts;
            reasons.push({ rule: 'RSI above 50', text: `RSI is ${r}, above the 50 midline, suggesting moderate bullish momentum.`, effect: pts });
        } else {
            const pts = -5;
            score += pts;
            reasons.push({ rule: 'RSI below 50', text: `RSI is ${r}, below the 50 midline, suggesting moderate bearish momentum.`, effect: pts });
        }
    }

    // 5. MACD line vs signal
    if (ml !== null && sl !== null) {
        if (ml > sl) {
            const pts = 10;
            score += pts;
            reasons.push({ rule: 'MACD bullish', text: `MACD line (${ml}) is above the signal line (${sl}).`, effect: pts });
        } else {
            const pts = -10;
            score += pts;
            reasons.push({ rule: 'MACD bearish', text: `MACD line (${ml}) is below the signal line (${sl}).`, effect: pts });
        }
    }

    // 6. MACD histogram direction
    if (hist !== null && prevHist !== null) {
        if (hist > prevHist) {
            const pts = 5;
            score += pts;
            reasons.push({ rule: 'MACD histogram rising', text: 'MACD histogram is rising, suggesting strengthening momentum.', effect: pts });
        } else if (hist < prevHist) {
            const pts = -5;
            score += pts;
            reasons.push({ rule: 'MACD histogram falling', text: 'MACD histogram is falling, suggesting weakening momentum.', effect: pts });
        }
    }

    // 7. Bollinger Band position
    if (bbUp !== null && bbLo !== null && bbMid !== null) {
        if (close > bbUp) {
            const pts = -10;
            score += pts;
            reasons.push({ rule: 'Above Bollinger upper', text: `Price is above the upper Bollinger Band (₹${bbUp}), indicating overextension.`, effect: pts });
        } else if (close < bbLo) {
            const pts = 10;
            score += pts;
            reasons.push({ rule: 'Below Bollinger lower', text: `Price is below the lower Bollinger Band (₹${bbLo}), indicating potential bounce.`, effect: pts });
        } else if (close > bbMid) {
            const pts = 5;
            score += pts;
            reasons.push({ rule: 'Above Bollinger mid', text: 'Price is in the upper half of the Bollinger Bands.', effect: pts });
        } else {
            const pts = -5;
            score += pts;
            reasons.push({ rule: 'Below Bollinger mid', text: 'Price is in the lower half of the Bollinger Bands.', effect: pts });
        }
    }

    // 8. ATR volatility
    if (atrPct !== null) {
        if (atrPct > 3) {
            const pts = -5;
            score += pts;
            reasons.push({ rule: 'High ATR', text: `ATR is ${atrPct}% of price, indicating high volatility.`, effect: pts });
        }
    }

    // 9. 52-week range
    if (w52) {
        if (w52.distFromHighPct > -5) {
            const pts = 5;
            score += pts;
            reasons.push({ rule: 'Near 52-week high', text: `Price is within ${Math.abs(w52.distFromHighPct)}% of 52-week high.`, effect: pts });
        } else if (w52.distFromLowPct < 10) {
            const pts = -5;
            score += pts;
            reasons.push({ rule: 'Near 52-week low', text: `Price is within ${w52.distFromLowPct}% of 52-week low.`, effect: pts });
        }
    }

    score = clamp(score, -100, 100);

    const bias = score >= 15 ? 'bullish' : score <= -15 ? 'bearish' : 'neutral';
    const absScore = Math.abs(score);
    const strength = absScore >= 60 ? 'Strong' : absScore >= 30 ? 'Moderate' : 'Weak';

    return { symbol, name, asOf, close, bias, score, strength, reasons, indicators, dataQuality };
}

/**
 * Historical context: how often the same bias was followed by a positive 20-day return
 * in the stock's own past, with no lookahead. Returns null if < 30 samples.
 */
export function computeHistoricalContext(candles, bias) {
    if (bias === 'unavailable' || bias === 'neutral') return { available: false, reason: 'Historical context is only computed for bullish or bearish bias.' };
    if (candles.length < MIN_CANDLES + 20) return { available: false, reason: `Not enough candles (${candles.length}) to compute 20-day forward returns with the required lookback.` };

    const closes = candles.map(c => c.close);
    let samples = 0, positiveOutcome = 0;

    // Walk through the history. At each point t (where t >= MIN_CANDLES and t + 20 < candles.length),
    // compute the signal using candles[0..t], then check the 20-day forward return.
    for (let t = MIN_CANDLES - 1; t < candles.length - 20; t++) {
        const slice = candles.slice(0, t + 1);
        const signal = computeSignal(slice, { symbol: '', name: '' });
        if (signal.bias !== bias) continue;
        samples++;
        const futureReturn = (closes[t + 20] - closes[t]) / closes[t];
        if (futureReturn > 0) positiveOutcome++;
    }

    if (samples < 30) {
        return {
            available: false,
            reason: `Only ${samples} past instances of this bias found (minimum 30 required for a meaningful percentage).`,
            samples,
        };
    }

    return {
        available: true,
        bias,
        samples,
        positiveOutcomePct: round2(positiveOutcome / samples * 100),
        disclaimer: 'Past behaviour, not a forecast. Market conditions change and past patterns do not guarantee future results.',
    };
}

/** Prepare chart data: last 250 closes with SMA overlays. */
export function chartData(candles) {
    const closes = candles.map(c => c.close);
    const s20 = sma(closes, 20) || [];
    const s50 = sma(closes, 50) || [];
    const s200 = sma(closes, 200) || [];
    const start = Math.max(0, candles.length - 250);
    const points = [];
    for (let i = start; i < candles.length; i++) {
        points.push({
            date: candles[i].date,
            close: candles[i].close,
            volume: candles[i].volume,
            sma20: s20[i] ?? null,
            sma50: s50[i] ?? null,
            sma200: s200[i] ?? null,
        });
    }
    return points;
}
