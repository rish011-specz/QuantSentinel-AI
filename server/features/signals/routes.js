// server/features/signals/routes.js
// Signals API (mounted at /api/signals):
//   GET  /scan          current scan status + results so far
//   POST /scan/start    start a scan (?force=true to override cache)
//   GET  /stock/:symbol full detail for one stock
//   POST /explain       AI explanation of a signal

import { Router } from 'express';
import { UNIVERSE_SYMBOLS } from '../../config/market.js';
import { shiftDays, todayIst } from '../marketdata/dates.js';
import { ensureHistory, getCandles, initMarketDataTables, resolveInstrument } from '../marketdata/priceStore.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { computeSignal, computeHistoricalContext, chartData } from './rules.js';
import { createScanner } from './scanner.js';
import { explainSignal } from './explain.js';

const HISTORY_DAYS = 420;


export function createSignalsRouter({
    db,
    fetchCandles = fetchDailyCandles,
    loadEquities = downloadNseEquities,
    getToday = () => todayIst(),
    explainer = explainSignal,
    universeSymbols = UNIVERSE_SYMBOLS,
}) {
    initMarketDataTables(db);

    // Build the scan list: UNIVERSE_SYMBOLS + portfolio NSE stocks
    function getSymbols() {
        const set = new Set(universeSymbols);
        try {
            const rows = db.prepare("SELECT DISTINCT symbol FROM stocks WHERE exchange = 'NSE'").all();
            for (const row of rows) set.add(row.symbol);
        } catch { /* stocks table might not exist in tests */ }
        return [...set];
    }

    const scanner = createScanner({
        db,
        fetchCandles,
        loadEquities,
        getToday,
        getSymbols,
        delay: fetchCandles === fetchDailyCandles ? 350 : 0, // no delay in tests
    });

    const router = Router();

    // GET /scan — current status + results
    router.get('/scan', (req, res) => {
        const state = scanner.getState();
        return res.json(state);
    });

    // POST /scan/start — start a scan
    router.post('/scan/start', async (req, res) => {
        try {
            const force = req.query.force === 'true';
            const result = await scanner.startScan({ force });
            return res.json(result);
        } catch (err) {
            console.error('Scan start error:', err);
            return res.status(500).json({ error: 'Could not start scan.', detail: err.message });
        }
    });

    // GET /stock/:symbol — full detail
    router.get('/stock/:symbol', async (req, res) => {
        try {
            const symbol = req.params.symbol.toUpperCase();
            const today = getToday();
            const fromDate = shiftDays(today, -HISTORY_DAYS);

            const instrument = await resolveInstrument({ db, symbol, loadEquities });
            if (!instrument) {
                return res.status(404).json({ error: `Symbol ${symbol} not found in the NSE instrument list.` });
            }

            await ensureHistory({ db, key: instrument.instrumentKey, fromDate, today, fetcher: fetchCandles });
            const candles = getCandles(db, instrument.instrumentKey, fromDate);
            const signal = computeSignal(candles, { symbol, name: instrument.name });

            let historicalContext = null;
            if (signal.bias === 'bullish' || signal.bias === 'bearish') {
                historicalContext = computeHistoricalContext(candles, signal.bias);
            }

            const chart = chartData(candles);

            return res.json({ signal: { ...signal, historicalContext }, chart });
        } catch (err) {
            console.error(`Stock detail error for ${req.params.symbol}:`, err);
            return res.status(500).json({ error: 'Could not load stock detail.', detail: err.message });
        }
    });

    // POST /explain — AI explanation
    router.post('/explain', async (req, res) => {
        try {
            const { symbol } = req.body ?? {};
            if (!symbol) return res.status(400).json({ error: 'Symbol is required.' });

            // Find the signal in cached scan results, or compute it
            const state = scanner.getState();
            let signal = state.results.find(r => r.symbol === symbol.toUpperCase());

            if (!signal) {
                const today = getToday();
                const fromDate = shiftDays(today, -HISTORY_DAYS);
                const instrument = await resolveInstrument({ db, symbol: symbol.toUpperCase(), loadEquities });
                if (!instrument) return res.status(404).json({ error: `Symbol ${symbol} not found.` });
                await ensureHistory({ db, key: instrument.instrumentKey, fromDate, today, fetcher: fetchCandles });
                const candles = getCandles(db, instrument.instrumentKey, fromDate);
                signal = computeSignal(candles, { symbol: symbol.toUpperCase(), name: instrument.name });
                if (signal.bias === 'bullish' || signal.bias === 'bearish') {
                    signal.historicalContext = computeHistoricalContext(candles, signal.bias);
                }
            }

            const result = await explainer(signal);
            return res.json(result);
        } catch (err) {
            console.error('Explain error:', err);
            return res.status(500).json({ error: 'Could not generate explanation.', detail: err.message });
        }
    });

    return router;
}
