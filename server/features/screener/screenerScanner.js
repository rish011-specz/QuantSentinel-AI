// server/features/screener/screenerScanner.js
// Scans a list of NSE symbols one at a time (gently, to respect Upstox limits) and computes screening metrics.
// One scan at a time. Results are reused for 4 hours. One failing stock never stops the scan.

import { shiftDays } from '../marketdata/dates.js';
import { ensureHistory, getCandles, initMarketDataTables, resolveInstrument } from '../marketdata/priceStore.js';
import { computeMetrics } from './screenerMath.js';

const HISTORY_DAYS = 420;
const CACHE_MS = 4 * 60 * 60 * 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function emptyState() {
    return {
        status: 'idle',
        total: 0,
        done: 0,
        failed: [],
        results: [],
        error: null,
        startedAt: null,
        finishedAt: null,
        cachedAt: null,
    };
}

export function createScreenerScanner({
    db,
    fetchCandles,
    loadEquities,
    getSymbols,
    getToday,
    delayMs = 250,
    now = () => Date.now(),
}) {
    initMarketDataTables(db);
    let state = emptyState();
    let running = false;

    async function run(job, symbols, today) {
        // Resolve the first symbol alone: if the NSE list cannot be downloaded, stop instead of retrying for every stock.
        try {
            await resolveInstrument({ db, symbol: symbols[0], loadEquities });
        } catch (error) {
            job.status = 'error';
            job.error = error.message;
            job.finishedAt = new Date(now()).toISOString();
            return;
        }

        for (const symbol of symbols) {
            try {
                const instrument = await resolveInstrument({ db, symbol, loadEquities });
                if (!instrument) throw new Error('Symbol not found in the NSE instrument list.');
                await ensureHistory({
                    db,
                    key: instrument.instrumentKey,
                    fromDate: shiftDays(today, -HISTORY_DAYS),
                    today,
                    fetcher: fetchCandles,
                });
                const metrics = computeMetrics(getCandles(db, instrument.instrumentKey));
                if (!metrics) throw new Error('Not enough price history.');
                job.results.push({ symbol, name: instrument.name, metrics });
            } catch (error) {
                job.failed.push({ symbol, reason: error.message });
            }
            job.done += 1;
            if (delayMs > 0 && job.done < symbols.length) await sleep(delayMs);
        }

        job.status = 'done';
        job.finishedAt = new Date(now()).toISOString();
        job.cachedAt = now();
    }

    return {
        status() {
            return { ...state, failed: [...state.failed], results: [...state.results] };
        },

        start({ force = false } = {}) {
            if (running) return { started: false, reason: 'A scan is already running.' };
            if (!force && state.status === 'done' && state.cachedAt !== null && now() - state.cachedAt < CACHE_MS) {
                return { started: false, reason: 'The last scan is less than 4 hours old, so its results are being reused.' };
            }

            const symbols = getSymbols();
            if (symbols.length === 0) return { started: false, reason: 'There are no symbols to scan.' };

            const job = { ...emptyState(), status: 'running', total: symbols.length, startedAt: new Date(now()).toISOString() };
            state = job;
            running = true;
            run(job, symbols, getToday())
                .catch((error) => {
                    job.status = 'error';
                    job.error = error.message;
                })
                .finally(() => {
                    running = false;
                });
            return { started: true, total: symbols.length };
        },
    };
}