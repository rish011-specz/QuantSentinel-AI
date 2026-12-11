// server/features/execution/store.js
// Storage for execution proposals and settings. The money itself stays in the practice account (paper/store.js).

import { DEFAULT_EXEC_SETTINGS } from './controls.js';
import { initAuditTables } from './auditLog.js';
import { initPaperTables } from '../paper/store.js';

export function initExecutionTables(db) {
    initPaperTables(db); // the gate fills orders in the practice account, so its tables must exist
    initAuditTables(db);
    db.exec(`
    CREATE TABLE IF NOT EXISTS exec_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS exec_proposals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      symbol TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      stop_price REAL,
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMING', 'EXECUTED', 'REJECTED', 'EXPIRED', 'CANCELLED')),
      reason TEXT,
      checks TEXT NOT NULL,
      ref_price REAL,
      price_date TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      decided_at TEXT,
      decided_by TEXT,
      paper_order_id INTEGER,
      trade_day TEXT,
      executed_value REAL
    );
    CREATE INDEX IF NOT EXISTS idx_exec_proposals_status ON exec_proposals (status);
  `);
}

export function getSettings(db) {
    const settings = { ...DEFAULT_EXEC_SETTINGS };
    for (const row of db.prepare('SELECT key, value FROM exec_settings').all()) {
        if (Object.hasOwn(DEFAULT_EXEC_SETTINGS, row.key)) {
            try {
                settings[row.key] = JSON.parse(row.value);
            } catch {
                // keep the default for an unreadable value
            }
        }
    }
    return settings;
}

export function saveSettings(db, clean) {
    const statement = db.prepare(
        'INSERT INTO exec_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    for (const [key, value] of Object.entries(clean)) statement.run(key, JSON.stringify(value));
    return getSettings(db);
}

function toProposal(row) {
    let checks = [];
    try {
        checks = JSON.parse(row.checks);
    } catch {
        checks = [];
    }
    return {
        id: row.id,
        symbol: row.symbol,
        side: row.side,
        quantity: row.quantity,
        stopPrice: row.stop_price,
        status: row.status,
        reason: row.reason,
        checks,
        refPrice: row.ref_price,
        priceDate: row.price_date,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        decidedAt: row.decided_at,
        decidedBy: row.decided_by,
        paperOrderId: row.paper_order_id,
        executedValue: row.executed_value,
    };
}

export function createProposal(db, p) {
    const result = db
        .prepare(
            `INSERT INTO exec_proposals
        (symbol, side, quantity, stop_price, status, reason, checks, ref_price, price_date, created_at, expires_at, decided_at, decided_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
            p.symbol,
            p.side,
            p.quantity,
            p.stopPrice ?? null,
            p.status,
            p.reason ?? null,
            JSON.stringify(p.checks),
            p.refPrice ?? null,
            p.priceDate ?? null,
            p.createdAt,
            p.expiresAt,
            p.status === 'PENDING' ? null : p.createdAt,
            p.status === 'PENDING' ? null : (p.decidedBy ?? 'system')
        );
    return getProposal(db, Number(result.lastInsertRowid));
}

export function getProposal(db, id) {
    const row = db.prepare('SELECT * FROM exec_proposals WHERE id = ?').get(id);
    return row ? toProposal(row) : null;
}

export function listProposals(db, limit = 100) {
    return db.prepare('SELECT * FROM exec_proposals ORDER BY id DESC LIMIT ?').all(limit).map(toProposal);
}

// Atomically moves PENDING -> CONFIRMING. Returns true only for the one caller that wins, so a double click cannot place two orders.
export function claimForConfirm(db, id) {
    const result = db.prepare("UPDATE exec_proposals SET status = 'CONFIRMING' WHERE id = ? AND status = 'PENDING'").run(id);
    return Number(result.changes) === 1;
}

export function finishProposal(db, id, fields) {
    db.prepare(
        `UPDATE exec_proposals SET status = ?, reason = ?, checks = COALESCE(?, checks), decided_at = ?, decided_by = ?,
       paper_order_id = ?, trade_day = ?, executed_value = ?, ref_price = COALESCE(?, ref_price), price_date = COALESCE(?, price_date)
     WHERE id = ?`
    ).run(
        fields.status,
        fields.reason ?? null,
        fields.checks ? JSON.stringify(fields.checks) : null,
        fields.decidedAt,
        fields.decidedBy ?? 'system',
        fields.paperOrderId ?? null,
        fields.tradeDay ?? null,
        fields.executedValue ?? null,
        fields.refPrice ?? null,
        fields.priceDate ?? null,
        id
    );
    return getProposal(db, id);
}

export function dayStats(db, tradeDay) {
    const row = db
        .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(executed_value), 0) AS turnover FROM exec_proposals WHERE status = 'EXECUTED' AND trade_day = ?")
        .get(tradeDay);
    return { ordersToday: Number(row.n), turnoverToday: Number(row.turnover) };
}

export function hasRecentDuplicate(db, { symbol, side, quantity }, sinceIso) {
    const row = db
        .prepare(
            "SELECT COUNT(*) AS n FROM exec_proposals WHERE symbol = ? AND side = ? AND quantity = ? AND status IN ('PENDING', 'CONFIRMING', 'EXECUTED') AND created_at >= ?"
        )
        .get(symbol, side, quantity, sinceIso);
    return Number(row.n) > 0;
}
