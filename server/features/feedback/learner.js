// server/features/feedback/learner.js
// Controlled, explainable Human-in-the-Loop (HITL) consensus weight adaptation engine.
// Safety guarantees:
//   - Directional weights only adjust rules, lstm, and sentiment within [0.15, 0.65], sum = 1.0.
//   - Max single-step adjustment per run = +/-0.05 before simplex renormalization.
//   - Minimum validated feedback sample requirement (MIN_VALIDATED_SAMPLES = 10) + holdout >= 4.
//   - Chronological 60/40 calibration/holdout split prevents lookahead leakage.
//   - Risk Guardrail (R in {0, 1}) is NEVER part of weights and CANNOT be bypassed or weakened.

import { hydrateFeedbackRow, logAudit } from './processor.js';

export const ENGINE_VERSION = 'hitl-learner-v1.0';
export const DEFAULT_WEIGHTS = Object.freeze({ rules: 0.4, lstm: 0.3, sentiment: 0.3 });
export const MIN_WEIGHT = 0.15;
export const MAX_WEIGHT = 0.65;
export const MAX_DELTA = 0.05;
export const LEARNING_RATE = 0.1;
export const MIN_VALIDATED_SAMPLES = 10;
export const MIN_HOLDOUT_SAMPLES = 4;

const AGENTS = ['rules', 'lstm', 'sentiment'];
const round4 = (v) => Math.round((v + Number.EPSILON) * 10000) / 10000;

export function ensureBaselineWeights(db) {
    const count = db.prepare('SELECT COUNT(*) AS n FROM consensus_weights').get().n;
    if (count === 0) {
        db.prepare(`
            INSERT INTO consensus_weights (version, rules, lstm, sentiment, source, reason, is_active)
            VALUES (1, ?, ?, ?, 'baseline', 'Default initial baseline configuration', 1)
        `).run(DEFAULT_WEIGHTS.rules, DEFAULT_WEIGHTS.lstm, DEFAULT_WEIGHTS.sentiment);
    }
}

export function getActiveWeights(db) {
    ensureBaselineWeights(db);
    const row = db
        .prepare('SELECT * FROM consensus_weights WHERE is_active = 1 ORDER BY id DESC LIMIT 1')
        .get();
    return {
        version: row.version,
        rules: row.rules,
        lstm: row.lstm,
        sentiment: row.sentiment,
        source: row.source,
        reason: row.reason,
        learningRunId: row.learning_run_id ?? null,
        createdAt: row.created_at,
    };
}

export function listWeightVersions(db, limit = 25) {
    ensureBaselineWeights(db);
    return db
        .prepare('SELECT * FROM consensus_weights ORDER BY version DESC LIMIT ?')
        .all(limit)
        .map((r) => ({
            version: r.version,
            rules: r.rules,
            lstm: r.lstm,
            sentiment: r.sentiment,
            source: r.source,
            reason: r.reason,
            isActive: r.is_active === 1,
            learningRunId: r.learning_run_id ?? null,
            createdAt: r.created_at,
        }));
}

// Projects arbitrary weights onto bounded simplex [minW, maxW] with sum = 1.0
export function projectBoundedSimplex(raw, minW = MIN_WEIGHT, maxW = MAX_WEIGHT) {
    const fixed = new Set();
    const out = { ...raw };

    for (let iter = 0; iter < 10; iter++) {
        let fixedSum = 0;
        const free = [];
        for (const k of AGENTS) {
            if (fixed.has(k)) fixedSum += out[k];
            else free.push(k);
        }
        if (free.length === 0) break;

        const targetFreeSum = 1 - fixedSum;
        const curFreeSum = free.reduce((s, k) => s + Math.max(0, Number(out[k]) || 0), 0);
        for (const k of free) {
            out[k] = curFreeSum > 0
                ? (Math.max(0, Number(out[k]) || 0) / curFreeSum) * targetFreeSum
                : targetFreeSum / free.length;
        }

        let clamped = false;
        for (const k of free) {
            if (out[k] < minW - 1e-9) {
                out[k] = minW;
                fixed.add(k);
                clamped = true;
            } else if (out[k] > maxW + 1e-9) {
                out[k] = maxW;
                fixed.add(k);
                clamped = true;
            }
        }
        if (!clamped) break;
    }

    // Round cleanly to 4 decimals while preserving exact sum = 1.0000
    out.rules = round4(out.rules);
    out.lstm = round4(out.lstm);
    out.sentiment = round4(1 - out.rules - out.lstm);
    return out;
}

// Evaluates how well a single agent's directional vote (+1 / 0 / -1) matched validated feedback.
export function scoreAgentOnRecord(agentVote, bias, verdict) {
    if (agentVote !== 1 && agentVote !== -1 && agentVote !== 0) return null;
    if (verdict === 'uncertain') return null;
    if (bias !== 'bullish' && bias !== 'bearish') return null;

    const signalDir = bias === 'bullish' ? 1 : -1;
    if (verdict === 'agree') {
        if (agentVote === signalDir) return 1;
        if (agentVote === -signalDir) return 0;
        return 0.5;
    }
    // Validated disagreement: opposing the flawed bias gets credit; echoing it gets 0
    if (agentVote === -signalDir) return 1;
    if (agentVote === signalDir) return 0;
    return 0.5;
}

// Weighted consensus directional verdict (mirrors ml-service/consensus.py decide_node math).
export function weightedDirection(agentVotes, weights) {
    if (!agentVotes) return 0;
    let activeWeightSum = 0;
    let weightedSum = 0;

    for (const k of AGENTS) {
        const v = agentVotes[k];
        if (v === 1 || v === -1 || v === 0) {
            const w = Number(weights[k]) || 0;
            activeWeightSum += w;
            weightedSum += w * v;
        }
    }
    if (activeWeightSum <= 0) return 0;
    const score = weightedSum / activeWeightSum;
    if (score >= 0.2) return 1;
    if (score <= -0.2) return -1;
    return 0;
}

export function evaluateWeightsOnHoldout(holdoutRows, weights) {
    if (!holdoutRows.length) return { count: 0, accuracy: null, consistency: null };
    let matches = 0;
    let consistent = 0;

    for (const row of holdoutRows) {
        const signalDir = row.bias === 'bullish' ? 1 : row.bias === 'bearish' ? -1 : 0;
        const predDir = weightedDirection(row.agentVotes, weights);
        const expectedAgreement = row.verdict === 'agree' ? signalDir : -signalDir;

        if (predDir !== 0 && predDir === expectedAgreement) matches += 1;
        else if (row.verdict === 'disagree' && predDir !== signalDir) matches += 0.5;

        if (predDir !== 0 && predDir === signalDir && row.verdict === 'agree') consistent += 1;
        if (predDir !== signalDir && row.verdict === 'disagree') consistent += 1;
    }

    return {
        count: holdoutRows.length,
        accuracy: round4(matches / holdoutRows.length),
        consistency: round4(consistent / holdoutRows.length),
    };
}

// Chronological key: the date of the SIGNAL being reviewed (signalAsOf), falling back to when the review was saved.
export function chronologicalKey(row) {
    const signalDate = typeof row.signalAsOf === 'string' && row.signalAsOf ? row.signalAsOf.slice(0, 10) : null;
    const savedDate = typeof row.created_at === 'string' ? row.created_at.slice(0, 10) : '';
    return signalDate || savedDate;
}

// Oldest signal first. Ties keep review order (id), so the split can never put a later signal in calibration.
export function sortChronologically(rows) {
    return [...rows].sort((a, b) => {
        const ka = chronologicalKey(a);
        const kb = chronologicalKey(b);
        if (ka < kb) return -1;
        if (ka > kb) return 1;
        return a.id - b.id;
    });
}

// Promotion rule: both metrics finite, neither may fall, and at least one must strictly improve.
export function shouldPromote(base, proposed) {
    const nums = [base?.accuracy, base?.consistency, proposed?.accuracy, proposed?.consistency];
    if (!nums.every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
    if (proposed.accuracy < base.accuracy) return false;
    if (proposed.consistency < base.consistency) return false;
    return proposed.accuracy > base.accuracy || proposed.consistency > base.consistency;
}

export function proposeWeights(currentWeights, calibrationRows) {
    const perf = {};
    const validMeans = [];

    for (const k of AGENTS) {
        const scores = calibrationRows
            .map((r) => scoreAgentOnRecord(r.agentVotes?.[k], r.bias, r.verdict))
            .filter((s) => s !== null);
        if (scores.length > 0) {
            const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
            perf[k] = { samples: scores.length, score: round4(mean) };
            validMeans.push(mean);
        } else {
            perf[k] = { samples: 0, score: null };
        }
    }

    const overallMean = validMeans.length > 0
        ? validMeans.reduce((a, b) => a + b, 0) / validMeans.length
        : 0.5;

    const raw = {};
    for (const k of AGENTS) {
        const adv = perf[k].score !== null ? perf[k].score - overallMean : 0;
        const delta = Math.max(-MAX_DELTA, Math.min(MAX_DELTA, LEARNING_RATE * adv));
        raw[k] = (Number(currentWeights[k]) || DEFAULT_WEIGHTS[k]) + delta;
    }

    const normalized = projectBoundedSimplex(raw, MIN_WEIGHT, MAX_WEIGHT);
    return { proposed: normalized, agentPerformance: perf };
}

export function runLearningCycle(db, { applyIfValid = true, actor = 'reviewer' } = {}) {
    const current = getActiveWeights(db);
    const prevWeights = { rules: current.rules, lstm: current.lstm, sentiment: current.sentiment };

    const allRows = db.prepare('SELECT * FROM signal_feedback ORDER BY id ASC').all().map(hydrateFeedbackRow);
    const eligible = sortChronologically(
        allRows.filter(
            (r) =>
                r.validationStatus === 'validated' &&
                (r.verdict === 'agree' || r.verdict === 'disagree') &&
                (r.bias === 'bullish' || r.bias === 'bearish') &&
                r.agentVotes !== null
        )
    );

    const periodStart = eligible.length ? chronologicalKey(eligible[0]) : null;
    const periodEnd = eligible.length ? chronologicalKey(eligible[eligible.length - 1]) : null;
    const limitations =
        'Evaluates agreement against validated historical human labels only (not future market returns). Small sample sizes and Risk Guardrail vetoes (R=0) remain independent of learned weights.';

    if (eligible.length < MIN_VALIDATED_SAMPLES) {
        const reason = `Insufficient validated directional feedback with agent provenance: ${eligible.length} available, need at least ${MIN_VALIDATED_SAMPLES}. Keeping v${current.version} unchanged.`;
        const info = db.prepare(`
            INSERT INTO learning_runs (
                engine_version, previous_version, previous_weights_json, proposed_weights_json, applied_weights_json,
                applied_version, total_feedback_count, validated_feedback_count, calibration_count, eval_count,
                eval_period_start, eval_period_end, baseline_accuracy, adapted_accuracy, baseline_consistency, adapted_consistency,
                validation_result, applied, reason, limitations
            ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 0, 0, ?, ?, NULL, NULL, NULL, NULL, 'REJECTED_INSUFFICIENT_DATA', 0, ?, ?)
        `).run(
            ENGINE_VERSION,
            current.version,
            JSON.stringify(prevWeights),
            JSON.stringify(prevWeights),
            JSON.stringify(prevWeights),
            allRows.length,
            eligible.length,
            periodStart,
            periodEnd,
            reason,
            limitations
        );
        logAudit(db, 'LEARN_RUN', { runId: Number(info.lastInsertRowid), result: 'REJECTED_INSUFFICIENT_DATA', eligible: eligible.length }, actor);
        return getLearningRunById(db, Number(info.lastInsertRowid));
    }

    // Chronological split: earliest 60% calibration, latest 40% (minimum 4) holdout
    const calEnd = Math.min(eligible.length - MIN_HOLDOUT_SAMPLES, Math.max(1, Math.floor(eligible.length * 0.6)));
    const calibrationRows = eligible.slice(0, calEnd);
    const holdoutRows = eligible.slice(calEnd);

    const { proposed, agentPerformance } = proposeWeights(prevWeights, calibrationRows);
    const baseEval = evaluateWeightsOnHoldout(holdoutRows, prevWeights);
    const propEval = evaluateWeightsOnHoldout(holdoutRows, proposed);

    const promote = shouldPromote(baseEval, propEval);
    let validationResult;
    let applied = 0;
    let appliedWeights = prevWeights;
    let appliedVersion = null;
    let reason;

    if (!promote) {
        validationResult = 'REJECTED_NO_IMPROVEMENT';
        reason = `Holdout did not strictly improve without regressing (accuracy ${(baseEval.accuracy * 100).toFixed(1)}% -> ${(propEval.accuracy * 100).toFixed(1)}%, consistency ${(baseEval.consistency * 100).toFixed(1)}% -> ${(propEval.consistency * 100).toFixed(1)}%). Kept weights v${current.version}.`;
    } else if (!applyIfValid) {
        validationResult = 'DRY_RUN';
        reason = `Dry-run evaluation passed holdout (${(propEval.accuracy * 100).toFixed(1)}% vs baseline ${(baseEval.accuracy * 100).toFixed(1)}%); changes not applied.`;
    } else {
        validationResult = 'APPLIED';
        applied = 1;
        appliedWeights = proposed;
        reason = `Validated on ${calibrationRows.length} calibration + ${holdoutRows.length} chronological holdout reviews (holdout ${(baseEval.accuracy * 100).toFixed(1)}% -> ${(propEval.accuracy * 100).toFixed(1)}%).`;
    }

    db.exec('BEGIN');
    try {
        const runInfo = db.prepare(`
            INSERT INTO learning_runs (
                engine_version, previous_version, previous_weights_json, proposed_weights_json, applied_weights_json,
                applied_version, total_feedback_count, validated_feedback_count, calibration_count, eval_count,
                eval_period_start, eval_period_end, baseline_accuracy, adapted_accuracy, baseline_consistency, adapted_consistency,
                validation_result, applied, reason, limitations
            ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            ENGINE_VERSION,
            current.version,
            JSON.stringify(prevWeights),
            JSON.stringify(proposed),
            JSON.stringify(appliedWeights),
            allRows.length,
            eligible.length,
            calibrationRows.length,
            holdoutRows.length,
            periodStart,
            periodEnd,
            baseEval.accuracy,
            propEval.accuracy,
            baseEval.consistency,
            propEval.consistency,
            validationResult,
            applied,
            reason,
            limitations
        );
        const runId = Number(runInfo.lastInsertRowid);

        if (applied === 1) {
            const nextVer = db.prepare('SELECT COALESCE(MAX(version), 0) + 1 AS v FROM consensus_weights').get().v;
            db.prepare('UPDATE consensus_weights SET is_active = 0').run();
            db.prepare(`
                INSERT INTO consensus_weights (version, rules, lstm, sentiment, source, reason, is_active, learning_run_id)
                VALUES (?, ?, ?, ?, 'learned', ?, 1, ?)
            `).run(nextVer, proposed.rules, proposed.lstm, proposed.sentiment, reason, runId);
            db.prepare('UPDATE learning_runs SET applied_version = ? WHERE id = ?').run(nextVer, runId);
            appliedVersion = nextVer;
        }

        logAudit(db, 'LEARN_RUN', { runId, validationResult, appliedVersion, agentPerformance }, actor);
        db.exec('COMMIT');
        return getLearningRunById(db, runId);
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }
}

export function rollbackWeights(db, targetVersion, actor = 'reviewer') {
    ensureBaselineWeights(db);
    const target = db.prepare('SELECT * FROM consensus_weights WHERE version = ?').get(Number(targetVersion));
    if (!target) return null;

    const current = getActiveWeights(db);
    const nextVer = db.prepare('SELECT COALESCE(MAX(version), 0) + 1 AS v FROM consensus_weights').get().v;
    const reason = `Rolled back from v${current.version} to configuration from v${target.version}.`;

    db.exec('BEGIN');
    try {
        db.prepare('UPDATE consensus_weights SET is_active = 0').run();
        db.prepare(`
            INSERT INTO consensus_weights (version, rules, lstm, sentiment, source, reason, is_active)
            VALUES (?, ?, ?, ?, 'rollback', ?, 1)
        `).run(nextVer, target.rules, target.lstm, target.sentiment, reason);
        logAudit(db, 'ROLLBACK', { fromVersion: current.version, restoredFromVersion: target.version, newVersion: nextVer }, actor);
        db.exec('COMMIT');
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }

    return getActiveWeights(db);
}

export function getLearningRunById(db, id) {
    const r = db.prepare('SELECT * FROM learning_runs WHERE id = ?').get(id);
    if (!r) return null;
    return {
        id: r.id,
        engineVersion: r.engine_version,
        previousVersion: r.previous_version,
        previousWeights: JSON.parse(r.previous_weights_json),
        proposedWeights: JSON.parse(r.proposed_weights_json),
        appliedWeights: JSON.parse(r.applied_weights_json),
        appliedVersion: r.applied_version ?? null,
        totalFeedbackCount: r.total_feedback_count,
        validatedFeedbackCount: r.validated_feedback_count,
        calibrationCount: r.calibration_count,
        evalCount: r.eval_count,
        evalPeriodStart: r.eval_period_start,
        evalPeriodEnd: r.eval_period_end,
        baselineAccuracy: r.baseline_accuracy,
        adaptedAccuracy: r.adapted_accuracy,
        baselineConsistency: r.baseline_consistency,
        adaptedConsistency: r.adapted_consistency,
        validationResult: r.validation_result,
        applied: r.applied === 1,
        reason: r.reason,
        limitations: r.limitations,
        createdAt: r.created_at,
    };
}

export function listLearningRuns(db, limit = 25) {
    return db
        .prepare('SELECT id FROM learning_runs ORDER BY id DESC LIMIT ?')
        .all(limit)
        .map((r) => getLearningRunById(db, r.id));
}

export function listAuditLog(db, limit = 50) {
    return db
        .prepare('SELECT * FROM learning_audit_log ORDER BY id DESC LIMIT ?')
        .all(limit)
        .map((r) => ({
            id: r.id,
            action: r.action,
            actor: r.actor,
            detail: JSON.parse(r.detail_json),
            createdAt: r.created_at,
        }));
}
