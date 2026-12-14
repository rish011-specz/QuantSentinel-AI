// server/features/marketdata/routes.js
// Market data API (mounted at /api/data):
//   GET  /indices              index closes (end of day)
//   GET  /history/:indexId     index chart data (?range=1D|1W|1M|3M|6M|1Y|ALL)
//   POST /refresh-prices       set holding prices to the latest close
//   GET  /portfolio-analytics  portfolio value, daily P&L and risk metrics

import { Router } from 'express';
import { INDICES } from '../../config/market.js';
import { calculatePosition } from '../../services/portfolioCalculator.js';
import { shiftDays, todayIst } from './dates.js';
import { buildPortfolioAnalytics } from './portfolioAnalytics.js';
import { ensureHistory, getCandles, initMarketDataTables, resolveInstrument } from './priceStore.js';
import { downloadNseEquities, fetchDailyCandles } from './upstoxHistory.js';
import { addStockRoutes } from './stockRoutes.js';

const HISTORY_DAYS = 400;
const RANGE_DAYS = { '1D': 1, '1W': 7, '1M': 31, '3M': 93, '6M': 186, '1Y': 366, ALL: HISTORY_DAYS };
const SOURCE = 'Upstox daily candles (end of day, not live)';

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export function createMarketDataRouter({
    db,
    fetchCandles = fetchDailyCandles,
    loadEquities = downloadNseEquities,
    getToday = () => todayIst(),
}) {
    initMarketDataTables(db);
    const router = Router();
    const pending = new Map();

    // Loads one index, de-duplicating requests that arrive at the same time.
    function loadIndexCandles(index) {
        if (pending.has(index.id)) return pending.get(index.id);

        const job = (async () => {
            const today = getToday();
            try {
                await ensureHistory({
                    db,
                    key: index.instrumentKey,
                    fromDate: shiftDays(today, -HISTORY_DAYS),
                    today,
                    fetcher: fetchCandles,
                });
                return { candles: getCandles(db, index.instrumentKey), note: null, error: null };
            } catch (error) {
                const cached = getCandles(db, index.instrumentKey);
                if (cached.length > 0) return { candles: cached, note: `Showing saved data. ${error.message}`, error: null };
                return { candles: [], note: null, error: error.message };
            }
        })().finally(() => pending.delete(index.id));

        pending.set(index.id, job);
        return job;
    }

    router.get('/indices', async (req, res) => {
        try {
            const indices = [];
            for (const index of INDICES) {
                const { candles, note, error } = await loadIndexCandles(index);
                if (candles.length < 2) {
                    indices.push({
                        id: index.id,
                        label: index.label,
                        available: false,
                        reason: error ?? 'Not enough price history was returned.',
                    });
                    continue;
                }
                const last = candles[candles.length - 1];
                const previous = candles[candles.length - 2];
                indices.push({
                    id: index.id,
                    label: index.label,
                    available: true,
                    close: last.close,
                    previousClose: previous.close,
                    change: round2(last.close - previous.close),
                    changePercent: round2((last.close / previous.close - 1) * 100),
                    asOf: last.date,
                    note,
                });
            }
            res.json({ indices, source: SOURCE });
        } catch (error) {
            console.error('Market data: indices failed.', error);
            res.status(500).json({ error: 'Could not load index data.' });
        }
    });

    router.get('/history/:indexId', async (req, res) => {
        try {
            const index = INDICES.find((item) => item.id === req.params.indexId);
            if (!index) return res.status(404).json({ error: 'Unknown index.' });

            const range = String(req.query.range ?? '1M').toUpperCase();
            if (!Object.hasOwn(RANGE_DAYS, range)) {
                return res.status(400).json({ error: `Range must be one of: ${Object.keys(RANGE_DAYS).join(', ')}.` });
            }

            const { candles, note, error } = await loadIndexCandles(index);
            if (candles.length === 0) return res.status(502).json({ error: error ?? 'No price history is available.' });

            const from = shiftDays(getToday(), -RANGE_DAYS[range]);
            const selected = range === '1D'
                ? candles.slice(-1)
                : candles.filter((candle) => candle.date >= from);
            if (selected.length < 1) return res.status(502).json({ error: 'No price history is available for this range.' });

            const startClose = selected[0].close;
            const endClose = selected[selected.length - 1].close;
            return res.json({
                id: index.id,
                label: index.label,
                range,
                candles: selected.map(({ date, open, high, low, close, volume }) => ({
                    date,
                    open,
                    high,
                    low,
                    close,
                    volume,
                })),
                startClose,
                endClose,
                changePercent: round2((endClose / startClose - 1) * 100),
                note,
                source: SOURCE,
            });
        } catch (error) {
            console.error('Market data: history failed.', error);
            return res.status(500).json({ error: 'Could not load index history.' });
        }
    });

    router.post('/refresh-prices', async (req, res) => {
        try {
            const today = getToday();
            const stocks = db.prepare('SELECT * FROM stocks ORDER BY symbol').all();
            const txStatement = db.prepare(
                'SELECT id, type, quantity, price, fees, trade_date FROM transactions WHERE stock_id = ?'
            );
            const updated = [];
            const skipped = [];

            for (const stock of stocks) {
                const position = calculatePosition(txStatement.all(stock.id));
                if (position.quantity <= 0) continue;

                if (stock.exchange !== 'NSE') {
                    skipped.push({ symbol: stock.symbol, reason: 'Only NSE stocks are supported for price history right now.' });
                    continue;
                }

                try {
                    const instrument = await resolveInstrument({ db, symbol: stock.symbol, loadEquities });
                    if (!instrument) {
                        skipped.push({ symbol: stock.symbol, reason: 'Symbol not found in the NSE instrument list.' });
                        continue;
                    }
                    await ensureHistory({
                        db,
                        key: instrument.instrumentKey,
                        fromDate: shiftDays(today, -HISTORY_DAYS),
                        today,
                        fetcher: fetchCandles,
                    });
                    const candles = getCandles(db, instrument.instrumentKey, shiftDays(today, -30));
                    const last = candles[candles.length - 1];
                    if (!last) {
                        skipped.push({ symbol: stock.symbol, reason: 'No price history was returned.' });
                        continue;
                    }

                    const closeTime = `${last.date}T10:00:00.000Z`; // 15:30 IST
                    if (stock.price_source === 'manual' && stock.price_updated_at && stock.price_updated_at > closeTime) {
                        skipped.push({ symbol: stock.symbol, reason: 'Your manual price is newer than the last close, so it was kept.' });
                        continue;
                    }

                    db.prepare('UPDATE stocks SET current_price = ?, price_source = ?, price_updated_at = ? WHERE id = ?').run(
                        last.close,
                        'Upstox close',
                        closeTime,
                        stock.id
                    );
                    updated.push({ symbol: stock.symbol, price: last.close, date: last.date });
                } catch (error) {
                    skipped.push({ symbol: stock.symbol, reason: error.message });
                }
            }

            res.json({ updated, skipped });
        } catch (error) {
            console.error('Market data: refresh failed.', error);
            res.status(500).json({ error: 'Could not refresh prices.' });
        }
    });

    router.get('/portfolio-analytics', async (req, res) => {
        try {
            res.json(await buildPortfolioAnalytics({ db, fetchCandles, loadEquities, today: getToday() }));
        } catch (error) {
            console.error('Market data: portfolio analytics failed.', error);
            res.status(500).json({ error: 'Could not calculate portfolio analytics.' });
        }
    });

    addStockRoutes(router, { db, fetchCandles, loadEquities, getToday });
    return router;
}