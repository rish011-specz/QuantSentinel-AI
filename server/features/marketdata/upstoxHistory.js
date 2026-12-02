// server/features/marketdata/upstoxHistory.js
// Fetches PUBLIC daily candles and the public NSE instrument list from Upstox.
// No token and no account are needed for these two things. Live quotes are NOT included.

import zlib from 'node:zlib';

const API_BASE = 'https://api.upstox.com/v3';
const INSTRUMENTS_URL = 'https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz';
const REQUEST_TIMEOUT_MS = 20000;

export class DataError extends Error {
    constructor(message, { code = 'UPSTREAM', httpStatus = 502 } = {}) {
        super(message);
        this.name = 'DataError';
        this.code = code;
        this.httpStatus = httpStatus;
    }
}

// Upstox row: [timestamp, open, high, low, close, volume, openInterest], newest first.
export function parseCandles(body) {
    const rows = body?.data?.candles;
    if (!Array.isArray(rows)) throw new DataError('Upstox returned no candle data.');

    const candles = [];
    for (const row of rows) {
        if (!Array.isArray(row) || row.length < 5) continue;
        const date = String(row[0]).slice(0, 10);
        const [open, high, low, close] = row.slice(1, 5).map(Number);
        const volume = Number(row[5] ?? 0);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        if (![open, high, low, close].every(Number.isFinite) || close <= 0) continue;
        candles.push({ date, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0 });
    }
    candles.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return candles;
}

export async function fetchDailyCandles(instrumentKey, fromDate, toDate) {
    const url = `${API_BASE}/historical-candle/${encodeURIComponent(instrumentKey)}/days/1/${toDate}/${fromDate}`;

    let res;
    try {
        res = await fetch(url, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
    } catch (err) {
        const reason = err.name === 'TimeoutError' ? 'the request timed out' : err.message;
        throw new DataError(`Could not reach Upstox (${reason}).`, { code: 'NETWORK' });
    }

    let body = null;
    try {
        body = await res.json();
    } catch {
        body = null;
    }

    if (!res.ok) {
        const apiMessage = body?.errors?.[0]?.message || body?.message || `HTTP ${res.status}`;
        throw new DataError(`Upstox error: ${apiMessage}`, { code: res.status === 429 ? 'RATE_LIMIT' : 'UPSTREAM' });
    }
    return parseCandles(body);
}

// Picks NSE equities out of the instrument list. Returns { SYMBOL: { symbol, name, instrumentKey } }.
export function extractEquities(rows) {
    const map = {};
    for (const item of rows) {
        if (
            item?.segment === 'NSE_EQ' &&
            item?.instrument_type === 'EQ' &&
            item.trading_symbol &&
            item.instrument_key
        ) {
            map[item.trading_symbol] = {
                symbol: item.trading_symbol,
                name: item.name ?? item.trading_symbol,
                instrumentKey: item.instrument_key,
            };
        }
    }
    return map;
}

export async function downloadNseEquities() {
    let res;
    try {
        res = await fetch(INSTRUMENTS_URL, { signal: AbortSignal.timeout(120000) });
    } catch (err) {
        throw new DataError(`Could not download the NSE instrument list (${err.message}).`, { code: 'NETWORK' });
    }
    if (!res.ok) throw new DataError(`NSE instrument list download failed (HTTP ${res.status}).`);

    const buffer = Buffer.from(await res.arrayBuffer());
    let text;
    try {
        text = zlib.gunzipSync(buffer).toString('utf8');
    } catch {
        text = buffer.toString('utf8'); // already decompressed
    }

    let rows;
    try {
        rows = JSON.parse(text);
    } catch {
        throw new DataError('The NSE instrument list could not be read.');
    }

    const equities = extractEquities(rows);
    if (Object.keys(equities).length === 0) throw new DataError('No NSE equities were found in the instrument list.');
    return equities;
}