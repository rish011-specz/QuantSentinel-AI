// server/features/feedback/routes.js
// Signal Review (HITL) & Stage-2 Continual Weight Adaptation API (mounted at /api/feedback).

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
    ALLOWED_VALIDATION_STATUSES,
    hydrateFeedbackRow,
    initFeedbackSchema,
    isDuplicateFeedback,
    logAudit,
    validateFeedbackInput,
} from './processor.js';
import {
    MIN_VALIDATED_SAMPLES,
    ensureBaselineWeights,
    getActiveWeights,
    listAuditLog,
    listLearningRuns,
    listWeightVersions,
    rollbackWeights,
    runLearningCycle,
} from './learner.js';
import mlServiceConfig from '../../config/mlService.cjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_FILE = path.resolve(__dirname, '../../data/feedback.db');
const { getMlServiceUrl } = mlServiceConfig;

export function createFeedbackRouter({
    dbPath = process.env.QS_FEEDBACK_DB_PATH || DEFAULT_DB_FILE,
    mlUrl = getMlServiceUrl(),
    syncRag = true,
    onSyncRag = null,
} = {}) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new DatabaseSync(dbPath);
    initFeedbackSchema(db);
    ensureBaselineWeights(db);

    const insert = db.prepare(`
        INSERT INTO signal_feedback (
            symbol, bias, verdict, note, signal_id, signal_as_of, source, agent_votes_json, dedup_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const byId = db.prepare('SELECT * FROM signal_feedback WHERE id = ?');
    const recent = db.prepare('SELECT * FROM signal_feedback ORDER BY id DESC LIMIT 100');
    const summary = db.prepare('SELECT bias, verdict, COUNT(*) AS n FROM signal_feedback GROUP BY bias, verdict');

    const router = express.Router();

    function computeStats() {
        const rows = db.prepare('SELECT * FROM signal_feedback').all().map(hydrateFeedbackRow);
        const validated = rows.filter((r) => r.validationStatus === 'validated').length;
        const pending = rows.filter((r) => r.validationStatus === 'pending').length;
        const rejected = rows.filter((r) => r.validationStatus === 'rejected').length;
        const uncertain = rows.filter((r) => r.verdict === 'uncertain').length;
        const eligibleForLearning = rows.filter(
            (r) =>
                r.validationStatus === 'validated' &&
                (r.verdict === 'agree' || r.verdict === 'disagree') &&
                (r.bias === 'bullish' || r.bias === 'bearish') &&
                r.agentVotes !== null
        ).length;
        return {
            total: rows.length,
            validated,
            pending,
            rejected,
            uncertain,
            eligibleForLearning,
            minRequiredForLearning: MIN_VALIDATED_SAMPLES,
        };
    }

    router.post('/', async (req, res) => {
        const parsed = validateFeedbackInput(req.body ?? {});
        if (!parsed.ok) return res.status(parsed.status).json({ error: parsed.error });

        const rec = parsed.record;
        if (isDuplicateFeedback(db, rec)) {
            return res.status(409).json({
                error: 'Duplicate feedback detected for the same symbol, bias, verdict, signal date, and note within 24 hours.',
            });
        }

        const info = insert.run(
            rec.symbol,
            rec.bias,
            rec.verdict,
            rec.note,
            rec.signalId,
            rec.signalAsOf,
            rec.source,
            rec.agentVotesJson,
            rec.dedupKey
        );
        const saved = hydrateFeedbackRow(byId.get(info.lastInsertRowid));
        logAudit(db, 'SUBMIT', { id: saved.id, symbol: saved.symbol, bias: saved.bias, verdict: saved.verdict, source: saved.source }, 'reviewer');

        let ragSynced = false;
        if (syncRag && saved) {
            try {
                if (onSyncRag) {
                    await onSyncRag(saved);
                    ragSynced = true;
                } else if (mlUrl) {
                    const r = await fetch(`${mlUrl}/rag/feedback`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            id: saved.id,
                            symbol: saved.symbol,
                            bias: saved.bias,
                            verdict: saved.verdict,
                            note: saved.note,
                            created_at: saved.created_at,
                        }),
                        signal: AbortSignal.timeout(1500),
                    });
                    ragSynced = r.ok;
                }
            } catch {
                ragSynced = false;
            }
        }

        res.json({ ok: true, id: Number(info.lastInsertRowid), ragSynced, record: saved });
    });

    router.get('/', (req, res) => {
        const feedback = recent.all().map(hydrateFeedbackRow);
        res.json({ feedback, summary: summary.all(), stats: computeStats() });
    });

    router.patch('/:id/validate', (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid feedback id.' });

        const existing = byId.get(id);
        if (!existing) return res.status(404).json({ error: 'Feedback record not found.' });

        const { validationStatus, validationNote } = req.body ?? {};
        if (!['validated', 'rejected'].includes(validationStatus)) {
            return res.status(400).json({ error: `validationStatus must be one of: ${ALLOWED_VALIDATION_STATUSES.slice(1).join(', ')}.` });
        }
        const cleanNote = typeof validationNote === 'string' ? validationNote.trim().slice(0, 300) : null;
        db.prepare(`
            UPDATE signal_feedback
            SET validation_status = ?, validation_note = ?, validated_at = datetime('now')
            WHERE id = ?
        `).run(validationStatus, cleanNote || null, id);

        const updated = hydrateFeedbackRow(byId.get(id));
        logAudit(db, validationStatus === 'validated' ? 'VALIDATE' : 'REJECT_FEEDBACK', { id, validationNote: cleanNote }, 'reviewer');
        res.json({ ok: true, record: updated, stats: computeStats() });
    });

    router.get('/learning/status', (req, res) => {
        res.json({
            stats: computeStats(),
            activeWeights: getActiveWeights(db),
            weightVersions: listWeightVersions(db),
            learningRuns: listLearningRuns(db),
            auditLog: listAuditLog(db, 30),
        });
    });

    router.post('/learning/run', (req, res) => {
        try {
            const applyIfValid = req.body?.applyIfValid !== false;
            const run = runLearningCycle(db, { applyIfValid, actor: 'reviewer' });
            res.json({
                ok: true,
                run,
                activeWeights: getActiveWeights(db),
                weightVersions: listWeightVersions(db),
                stats: computeStats(),
            });
        } catch (err) {
            res.status(500).json({ error: 'Learning cycle failed.', detail: err.message });
        }
    });

    router.post('/learning/rollback', (req, res) => {
        const targetVersion = Number(req.body?.targetVersion);
        if (!Number.isInteger(targetVersion) || targetVersion <= 0) {
            return res.status(400).json({ error: 'targetVersion must be a positive integer.' });
        }
        const active = rollbackWeights(db, targetVersion, 'reviewer');
        if (!active) return res.status(404).json({ error: `Weight configuration v${targetVersion} not found.` });
        res.json({
            ok: true,
            activeWeights: active,
            weightVersions: listWeightVersions(db),
            auditLog: listAuditLog(db, 30),
        });
    });

    router.getActiveWeights = () => getActiveWeights(db);
    router.closeDb = () => db.close();
    return router;
}
