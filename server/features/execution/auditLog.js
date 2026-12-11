// server/features/execution/auditLog.js
// Append-only, hash-chained audit log for the execution gate.
//
// - Database triggers refuse UPDATE and DELETE on the log table.
// - Every row stores the SHA-256 hash of (previous hash + its own content), so editing or removing
//   an old row breaks the chain and verifyChain() reports where.
// Limits, stated honestly: someone with full access to the database file can drop the triggers and
// rebuild the whole chain, and cutting rows off the END is only noticed if you kept the earlier
// head hash. This is tamper-EVIDENT, not tamper-proof.

import crypto from 'node:crypto';

export const GENESIS_HASH = '0'.repeat(64);

export function initAuditTables(db) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS exec_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      event TEXT NOT NULL,
      proposal_id INTEGER,
      actor TEXT NOT NULL,
      payload TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      hash TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS exec_audit_no_update
      BEFORE UPDATE ON exec_audit
      BEGIN SELECT RAISE(ABORT, 'exec_audit is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS exec_audit_no_delete
      BEFORE DELETE ON exec_audit
      BEGIN SELECT RAISE(ABORT, 'exec_audit is append-only'); END;
  `);
}

export function computeHash({ prevHash, ts, event, proposalId, actor, payload }) {
    return crypto
        .createHash('sha256')
        .update([prevHash, ts, event, proposalId ?? '', actor, payload].join('|'))
        .digest('hex');
}

export function appendAudit(db, { event, proposalId = null, actor = 'system', payload = {}, now = Date.now() }) {
    const last = db.prepare('SELECT hash FROM exec_audit ORDER BY id DESC LIMIT 1').get();
    const prevHash = last ? last.hash : GENESIS_HASH;
    const ts = new Date(now).toISOString();
    const payloadText = JSON.stringify(payload);
    const hash = computeHash({ prevHash, ts, event, proposalId, actor, payload: payloadText });
    const result = db
        .prepare('INSERT INTO exec_audit (ts, event, proposal_id, actor, payload, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(ts, event, proposalId, actor, payloadText, prevHash, hash);
    return { id: Number(result.lastInsertRowid), ts, event, proposalId, actor, hash };
}

function toEntry(row) {
    let payload;
    try {
        payload = JSON.parse(row.payload);
    } catch {
        payload = null;
    }
    return {
        id: row.id,
        ts: row.ts,
        event: row.event,
        proposalId: row.proposal_id,
        actor: row.actor,
        payload,
        hash: row.hash,
    };
}

export function listAudit(db, limit = 100) {
    return db.prepare('SELECT * FROM exec_audit ORDER BY id DESC LIMIT ?').all(limit).map(toEntry);
}

// Recomputes every hash from the start. Returns { ok, count, headHash, brokenAt?, reason? }.
export function verifyChain(db) {
    const rows = db.prepare('SELECT * FROM exec_audit ORDER BY id').all();
    let prev = GENESIS_HASH;
    for (const row of rows) {
        if (row.prev_hash !== prev) {
            return { ok: false, count: rows.length, brokenAt: row.id, reason: 'The link to the previous entry does not match (an entry was removed or reordered).' };
        }
        const expected = computeHash({
            prevHash: row.prev_hash,
            ts: row.ts,
            event: row.event,
            proposalId: row.proposal_id,
            actor: row.actor,
            payload: row.payload,
        });
        if (expected !== row.hash) {
            return { ok: false, count: rows.length, brokenAt: row.id, reason: 'The content of this entry was changed after it was written.' };
        }
        prev = row.hash;
    }
    return { ok: true, count: rows.length, headHash: prev };
}
