import express from 'express';
import { shiftDays, todayIst } from '../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { computeSignal } from '../signals/rules.js';

let equitiesPromise = null;

export function createConsensusRouter() {
    const router = express.Router();

    router.get('/:symbol', async (req, res) => {
        try {
            const symbol = String(req.params.symbol || '').toUpperCase();
            if (!/^[A-Z0-9&-]{1,20}$/.test(symbol)) return res.status(400).json({ error: 'Bad symbol.' });

            if (!equitiesPromise) equitiesPromise = downloadNseEquities();
            const equities = await equitiesPromise;
            const instrument = equities[symbol];
            if (!instrument) return res.status(404).json({ error: `${symbol} not found in the NSE list.` });

            const today = todayIst();
            const candles = await fetchDailyCandles(instrument.instrumentKey, shiftDays(today, -500), today);
            if (candles.length < 210) return res.status(422).json({ error: 'Not enough candles for the rule signal.' });

            const s = computeSignal(candles, { symbol, name: instrument.name });
            const rule = { bias: s.bias, reasons: Array.isArray(s.reasons) ? s.reasons : null };

            let consensus;
            try {
                const r = await fetch('http://localhost:8000/consensus/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ symbol, rule_bias: s.bias }),
                    signal: AbortSignal.timeout(180000),
                });
                consensus = await r.json();
                if (!r.ok) throw new Error(consensus.detail || 'Consensus service error.');
            } catch (err) {
                return res.status(503).json({
                    error: 'The ML service is not running or failed. Start it: cd ml-service, then uvicorn main:app --port 8000',
                    detail: err.message,
                });
            }
            res.json({ symbol, asOf: candles[candles.length - 1].date, rule, consensus });
        } catch (error) {
            res.status(500).json({ error: 'Could not build the consensus.', detail: error.message });
        }
    });

    return router;
}