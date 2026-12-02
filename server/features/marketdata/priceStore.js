// server/features/marketdata/priceStore.js
// Saves downloaded candles and instrument keys in your SQLite database so Upstox is not asked repeatedly.

import { shiftDays } from './dates.js';

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function initMarketDataTables(db) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS md_instruments (
      symbol TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      instrument_key TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS md_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS md_candles (
      instrument_key TEXT NOT NULL,
      date TEXT NOT NULL,
      open REAL NOT NULL,
      high REAL NOT NULL,
      low REAL NOT NULL,
      close REAL NOT NULL,
      volume REAL NOT NULL DEFAULT 0,
      PRIMARY KEY (instrument_key, date)
    );
    CREATE TABLE IF NOT EXISTS md_sync (
      instrument_key TEXT PRIMARY KEY,
      synced_at TEXT NOT NULL,
      from_date TEXT NOT NULL
    );
  `);
}

function saveInstruments(db, equities) {
    const insert = db.prepare('INSERT OR REPLACE INTO md_instruments (symbol, name, instrument_key) VALUES (?, ?, ?)');
    db.exec('BEGIN');
    try {
        for (const item of Object.values(equities)) insert.run(item.symbol, item.name, item.instrumentKey);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

// Finds the Upstox instrument key for an NSE symbol. Downloads the public list only when needed.
export async function resolveInstrument({ db, symbol, loadEquities, now = Date.now() }) {
    const find = () => {
        const row = db
            .prepare('SELECT symbol, name, instrument_key FROM md_instruments WHERE symbol = ?')
            .get(symbol);
        return row ? { symbol: row.symbol, name: row.name, instrumentKey: row.instrument_key } : null;
    };

    const found = find();
    if (found) return found;

    const synced = db.prepare("SELECT value FROM md_meta WHERE key = 'instruments_synced_at'").get();
    if (synced && now - Date.parse(synced.value) < SEVEN_DAYS_MS) return null; // list is fresh, symbol is not in it

    saveInstruments(db, await loadEquities());
    db.prepare("INSERT OR REPLACE INTO md_meta (key, value) VALUES ('instruments_synced_at', ?)").run(
        new Date(now).toISOString()
    );
    return find();
}

export function upsertCandles(db, key, candles) {
    const insert = db.prepare(
        'INSERT OR REPLACE INTO md_candles (instrument_key, date, open, high, low, close, volume) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    db.exec('BEGIN');
    try {
        for (const c of candles) insert.run(key, c.date, c.open, c.high, c.low, c.close, c.volume);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

export function getCandles(db, key, fromDate = '0000-01-01') {
    return db
        .prepare(
            'SELECT date, open, high, low, close, volume FROM md_candles WHERE instrument_key = ? AND date >= ? ORDER BY date'
        )
        .all(key, fromDate)
        .map((row) => ({
            date: row.date,
            open: row.open,
            high: row.high,
            low: row.low,
            close: row.close,
            volume: row.volume,
        }));
}

// Makes sure candles from fromDate up to today are stored. Skips Upstox if synced in the last 4 hours.
export async function ensureHistory({ db, key, fromDate, today, fetcher, now = Date.now() }) {
    const sync = db.prepare('SELECT synced_at, from_date FROM md_sync WHERE instrument_key = ?').get(key);
    const coversRange = Boolean(sync) && sync.from_date <= fromDate;

    if (coversRange && now - Date.parse(sync.synced_at) < FOUR_HOURS_MS) return { fetched: false };

    let start = fromDate;
    if (coversRange) {
        const latest = db.prepare('SELECT MAX(date) AS latest FROM md_candles WHERE instrument_key = ?').get(key)?.latest;
        if (latest) {
            const recent = shiftDays(latest, -7);
            if (recent > fromDate) start = recent;
        }
    }

    const candles = await fetcher(key, start, today);
    upsertCandles(db, key, candles);

    const storedFrom = sync && sync.from_date < fromDate ? sync.from_date : fromDate;
    db.prepare('INSERT OR REPLACE INTO md_sync (instrument_key, synced_at, from_date) VALUES (?, ?, ?)').run(
        key,
        new Date(now).toISOString(),
        storedFrom
    );
    return { fetched: true, count: candles.length };
}