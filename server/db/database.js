// server/db/database.js
// Opens (or creates) the SQLite database file and makes sure the portfolio tables exist.
// Uses the SQLite that is built into Node.js 24, so no extra install is needed.
// Normal use: the file is server/data/quantsentinel.db
// Tests only: set the QS_DB_PATH environment variable to use a temporary file instead.

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFolder = path.dirname(fileURLToPath(import.meta.url));

const defaultPath = path.join(currentFolder, '..', 'data', 'quantsentinel.db');
const dbPath = process.env.QS_DB_PATH || defaultPath;
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);

// Make SQLite enforce links between tables
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS stocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT NOT NULL,
    exchange TEXT NOT NULL CHECK (exchange IN ('NSE', 'BSE')),
    company_name TEXT NOT NULL,
    sector TEXT,
    current_price REAL,
    price_source TEXT,
    price_updated_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (symbol, exchange)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_id INTEGER NOT NULL REFERENCES stocks(id),
    type TEXT NOT NULL CHECK (type IN ('BUY', 'SELL')),
    quantity REAL NOT NULL CHECK (quantity > 0),
    price REAL NOT NULL CHECK (price >= 0),
    fees REAL NOT NULL DEFAULT 0 CHECK (fees >= 0),
    trade_date TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_transactions_stock
    ON transactions (stock_id, trade_date);

  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    target_value REAL NOT NULL CHECK (target_value > 0),
    target_date TEXT,
    annual_return_assumption REAL NOT NULL DEFAULT 12.0,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stock_id INTEGER REFERENCES stocks(id) ON DELETE CASCADE,
    alert_type TEXT NOT NULL CHECK (alert_type IN ('PRICE_ABOVE', 'PRICE_BELOW', 'PCT_CHANGE', 'VOLUME_SPIKE', 'RSI_THRESHOLD')),
    threshold REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'TRIGGERED', 'DISMISSED')),
    notes TEXT,
    triggered_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_alerts_stock ON alerts (stock_id);
  CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts (status);
`);

export { dbPath };
export default db;