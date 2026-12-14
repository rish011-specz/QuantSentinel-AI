// server/features/marketdata/stockRoutes.js
// GET /api/data/stock/:symbol?range=1D|1W|1M|3M|6M|1Y|ALL - NSE daily OHLCV and summary numbers.

import { shiftDays } from './dates.js';
import { ensureHistory, getCandles, resolveInstrument } from './priceStore.js';
import { computeStockStats } from './stockStats.js';

const HISTORY_DAYS = 400;
const RANGE_DAYS = { '1D': 1, '1W': 7, '1M': 31, '3M': 93, '6M': 186, '1Y': 366, ALL: HISTORY_DAYS };
const SOURCE = 'Upstox daily candles (end of day, not live)';

export function addStockRoutes(router, { db, fetchCandles, loadEquities, getToday }) {
    router.get('/stock/:symbol', async (req, res) => {
        try {
            const symbol = String(req.params.symbol).trim().toUpperCase();
            if (!/^[A-Z0-9&-]{1,20}$/.test(symbol)) {
                return res.status(400).json({ error: 'Enter a valid NSE symbol, for example TCS.' });
            }
            const range = String(req.query.range ?? '3M').toUpperCase();
            if (!Object.hasOwn(RANGE_DAYS, range)) {
                return res.status(400).json({ error: `Range must be one of: ${Object.keys(RANGE_DAYS).join(', ')}.` });
            }

            const today = getToday();

            let instrument;
            try {
                instrument = await resolveInstrument({ db, symbol, loadEquities });
            } catch (error) {
                return res.status(502).json({ error: error.message });
            }
            if (!instrument) return res.status(404).json({ error: `${symbol} was not found among NSE equities.` });

            let note = null;
            try {
                await ensureHistory({
                    db,
                    key: instrument.instrumentKey,
                    fromDate: shiftDays(today, -HISTORY_DAYS),
                    today,
                    fetcher: fetchCandles,
                });
            } catch (error) {
                note = `Showing saved data. ${error.message}`;
            }

            const candles = getCandles(db, instrument.instrumentKey);
            if (candles.length < 2) {
                return res.status(502).json({ error: note ?? 'No price history was returned for this stock.' });
            }

            const from = shiftDays(today, -RANGE_DAYS[range]);
            const selected = range === '1D'
                ? candles.slice(-1)
                : candles.filter((candle) => candle.date >= from);

            return res.json({
                symbol,
                name: instrument.name,
                range,
                stats: computeStockStats(candles),
                candles: selected.map(({ date, open, high, low, close, volume }) => ({
                    date,
                    open,
                    high,
                    low,
                    close,
                    volume,
                })),
                note,
                source: SOURCE,
            });
        } catch (error) {
            console.error('Market data: stock lookup failed.', error);
            return res.status(500).json({ error: 'Could not load this stock.' });
        }
    });
}