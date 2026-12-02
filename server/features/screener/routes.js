// server/features/screener/routes.js
// GET  /api/screener         scan status and results so far
// POST /api/screener/start   start a scan (?force=true to rescan within 4 hours)

import { Router } from 'express';
import { UNIVERSE_SYMBOLS } from '../../config/market.js';
import { todayIst } from '../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { createScreenerScanner } from './screenerScanner.js';

const SOURCE = 'Upstox daily candles (end of day, not live)';

function symbolsToScan(db) {
    let own = [];
    try {
        own = db.prepare("SELECT DISTINCT symbol FROM stocks WHERE exchange = 'NSE'").all().map((row) => row.symbol);
    } catch {
        own = [];
    }
    return [...new Set([...UNIVERSE_SYMBOLS, ...own])];
}

export function createScreenerRouter({
    db,
    fetchCandles = fetchDailyCandles,
    loadEquities = downloadNseEquities,
    getToday = () => todayIst(),
    getSymbols = () => symbolsToScan(db),
    delayMs = 250,
    now,
}) {
    const scanner = createScreenerScanner({ db, fetchCandles, loadEquities, getSymbols, getToday, delayMs, now });
    const router = Router();

    router.get('/', (req, res) => {
        res.json({ ...scanner.status(), source: SOURCE });
    });

    router.post('/start', (req, res) => {
        res.json(scanner.start({ force: req.query.force === 'true' }));
    });

    return router;
}