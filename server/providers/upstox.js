// Upstox market-data provider. Only this file knows about Upstox.
// The token is read from server/.env (UPSTOX_ANALYTICS_TOKEN) and never leaves the server.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const API_BASE = 'https://api.upstox.com/v2';
const INSTRUMENTS_URL = 'https://assets.upstox.com/market-quote/instruments/exchange/NSE.json.gz';
const QUOTE_CHUNK_SIZE = 100;
const REQUEST_TIMEOUT_MS = 10000;
const INSTRUMENT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INSTRUMENT_CACHE_FILE = path.join(__dirname, '..', 'data', 'universe-cache.json');

export class ProviderError extends Error {
    constructor(message, { code = 'UPSTREAM', httpStatus = 502 } = {}) {
        super(message);
        this.name = 'ProviderError';
        this.code = code;
        this.httpStatus = httpStatus;
    }
}

// Read lazily, because dotenv runs after this file is imported.
function getToken() {
    const token = process.env.UPSTOX_ANALYTICS_TOKEN;
    if (!token || !token.trim()) {
        throw new ProviderError('UPSTOX_ANALYTICS_TOKEN is missing in server/.env', {
            code: 'NOT_CONFIGURED',
            httpStatus: 500,
        });
    }
    return token.trim();
}

export function toIso(value) {
    if (value === null || value === undefined || value === '') return null;
    const text = String(value).trim();
    const date = /^\d{10,}$/.test(text) ? new Date(Number(text)) : new Date(text);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function numberOrNull(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

async function upstoxGet(pathAndQuery) {
    const token = getToken();
    let res;
    try {
        res = await fetch(`${API_BASE}${pathAndQuery}`, {
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
    } catch (err) {
        const reason = err.name === 'TimeoutError' ? 'the request timed out' : err.message;
        throw new ProviderError(`Could not reach Upstox (${reason})`, { code: 'NETWORK' });
    }

    let body = null;
    try {
        body = await res.json();
    } catch {
        // body was not JSON
    }

    if (!res.ok || body?.status === 'error') {
        const apiMessage = body?.errors?.[0]?.message || body?.message || `HTTP ${res.status}`;
        const code = res.status === 401 ? 'AUTH' : res.status === 429 ? 'RATE_LIMIT' : 'UPSTREAM';
        throw new ProviderError(`Upstox error: ${apiMessage}`, { code });
    }
    return body;
}

export async function getMarketStatus(exchange = 'NSE') {
    const body = await upstoxGet(`/market/status/${encodeURIComponent(exchange)}`);
    const d = body?.data;
    if (!d) throw new ProviderError('Upstox returned no market status');
    return { exchange: d.exchange ?? exchange, status: d.status ?? null, lastUpdated: toIso(d.last_updated) };
}

// Turns one Upstox quote into the shape the rest of the app uses.
// Change % is derived from net_change, which Upstox defines as
// "last traded price minus yesterday's close".
export function normalizeQuote(q) {
    const rawPrice = numberOrNull(q.last_price);
    const price = rawPrice !== null && rawPrice > 0 ? rawPrice : null;
    const change = numberOrNull(q.net_change);
    const prevClose = price !== null && change !== null ? Number((price - change).toFixed(2)) : null;
    return {
        instrumentKey: q.instrument_token,
        symbol: q.symbol ?? null,
        price,
        change: price !== null ? change : null,
        changePct: price !== null && change !== null && prevClose ? (change / prevClose) * 100 : null,
        prevClose,
        open: numberOrNull(q.ohlc?.open),
        high: numberOrNull(q.ohlc?.high),
        low: numberOrNull(q.ohlc?.low),
        volume: numberOrNull(q.volume),
        asOf: toIso(q.timestamp) ?? toIso(q.last_trade_time),
    };
}

// Returns a Map: instrumentKey -> normalized quote
export async function getQuotes(instrumentKeys) {
    const result = new Map();
    for (let i = 0; i < instrumentKeys.length; i += QUOTE_CHUNK_SIZE) {
        const chunk = instrumentKeys.slice(i, i + QUOTE_CHUNK_SIZE);
        const query = chunk.map(encodeURIComponent).join(',');
        const body = await upstoxGet(`/market-quote/quotes?instrument_key=${query}`);
        // Upstox keys the response like "NSE_EQ:RELIANCE", so we read instrument_token instead.
        for (const q of Object.values(body?.data || {})) {
            if (q?.instrument_token) result.set(q.instrument_token, normalizeQuote(q));
        }
    }
    return result;
}

function readInstrumentCache(symbols) {
    try {
        const saved = JSON.parse(fs.readFileSync(INSTRUMENT_CACHE_FILE, 'utf8'));
        const sameList = saved.symbolsKey === symbols.join(',');
        const young = Date.now() - saved.savedAt < INSTRUMENT_MAX_AGE_MS;
        return sameList && young ? saved.found : null;
    } catch {
        return null;
    }
}

function writeInstrumentCache(symbols, found) {
    try {
        fs.mkdirSync(path.dirname(INSTRUMENT_CACHE_FILE), { recursive: true });
        fs.writeFileSync(
            INSTRUMENT_CACHE_FILE,
            JSON.stringify({ savedAt: Date.now(), symbolsKey: symbols.join(','), found })
        );
    } catch (err) {
        console.warn('Could not save instrument cache:', err.message);
    }
}

// Finds the Upstox instrument key for each NSE trading symbol.
// Returns an object: { RELIANCE: { symbol, name, instrumentKey }, ... }
export async function resolveEquityKeys(symbols) {
    const cached = readInstrumentCache(symbols);
    if (cached) return cached;

    let res;
    try {
        res = await fetch(INSTRUMENTS_URL, { signal: AbortSignal.timeout(90000) });
    } catch (err) {
        throw new ProviderError(`Could not download the Upstox instrument list (${err.message})`, { code: 'NETWORK' });
    }
    if (!res.ok) {
        throw new ProviderError(`Upstox instrument list download failed (HTTP ${res.status})`);
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    let text;
    try {
        text = zlib.gunzipSync(buffer).toString('utf8');
    } catch {
        text = buffer.toString('utf8'); // already decompressed
    }

    let all;
    try {
        all = JSON.parse(text);
    } catch {
        throw new ProviderError('The Upstox instrument list could not be read');
    }

    const wanted = new Set(symbols);
    const found = {};
    for (const item of all) {
        if (item.segment === 'NSE_EQ' && item.instrument_type === 'EQ' && wanted.has(item.trading_symbol)) {
            found[item.trading_symbol] = {
                symbol: item.trading_symbol,
                name: item.name,
                instrumentKey: item.instrument_key,
            };
        }
    }
    writeInstrumentCache(symbols, found);
    return found;
}