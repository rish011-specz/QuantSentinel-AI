// server/features/feedback/processor.js
// Schema migration, validation, duplicate detection, provenance capture, and validation workflow
// for Human-in-the-Loop (HITL) Signal Review records in SQLite (feedback.db).

export const ALLOWED_BIASES = ['bullish', 'bearish', 'neutral'];
export const ALLOWED_VERDICTS = ['agree', 'disagree', 'uncertain'];
export const ALLOWED_VALIDATION_STATUSES = ['pending', 'validated', 'rejected'];

export function initFeedbackSchema(db) {
    const existing = db
        .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'signal_feedback'")
        .get();

    const needsMigration =
        existing &&
        (!existing.sql.includes("'uncertain'") || !existing.sql.includes('validation_status'));

    if (!existing) {
        db.exec(`
            CREATE TABLE signal_feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                symbol TEXT NOT NULL,
                bias TEXT NOT NULL,
                verdict TEXT NOT NULL CHECK (verdict IN ('agree','disagree','uncertain')),
                note TEXT,
                signal_id TEXT,
                signal_as_of TEXT,
                source TEXT NOT NULL DEFAULT 'manual',
                agent_votes_json TEXT,
                validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending','validated','rejected')),
                validation_note TEXT,
                validated_at TEXT,
                dedup_key TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        `);
    } else if (needsMigration) {
        db.exec('BEGIN');
        try {
            db.exec(`
                CREATE TABLE signal_feedback_v2 (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    symbol TEXT NOT NULL,
                    bias TEXT NOT NULL,
                    verdict TEXT NOT NULL CHECK (verdict IN ('agree','disagree','uncertain')),
                    note TEXT,
                    signal_id TEXT,
                    signal_as_of TEXT,
                    source TEXT NOT NULL DEFAULT 'manual',
                    agent_votes_json TEXT,
                    validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending','validated','rejected')),
                    validation_note TEXT,
                    validated_at TEXT,
                    dedup_key TEXT,
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );
                INSERT INTO signal_feedback_v2 (id, symbol, bias, verdict, note, created_at)
                SELECT id, symbol, bias, verdict, note, created_at FROM signal_feedback;
                DROP TABLE signal_feedback;
                ALTER TABLE signal_feedback_v2 RENAME TO signal_feedback;
            `);
            db.exec('COMMIT');
        } catch (err) {
            db.exec('ROLLBACK');
            throw err;
        }
    }

    db.exec(`
        CREATE TABLE IF NOT EXISTS consensus_weights (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            version INTEGER NOT NULL UNIQUE,
            rules REAL NOT NULL,
            lstm REAL NOT NULL,
            sentiment REAL NOT NULL,
            source TEXT NOT NULL,
            reason TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
            learning_run_id INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS learning_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            engine_version TEXT NOT NULL,
            previous_version INTEGER NOT NULL,
            previous_weights_json TEXT NOT NULL,
            proposed_weights_json TEXT NOT NULL,
            applied_weights_json TEXT NOT NULL,
            applied_version INTEGER,
            total_feedback_count INTEGER NOT NULL,
            validated_feedback_count INTEGER NOT NULL,
            calibration_count INTEGER NOT NULL,
            eval_count INTEGER NOT NULL,
            eval_period_start TEXT,
            eval_period_end TEXT,
            baseline_accuracy REAL,
            adapted_accuracy REAL,
            baseline_consistency REAL,
            adapted_consistency REAL,
            validation_result TEXT NOT NULL CHECK (validation_result IN ('APPLIED', 'REJECTED_INSUFFICIENT_DATA', 'REJECTED_NO_IMPROVEMENT', 'DRY_RUN')),
            applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0, 1)),
            reason TEXT NOT NULL,
            limitations TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS learning_audit_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            action TEXT NOT NULL,
            actor TEXT NOT NULL DEFAULT 'system',
            detail_json TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
    `);
}

function normalizeVote(v) {
    if (v === 1 || v === -1 || v === 0) return v;
    return null;
}

export function sanitizeAgentVotes(rawVotes) {
    if (!rawVotes || typeof rawVotes !== 'object') return null;
    const out = {
        rules: normalizeVote(rawVotes.rules),
        lstm: normalizeVote(rawVotes.lstm),
        sentiment: normalizeVote(rawVotes.sentiment),
        riskApproved: typeof rawVotes.riskApproved === 'boolean' ? rawVotes.riskApproved : null,
    };
    if (out.rules === null && out.lstm === null && out.sentiment === null) return null;
    return out;
}

export function validateFeedbackInput(payload = {}) {
    const { symbol, bias, verdict, note, signalId, signalAsOf, source, agentVotes } = payload;

    if (typeof symbol !== 'string' || !/^[A-Za-z0-9&-]{1,20}$/.test(symbol.trim())) {
        return { ok: false, status: 400, error: 'Symbol must be 1–20 characters (letters, numbers, & or -).' };
    }
    if (!ALLOWED_BIASES.includes(bias)) {
        return { ok: false, status: 400, error: 'Bias must be bullish, bearish, or neutral.' };
    }
    if (!ALLOWED_VERDICTS.includes(verdict)) {
        return { ok: false, status: 400, error: 'Verdict must be agree, disagree, or uncertain.' };
    }

    const cleanSymbol = symbol.trim().toUpperCase();
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : null;
    const cleanSignalId = typeof signalId === 'string' && signalId.trim() ? signalId.trim().slice(0, 80) : null;
    const cleanSignalAsOf = typeof signalAsOf === 'string' && /^\d{4}-\d{2}-\d{2}/.test(signalAsOf.trim())
        ? signalAsOf.trim().slice(0, 25)
        : null;
    const cleanSource = typeof source === 'string' && source.trim()
        ? source.trim().slice(0, 40)
        : 'manual';
    const votes = sanitizeAgentVotes(agentVotes);

    const dedupKey = [
        cleanSymbol,
        bias,
        verdict,
        cleanSignalAsOf || '',
        (cleanNote || '').toLowerCase(),
    ].join('|');

    return {
        ok: true,
        record: {
            symbol: cleanSymbol,
            bias,
            verdict,
            note: cleanNote || null,
            signalId: cleanSignalId,
            signalAsOf: cleanSignalAsOf,
            source: cleanSource,
            agentVotes: votes,
            agentVotesJson: votes ? JSON.stringify(votes) : null,
            dedupKey,
            completeness: {
                hasNote: Boolean(cleanNote),
                hasProvenance: Boolean(cleanSignalAsOf || votes),
            },
        },
    };
}

export function isDuplicateFeedback(db, record) {
    if (!record?.dedupKey) return false;
    const existing = db.prepare(`
        SELECT id, created_at FROM signal_feedback
        WHERE dedup_key = ?
          AND validation_status != 'rejected'
          AND datetime(created_at) >= datetime('now', '-24 hours')
        ORDER BY id DESC LIMIT 1
    `).get(record.dedupKey);
    return Boolean(existing);
}

export function hydrateFeedbackRow(row) {
    if (!row) return null;
    let agentVotes = null;
    if (row.agent_votes_json) {
        try {
            agentVotes = JSON.parse(row.agent_votes_json);
        } catch {
            agentVotes = null;
        }
    }
    return {
        id: row.id,
        symbol: row.symbol,
        bias: row.bias,
        verdict: row.verdict,
        note: row.note,
        signalId: row.signal_id ?? null,
        signalAsOf: row.signal_as_of ?? null,
        source: row.source ?? 'manual',
        agentVotes,
        validationStatus: row.validation_status ?? 'pending',
        validationNote: row.validation_note ?? null,
        validatedAt: row.validated_at ?? null,
        created_at: row.created_at,
        completeness: {
            hasNote: Boolean(row.note),
            hasProvenance: Boolean(row.signal_as_of || agentVotes),
        },
    };
}

export function logAudit(db, action, detail, actor = 'system') {
    db.prepare('INSERT INTO learning_audit_log (action, actor, detail_json) VALUES (?, ?, ?)').run(
        action,
        actor,
        JSON.stringify(detail ?? {})
    );
}
