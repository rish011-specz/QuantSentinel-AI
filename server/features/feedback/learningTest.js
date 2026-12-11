// server/features/feedback/learningTest.js
// Dedicated tests for Objective 3 Stage-2 HITL Continual Learning Engine on isolated temporary SQLite DBs.
// Covers all Phase 2G acceptance criteria: validation, duplicates, uncertain feedback, schema migration,
// insufficient samples, weight normalization & bounds, chronological evaluation, persistence, rollback, and audit logs.

import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
    DEFAULT_WEIGHTS,
    MAX_DELTA,
    MAX_WEIGHT,
    MIN_WEIGHT,
    chronologicalKey,
    projectBoundedSimplex,
    proposeWeights,
    runLearningCycle,
    shouldPromote,
    sortChronologically,
    weightedDirection,
} from './learner.js';
import { initFeedbackSchema, sanitizeAgentVotes } from './processor.js';
import { createFeedbackRouter } from './routes.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-hitl-learn-'));
const dbPath = path.join(dir, 'feedback.db');

function serve(router) {
    const app = express();
    app.use(express.json());
    app.use('/api/feedback', router);
    const server = app.listen(0);
    return new Promise((r) => server.once('listening', () => r(server)));
}

let router;
let server;

try {
    // 1. Safe migration of legacy signal_feedback schema without losing data
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
        CREATE TABLE signal_feedback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol TEXT NOT NULL,
            bias TEXT NOT NULL,
            verdict TEXT NOT NULL CHECK (verdict IN ('agree','disagree')),
            note TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO signal_feedback (symbol, bias, verdict, note) VALUES ('TCS', 'bullish', 'agree', 'Legacy row');
    `);
    legacyDb.close();

    // 2. Pure math invariants: bounds [0.15, 0.65], exact normalization sum = 1.0
    const bounded = projectBoundedSimplex({ rules: 0.99, lstm: 0.01, sentiment: 0.01 });
    assert.ok(bounded.rules <= MAX_WEIGHT && bounded.rules >= MIN_WEIGHT);
    assert.ok(bounded.lstm <= MAX_WEIGHT && bounded.lstm >= MIN_WEIGHT);
    assert.ok(bounded.sentiment <= MAX_WEIGHT && bounded.sentiment >= MIN_WEIGHT);
    assert.ok(Math.abs(bounded.rules + bounded.lstm + bounded.sentiment - 1) < 1e-6);
    assert.deepEqual(projectBoundedSimplex({ ...DEFAULT_WEIGHTS }), DEFAULT_WEIGHTS);

    // Step limit check: even with extreme 100% vs 0% calibration scores, step per cycle stays <= MAX_DELTA (plus tiny simplex norm rounding)
    const extremeCal = Array.from({ length: 6 }, () => ({
        bias: 'bullish',
        verdict: 'agree',
        agentVotes: { rules: 1, lstm: -1, sentiment: -1 },
    }));
    const { proposed: stepCheck } = proposeWeights(DEFAULT_WEIGHTS, extremeCal);
    assert.ok(Math.abs(stepCheck.rules - DEFAULT_WEIGHTS.rules) <= MAX_DELTA + 0.01);
    assert.ok(Math.abs(stepCheck.rules + stepCheck.lstm + stepCheck.sentiment - 1) < 1e-6);

    // Invalid agentVotes sanitization check
    assert.equal(sanitizeAgentVotes({ rules: 99, lstm: 'bad', sentiment: null }), null);
    assert.deepEqual(sanitizeAgentVotes({ rules: 1, lstm: 'bad', sentiment: -1, riskApproved: false }), {
        rules: 1, lstm: null, sentiment: -1, riskApproved: false,
    });
    console.log('PASS: 1 - bounded simplex, max-step delta, vote sanitization, and legacy schema setup');

    router = createFeedbackRouter({ dbPath, syncRag: false });
    server = await serve(router);
    const base = `http://127.0.0.1:${server.address().port}/api/feedback`;

    // Verify legacy row preserved and baseline weights initialized
    const initList = await (await fetch(base)).json();
    assert.equal(initList.feedback.length, 1);
    assert.equal(initList.feedback[0].note, 'Legacy row');
    assert.equal(initList.feedback[0].validationStatus, 'pending');

    // 3. Uncertain feedback + duplicate rejection (409)
    const uRes = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            symbol: 'RELIANCE',
            bias: 'bullish',
            verdict: 'uncertain',
            signalAsOf: '2026-12-01',
            note: 'Conflicting volume',
        }),
    });
    assert.equal(uRes.status, 200);

    const dupRes = await fetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            symbol: 'RELIANCE',
            bias: 'bullish',
            verdict: 'uncertain',
            signalAsOf: '2026-12-01',
            note: 'Conflicting volume',
        }),
    });
    assert.equal(dupRes.status, 409);
    console.log('PASS: 2 - uncertain feedback accepted and exact duplicates rejected (409)');

    // 4. Learning refused cleanly on insufficient validated samples
    const earlyRun = await (await fetch(`${base}/learning/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyIfValid: true }),
    })).json();
    assert.equal(earlyRun.run.validationResult, 'REJECTED_INSUFFICIENT_DATA');
    assert.equal(earlyRun.run.applied, false);
    assert.equal(earlyRun.activeWeights.version, 1);
    console.log('PASS: 3 - insufficient data guard preserves baseline weights');

    // 5. Seed 12 validated provenance-tracked reviews, all 'agree' on bullish signals.
    // First 7 (calibration): Rules voted +1, LSTM abstained (0), Sentiment opposed (-1) -> Rules was the reliable agent.
    // Last 5 (holdout): Rules +1, LSTM unavailable (null), Sentiment -1. Under the baseline weights (0.4/0.3/0.3) the
    // weighted score is only +0.143, below the +0.2 threshold, so the baseline misses every one of them. Under the
    // adapted weights (Rules up, Sentiment down) the score is +0.286, so the adapted weights get them right.
    // The adapted weights therefore STRICTLY improve both holdout accuracy and consistency.
    const syms = ['TCS', 'INFY', 'HDFCBANK', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR', 'WIPRO', 'AXISBANK', 'KOTAKBANK'];
    for (let i = 0; i < syms.length; i++) {
        const sub = await (await fetch(base, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                symbol: syms[i],
                bias: 'bullish',
                verdict: 'agree',
                signalAsOf: `2026-11-${String(10 + i).padStart(2, '0')}`,
                source: 'consensus',
                note: `Rules aligned cleanly #${i}`,
                agentVotes: { rules: 1, lstm: i < 7 ? 0 : null, sentiment: -1, riskApproved: true },
            }),
        })).json();
        assert.equal(sub.ok, true);
        const val = await (await fetch(`${base}/${sub.id}/validate`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ validationStatus: 'validated' }),
        })).json();
        assert.equal(val.record.validationStatus, 'validated');
    }

    // Check chronological adaptation evaluates and increases Rules weight strictly within bounds & step limits
    const runRes = await (await fetch(`${base}/learning/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyIfValid: true }),
    })).json();
    assert.equal(runRes.run.validationResult, 'APPLIED');
    assert.equal(runRes.run.applied, true);
    assert.equal(runRes.run.calibrationCount, 7);
    assert.equal(runRes.run.evalCount, 5);
    assert.ok(runRes.activeWeights.version === 2);
    assert.ok(runRes.activeWeights.rules > DEFAULT_WEIGHTS.rules);
    assert.ok(Math.abs(runRes.activeWeights.rules + runRes.activeWeights.lstm + runRes.activeWeights.sentiment - 1) < 1e-6);
    assert.equal(runRes.run.baselineAccuracy, 0);
    assert.equal(runRes.run.baselineConsistency, 0);
    assert.equal(runRes.run.adaptedAccuracy, 1);
    assert.equal(runRes.run.adaptedConsistency, 1);
    assert.ok(runRes.run.adaptedAccuracy > runRes.run.baselineAccuracy, 'promotion needs a strict improvement');
    assert.ok(runRes.run.adaptedConsistency > runRes.run.baselineConsistency);
    assert.equal(runRes.run.evalPeriodStart, '2026-11-10');
    assert.equal(runRes.run.evalPeriodEnd, '2026-11-21');
    console.log('PASS: 4 - weights adapted only because the holdout strictly improved (0% -> 100%), with bounds and normalization');

    // 6. Rollback to v1 & verify persistence across restart + Risk Guardrail direction neutrality
    const badRb = await fetch(`${base}/learning/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetVersion: 999 }),
    });
    assert.equal(badRb.status, 404);

    const rbRes = await (await fetch(`${base}/learning/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetVersion: 1 }),
    })).json();
    assert.equal(rbRes.activeWeights.version, 3);
    assert.equal(rbRes.activeWeights.source, 'rollback');
    assert.equal(rbRes.activeWeights.rules, DEFAULT_WEIGHTS.rules);

    // Risk Guardrail is NEVER part of weightedDirection (weights only cover rules/lstm/sentiment)
    assert.equal(weightedDirection({ rules: 1, lstm: 1, sentiment: 1, riskApproved: false }, rbRes.activeWeights), 1);

    await new Promise((r) => server.close(r));
    server = null;
    router.closeDb();
    router = null;

    router = createFeedbackRouter({ dbPath, syncRag: false });
    server = await serve(router);
    const portBase = `http://127.0.0.1:${server.address().port}/api/feedback`;
    const statusAfterRestart = await (await fetch(`${portBase}/learning/status`)).json();
    assert.equal(statusAfterRestart.activeWeights.version, 3);
    assert.equal(statusAfterRestart.weightVersions.length, 3);
    assert.equal(statusAfterRestart.learningRuns.length, 2);
    assert.ok(statusAfterRestart.auditLog.length >= 15);
    console.log('PASS: 5 - versioned rollback, SQLite restart persistence, and audit trail');

    // 7. Validation API error handling & dry-run mode
    assert.equal((await fetch(`${portBase}/abc/validate`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ validationStatus: 'validated' }) })).status, 400);
    assert.equal((await fetch(`${portBase}/99999/validate`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ validationStatus: 'validated' }) })).status, 404);
    assert.equal((await fetch(`${portBase}/1/validate`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ validationStatus: 'auto_accept' }) })).status, 400);
    assert.equal((await fetch(`${portBase}/learning/rollback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetVersion: -1 }) })).status, 400);

    const dryRun = await (await fetch(`${portBase}/learning/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyIfValid: false }),
    })).json();
    assert.equal(dryRun.run.validationResult, 'DRY_RUN');
    assert.equal(dryRun.run.applied, false);
    assert.equal(dryRun.activeWeights.version, 3);
    console.log('PASS: 6 - validation route errors (400/404) and dry-run non-mutating check');

    // 8. Degraded chronological holdout accuracy rejects promotion cleanly (REJECTED_NO_IMPROVEMENT)
    const degradeDb = new DatabaseSync(path.join(dir, 'degrade.db'));
    try {
        initFeedbackSchema(degradeDb);
        const ins = degradeDb.prepare(`
            INSERT INTO signal_feedback (symbol, bias, verdict, signal_as_of, source, agent_votes_json, validation_status)
            VALUES (?, 'bullish', ?, ?, 'consensus', ?, 'validated')
        `);
        for (let i = 0; i < 6; i++) {
            // Calibration slice favors rules (+1 agreed, lstm 0, sentiment -1) -> boosts rules to 0.45, sentiment to 0.25
            ins.run('TCS', 'agree', `2026-10-0${i + 1}`, JSON.stringify({ rules: 1, lstm: 0, sentiment: -1, riskApproved: true }));
        }
        for (let i = 0; i < 4; i++) {
            // Holdout slice reverses with lstm null: baseline +0.143 abstains (0.5), adapted +0.286 errs (+1 vs disagree -> 0.0)
            ins.run('TCS', 'disagree', `2026-11-0${i + 1}`, JSON.stringify({ rules: 1, lstm: null, sentiment: -1, riskApproved: true }));
        }
        const degradeRun = runLearningCycle(degradeDb, { applyIfValid: true, actor: 'qa-audit' });
        assert.equal(degradeRun.validationResult, 'REJECTED_NO_IMPROVEMENT');
        assert.equal(degradeRun.applied, false);
        assert.equal(degradeRun.appliedVersion, null);
        assert.ok(degradeRun.adaptedAccuracy < degradeRun.baselineAccuracy);
        assert.equal(degradeDb.prepare('SELECT version FROM consensus_weights WHERE is_active = 1').get().version, 1);
    } finally {
        degradeDb.close();
    }
    console.log('PASS: 7 - degraded chronological holdout blocks weight promotion cleanly (REJECTED_NO_IMPROVEMENT)');

    // ---- Promotion safety and chronological ordering (tests 8 to 12) ----------------------------------------------
    const memDb = (rows) => {
        const d = new DatabaseSync(':memory:');
        initFeedbackSchema(d);
        const ins = d.prepare(`
            INSERT INTO signal_feedback (symbol, bias, verdict, signal_as_of, source, agent_votes_json, validation_status, created_at)
            VALUES ('TCS', 'bullish', ?, ?, 'consensus', ?, 'validated', COALESCE(?, datetime('now')))
        `);
        for (const r of rows) ins.run(r.verdict, r.signalAsOf ?? null, JSON.stringify(r.votes), r.createdAt ?? null);
        return d;
    };
    const v = (rules, lstm, sentiment) => ({ rules, lstm, sentiment, riskApproved: true });
    const day = (month, n) => `2026-${month}-${String(n).padStart(2, '0')}`;
    // 6 calibration reviews that favour Rules: they move the weights to Rules 0.45 / LSTM 0.30 / Sentiment 0.25.
    const calibration = () => Array.from({ length: 6 }, (_, i) => ({ verdict: 'agree', signalAsOf: day('10', i + 1), votes: v(1, 0, -1) }));
    const holdout = (rows) => rows.map((r, i) => ({ signalAsOf: day('11', i + 1), ...r }));
    const baselineWeights = { rules: DEFAULT_WEIGHTS.rules, lstm: DEFAULT_WEIGHTS.lstm, sentiment: DEFAULT_WEIGHTS.sentiment };
    const expectKeptBaseline = (d, run) => {
        assert.equal(run.validationResult, 'REJECTED_NO_IMPROVEMENT');
        assert.equal(run.applied, false);
        assert.equal(run.appliedVersion, null);
        assert.deepEqual(run.appliedWeights, baselineWeights);
        const active = d.prepare('SELECT version, rules, lstm, sentiment FROM consensus_weights WHERE is_active = 1').all();
        assert.equal(active.length, 1);
        assert.deepEqual({ ...active[0] }, { version: 1, ...baselineWeights });
        assert.equal(d.prepare('SELECT COUNT(*) AS n FROM consensus_weights').get().n, 1, 'no new weight version may be written');
    };

    // 8. A 0% -> 0% tie must NOT be promoted (this is the case the old rule promoted)
    {
        const d = memDb([...calibration(), ...holdout(Array.from({ length: 4 }, () => ({ verdict: 'agree', votes: v(1, -1, -1) })))]);
        const run = runLearningCycle(d, { applyIfValid: true });
        assert.equal(run.baselineAccuracy, 0);
        assert.equal(run.adaptedAccuracy, 0);
        assert.equal(run.baselineConsistency, 0);
        assert.equal(run.adaptedConsistency, 0);
        expectKeptBaseline(d, run);
        d.close();
    }
    console.log('PASS: 8 - equal 0% holdout performance is rejected and the baseline weights and version are preserved');

    // 9. Equal non-zero performance (already 100%, nothing to improve) must also be rejected
    {
        const d = memDb([...calibration(), ...holdout(Array.from({ length: 4 }, () => ({ verdict: 'agree', votes: v(1, 1, 1) })))]);
        const run = runLearningCycle(d, { applyIfValid: true });
        assert.equal(run.baselineAccuracy, 1);
        assert.equal(run.adaptedAccuracy, 1);
        assert.equal(run.baselineConsistency, 1);
        assert.equal(run.adaptedConsistency, 1);
        expectKeptBaseline(d, run);
        d.close();
    }
    console.log('PASS: 9 - equal 100% holdout performance is rejected (no strict improvement)');

    // 10. Accuracy rises but consistency falls -> rejected (the old accuracy-only rule promoted this)
    {
        const rows = holdout([
            { verdict: 'disagree', votes: v(-1, 1, null) },
            { verdict: 'disagree', votes: v(-1, 0, 1) },
            { verdict: 'disagree', votes: v(-1, null, 1) },
            { verdict: 'disagree', votes: v(1, 0, -1) },
        ]);
        const d = memDb([...calibration(), ...rows]);
        const run = runLearningCycle(d, { applyIfValid: true });
        assert.equal(run.baselineAccuracy, 0.5);
        assert.equal(run.adaptedAccuracy, 0.75);
        assert.equal(run.baselineConsistency, 1);
        assert.equal(run.adaptedConsistency, 0.75);
        assert.ok(run.adaptedAccuracy > run.baselineAccuracy && run.adaptedConsistency < run.baselineConsistency);
        expectKeptBaseline(d, run);
        d.close();
    }
    console.log('PASS: 10 - better accuracy with worse consistency is rejected and the baseline is preserved');

    // 11. Chronological order follows the SIGNAL date (not the order reviews were saved), with created_at as the fallback
    {
        const octRows = Array.from({ length: 6 }, (_, i) => ({ verdict: 'agree', signalAsOf: day('10', i + 1), votes: v(1, -1, -1) }));
        const novRows = holdout(Array.from({ length: 4 }, () => ({ verdict: 'agree', votes: v(1, null, -1) })));

        const inOrder = runLearningCycle(memDb([...octRows, ...novRows]), { applyIfValid: true });
        // Same reviews, but the November signals were reviewed FIRST (lower ids) and the October signals afterwards.
        const outOfOrder = runLearningCycle(memDb([...novRows, ...octRows]), { applyIfValid: true });
        for (const run of [inOrder, outOfOrder]) {
            assert.equal(run.validationResult, 'APPLIED');
            assert.equal(run.calibrationCount, 6);
            assert.equal(run.evalCount, 4);
            assert.equal(run.evalPeriodStart, '2026-10-01');
            assert.equal(run.evalPeriodEnd, '2026-11-04');
            assert.equal(run.baselineAccuracy, 0);
            assert.equal(run.adaptedAccuracy, 1);
        }
        assert.deepEqual(outOfOrder.appliedWeights, inOrder.appliedWeights, 'the result must not depend on the order reviews were saved');

        // Reviews with no signal date fall back to the date they were saved, so two old reviews saved late still go first.
        const noDate = [
            { verdict: 'agree', signalAsOf: null, createdAt: '2026-09-02 10:00:00', votes: v(1, 0, -1) },
            { verdict: 'agree', signalAsOf: null, createdAt: '2026-09-01 10:00:00', votes: v(1, 0, -1) },
        ];
        const fallback = runLearningCycle(memDb([
            ...Array.from({ length: 4 }, (_, i) => ({ verdict: 'agree', signalAsOf: day('10', i + 1), votes: v(1, 0, -1) })),
            ...novRows,
            ...noDate,
        ]), { applyIfValid: true });
        assert.equal(fallback.validationResult, 'APPLIED');
        assert.equal(fallback.evalPeriodStart, '2026-09-01');
        assert.equal(fallback.evalPeriodEnd, '2026-11-04');

        // Pure ordering: oldest signal first, ties broken by review id, input not modified.
        const unsorted = [
            { id: 1, signalAsOf: '2026-12-05', created_at: '2026-12-06 09:00:00' },
            { id: 2, signalAsOf: '2026-12-01', created_at: '2026-12-06 09:05:00' },
            { id: 3, signalAsOf: null, created_at: '2026-12-03 10:00:00' },
            { id: 4, signalAsOf: '2026-12-05', created_at: '2026-12-06 09:10:00' },
        ];
        assert.deepEqual(sortChronologically(unsorted).map((r) => r.id), [2, 3, 1, 4]);
        assert.deepEqual(unsorted.map((r) => r.id), [1, 2, 3, 4]);
        assert.equal(chronologicalKey(unsorted[2]), '2026-12-03');
        const sorted = sortChronologically(unsorted).map(chronologicalKey);
        assert.deepEqual(sorted, [...sorted].sort(), 'later signals never come before earlier ones');
    }
    console.log('PASS: 11 - split follows signal date with created_at fallback and deterministic ties, so no future leakage');

    // 12. Promotion rule: finite metrics, no regression in either metric, at least one strict improvement
    {
        const m = (accuracy, consistency) => ({ accuracy, consistency });
        assert.equal(shouldPromote(m(0.5, 0.5), m(0.6, 0.5)), true);
        assert.equal(shouldPromote(m(0.5, 0.5), m(0.5, 0.6)), true);
        assert.equal(shouldPromote(m(0.5, 0.5), m(0.6, 0.6)), true);
        assert.equal(shouldPromote(m(0.5, 0.5), m(0.5, 0.5)), false);
        assert.equal(shouldPromote(m(0, 0), m(0, 0)), false);
        assert.equal(shouldPromote(m(0.5, 0.5), m(0.4, 0.9)), false);
        assert.equal(shouldPromote(m(0.5, 0.5), m(0.9, 0.4)), false);
        for (const bad of [NaN, Infinity, -Infinity, null, undefined, '0.9']) {
            assert.equal(shouldPromote(m(0.5, 0.5), m(bad, 0.9)), false);
            assert.equal(shouldPromote(m(0.5, 0.5), m(0.9, bad)), false);
            assert.equal(shouldPromote(m(bad, 0.5), m(0.9, 0.9)), false);
            assert.equal(shouldPromote(m(0.5, bad), m(0.9, 0.9)), false);
        }
        assert.equal(shouldPromote(null, m(0.9, 0.9)), false);
        assert.equal(shouldPromote(m(0.5, 0.5), undefined), false);
    }
    console.log('PASS: 12 - promotion needs finite metrics, no regression in either, and one strict improvement');

    console.log('All 12 continual learning tests passed.');
} finally {
    if (server) server.close();
    if (router) router.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
}
