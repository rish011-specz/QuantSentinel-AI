// server/features/signals/scanner.js
// Scans a list of NSE symbols sequentially with rate-limit respect.
// Results appear incrementally; cache lasts 4 hours; only one scan at a time.

import { shiftDays, todayIst } from '../marketdata/dates.js';
import { ensureHistory, getCandles, initMarketDataTables, resolveInstrument } from '../marketdata/priceStore.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { computeSignal, computeHistoricalContext } from './rules.js';

const HISTORY_DAYS = 420; // ~400 trading days
const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const INTER_STOCK_DELAY_MS = 350;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

export function createScanner({
    db,
    fetchCandles = fetchDailyCandles,
    loadEquities = downloadNseEquities,
    getToday = () => todayIst(),
    getSymbols,
    delay = INTER_STOCK_DELAY_MS,
}) {
    initMarketDataTables(db);

    let state = {
        status: 'idle', // idle | scanning | done
        total: 0,
        done: 0,
        failed: [],
        results: [],
        startedAt: null,
        finishedAt: null,
        cachedAt: null,
    };

    function isCacheFresh(now = Date.now()) {
        return state.status === 'done' && state.cachedAt && (now - state.cachedAt) < CACHE_TTL_MS;
    }

    function getState() {
        return { ...state, results: [...state.results], failed: [...state.failed] };
    }

    async function startScan({ force = false } = {}) {
        if (state.status === 'scanning') {
            return { started: false, reason: 'A scan is already running.' };
        }
        if (!force && isCacheFresh()) {
            return { started: false, reason: 'Cached results are still fresh (< 4 hours old).', cachedAt: state.cachedAt };
        }

        const symbols = getSymbols();
        const today = getToday();
        const fromDate = shiftDays(today, -HISTORY_DAYS);

        state = {
            status: 'scanning',
            total: symbols.length,
            done: 0,
            failed: [],
            results: [],
            startedAt: new Date().toISOString(),
            finishedAt: null,
            cachedAt: null,
        };

        // Run in background (don't await in the route handler)
        (async () => {
            for (const sym of symbols) {
                try {
                    const instrument = await resolveInstrument({
                        db, symbol: sym, loadEquities,
                    });
                    if (!instrument) {
                        state.failed.push({ symbol: sym, reason: 'Not found in NSE instrument list.' });
                        state.done++;
                        continue;
                    }

                    await ensureHistory({
                        db,
                        key: instrument.instrumentKey,
                        fromDate,
                        today,
                        fetcher: fetchCandles,
                    });

                    const candles = getCandles(db, instrument.instrumentKey, fromDate);
                    const signal = computeSignal(candles, { symbol: sym, name: instrument.name });

                    // Historical context (skip if unavailable bias or not enough data)
                    let historicalContext = null;
                    if (signal.bias === 'bullish' || signal.bias === 'bearish') {
                        historicalContext = computeHistoricalContext(candles, signal.bias);
                    }

                    state.results.push({ ...signal, historicalContext });
                } catch (err) {
                    state.failed.push({ symbol: sym, reason: err.message || String(err) });
                }
                state.done++;
                if (delay > 0) await sleep(delay);
            }

            state.status = 'done';
            state.finishedAt = new Date().toISOString();
            state.cachedAt = Date.now();
        })();

        return { started: true };
    }

    function getStockDetail(symbol) {
        const today = getToday();
        const fromDate = shiftDays(today, -HISTORY_DAYS);
        // Look in cached results first
        const cached = state.results.find(r => r.symbol === symbol);
        return { cached, fromDate, today };
    }

    return { getState, startScan, isCacheFresh, getStockDetail };
}
