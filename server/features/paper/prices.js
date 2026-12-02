// server/features/paper/prices.js
// Latest end-of-day close for an NSE stock, from the public Upstox daily candles (no token needed).

import { shiftDays, todayIst } from '../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { ensureHistory, getCandles, initMarketDataTables, resolveInstrument } from '../marketdata/priceStore.js';

export class PriceError extends Error {
    constructor(message, status = 502) {
        super(message);
        this.name = 'PriceError';
        this.status = status;
    }
}

export function createDefaultGetPrice(db) {
    initMarketDataTables(db);

    return async function getPrice(symbol) {
        const today = todayIst();

        let instrument;
        try {
            instrument = await resolveInstrument({ db, symbol, loadEquities: downloadNseEquities });
        } catch (error) {
            throw new PriceError(error.message, 502);
        }
        if (!instrument) throw new PriceError(`${symbol} was not found among NSE equities.`, 404);

        const from = shiftDays(today, -30);
        try {
            await ensureHistory({ db, key: instrument.instrumentKey, fromDate: from, today, fetcher: fetchDailyCandles });
        } catch {
            // fall back to saved prices, if any
        }

        const candles = getCandles(db, instrument.instrumentKey, from);
        const last = candles[candles.length - 1];
        if (!last) throw new PriceError('No price history was returned for this stock.', 502);
        return { symbol, name: instrument.name, close: last.close, date: last.date };
    };
}