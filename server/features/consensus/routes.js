import express from 'express';
import { shiftDays, todayIst } from '../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { computeSignal } from '../signals/rules.js';
import mlServiceConfig from '../../config/mlService.cjs';

const { getMlServiceUrl } = mlServiceConfig;
let equitiesPromise = null;
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

export function computeRiskMetrics(candles, indicators = {}) {
    const closes = (candles || []).map((c) => c?.close).filter((c) => typeof c === 'number' && Number.isFinite(c) && c > 0);
    const atrPct = typeof indicators?.atrPercent === 'number' && Number.isFinite(indicators.atrPercent)
        ? round2(indicators.atrPercent)
        : null;

    let volatilityPct = null;
    const volSlice = closes.slice(-31);
    if (volSlice.length >= 21) {
        const rets = [];
        for (let i = 1; i < volSlice.length; i++) {
            rets.push((volSlice[i] - volSlice[i - 1]) / volSlice[i - 1]);
        }
        const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
        const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
        volatilityPct = round2(Math.sqrt(variance * 252) * 100);
    }

    let maxDrawdownPct = null;
    const ddSlice = closes.slice(-60);
    if (ddSlice.length >= 2) {
        let peak = -Infinity;
        let worst = 0;
        for (const c of ddSlice) {
            if (c > peak) peak = c;
            const dd = (c - peak) / peak;
            if (dd < worst) worst = dd;
        }
        maxDrawdownPct = round2(worst * 100);
    }

    return { atrPct, volatilityPct, maxDrawdownPct };
}

export function createConsensusRouter({
    fetchEquities = () => (equitiesPromise ??= downloadNseEquities()),
    fetchCandles = fetchDailyCandles,
    getToday = () => todayIst(),
    mlUrl = getMlServiceUrl(),
    runMlConsensus = null,
    getWeights = null,
} = {}) {
    const router = express.Router();

    router.get('/:symbol', async (req, res) => {
        try {
            const symbol = String(req.params.symbol || '').toUpperCase().trim();
            if (!/^[A-Z0-9&-]{1,20}$/.test(symbol)) return res.status(400).json({ error: 'Bad symbol.' });

            const equities = await fetchEquities();
            const instrument = equities[symbol];
            if (!instrument) return res.status(404).json({ error: `${symbol} not found in the NSE list.` });

            const today = getToday();
            const candles = await fetchCandles(instrument.instrumentKey, shiftDays(today, -500), today);
            if (candles.length < 210) return res.status(422).json({ error: 'Not enough candles for the rule signal.' });

            const s = computeSignal(candles, { symbol, name: instrument.name });
            const rule = { bias: s.bias, reasons: Array.isArray(s.reasons) ? s.reasons : null };
            const riskMetrics = computeRiskMetrics(candles, s.indicators);
            const activeWeights = typeof getWeights === 'function' ? getWeights() : null;
            const mlPayload = {
                symbol,
                rule_bias: s.bias,
                risk_metrics: {
                    atr_pct: riskMetrics.atrPct,
                    volatility_pct: riskMetrics.volatilityPct,
                    max_drawdown_pct: riskMetrics.maxDrawdownPct,
                },
                weights: activeWeights
                    ? {
                        version: activeWeights.version,
                        rules: activeWeights.rules,
                        lstm: activeWeights.lstm,
                        sentiment: activeWeights.sentiment,
                    }
                    : null,
            };

            let consensus;
            try {
                if (runMlConsensus) {
                    consensus = await runMlConsensus(mlPayload);
                } else {
                    const r = await fetch(`${mlUrl}/consensus/run`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(mlPayload),
                        signal: AbortSignal.timeout(180000),
                    });
                    consensus = await r.json();
                    if (!r.ok) throw new Error(consensus.detail || 'Consensus service error.');
                }
            } catch (err) {
                return res.status(503).json({
                    error: 'The ML service is not running or failed. Start it: cd ml-service, then uvicorn main:app --port 8000',
                    detail: err.message,
                });
            }
            res.json({ symbol, asOf: candles[candles.length - 1].date, rule, risk: riskMetrics, activeWeights, consensus });
        } catch (error) {
            res.status(500).json({ error: 'Could not build the consensus.', detail: error.message });
        }
    });

    return router;
}