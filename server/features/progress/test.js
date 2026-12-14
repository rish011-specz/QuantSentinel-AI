// server/features/progress/test.js
// Tests the progress calculator invariants, route error handling, doc viewer security, and PROJECT_PROGRESS.json integrity.

import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLOWED_STATUSES, computeProgressSummary, computeTestRollup, scoreModuleGates } from './calculator.js';
import { createProgressRouter } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const REAL_PROGRESS_FILE = path.join(REPO_ROOT, 'PROJECT_PROGRESS.json');

const REQUIRED_MODULES = [
    'Dashboard',
    'Market',
    'Portfolio',
    'Practice Trading',
    'AI Signals',
    'Consensus',
    'Signal Review',
    'Analytics',
    'Practice Basics',
    'Practice V2',
    'AI Prediction',
    'Risk Manager',
    'Stock Screener',
    'Global Markets',
    'Alerts',
    'Guide',
    'Caution',
    'Settings',
    'Quanty AI Assistant',
];

let server;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-progress-test-'));

try {
    // 1. Gate & rollup calculator determinism (including visible failed/skipped suites)
    assert.equal(scoreModuleGates({}).pct, 0);
    assert.equal(scoreModuleGates({ implemented: true, automatedTested: true }).pct, 50);
    assert.equal(scoreModuleGates({ implemented: true, automatedTested: true, buildAndApiVerified: true, browserVerified: true }).pct, 100);

    const roll = computeTestRollup({
        suites: [
            { name: 'a', total: 10, passed: 9, failed: 1, skipped: 0 },
            { name: 'b', total: 5, passed: 4, failed: 0, skipped: 1 },
        ],
    });
    assert.equal(roll.total, 15);
    assert.equal(roll.passed, 13);
    assert.equal(roll.failed, 1);
    assert.equal(roll.skipped, 1);
    assert.equal(roll.failedSuites.length, 1);
    assert.equal(roll.failedSuites[0].name, 'a');
    assert.equal(roll.skippedSuites.length, 1);

    const synopsisRollup = computeProgressSummary({
        synopsisObjectives: [
            { status: 'Verified Complete', completionPct: 100 },
            { status: 'In Progress', completionPct: 70 },
            { status: 'Not Started', completionPct: 0 },
        ],
    }).synopsis;
    assert.equal(synopsisRollup.total, 3);
    assert.equal(synopsisRollup.completed, 1);
    assert.equal(synopsisRollup.verified, 1);
    assert.equal(synopsisRollup.inProgress, 1);
    assert.equal(synopsisRollup.notStarted, 1);
    assert.equal(synopsisRollup.remaining, 2);
    assert.equal(synopsisRollup.strictPct, 33.3, 'a 70% in-progress objective must not count as complete');

    const degraded = computeProgressSummary({
        testing: {
            productionBuild: { status: 'Verified Complete' },
            apiIntegration: { status: 'Verified Complete' },
            browserVerification: { status: 'Blocked' },
            suites: [{ name: 'a', total: 10, passed: 8, failed: 2, skipped: 0 }],
        },
    });
    assert.equal(degraded.testingGates.unitGate, 80);
    assert.equal(degraded.categories.testingPct, 70);
    console.log('PASS: 1 - deterministic module gate, test rollup, and failure degradation math');

    // 2. Route error handling (404 missing, 500 corrupt JSON) and live refresh on update
    const missingApp = express();
    missingApp.use('/api/progress', createProgressRouter({ filePath: path.join(tempDir, 'missing.json'), rootDir: tempDir }));
    const badFile = path.join(tempDir, 'bad.json');
    fs.writeFileSync(badFile, '{ broken json');
    const badApp = express();
    badApp.use('/api/progress', createProgressRouter({ filePath: badFile, rootDir: tempDir }));

    const sMissing = missingApp.listen(0);
    await new Promise((r) => sMissing.once('listening', r));
    assert.equal((await fetch(`http://127.0.0.1:${sMissing.address().port}/api/progress`)).status, 404);
    sMissing.close();

    const sBad = badApp.listen(0);
    await new Promise((r) => sBad.once('listening', r));
    assert.equal((await fetch(`http://127.0.0.1:${sBad.address().port}/api/progress`)).status, 500);
    sBad.close();

    const liveTempFile = path.join(tempDir, 'progress.json');
    fs.writeFileSync(liveTempFile, JSON.stringify({
        auditedAt: 't1',
        modules: [],
        technical: [{ name: 'be', category: 'backend', completionPct: 50 }],
        integrationFlows: [],
        documentationItems: [],
        synopsisObjectives: [],
        testing: { suites: [] },
    }));
    const liveApp = express();
    liveApp.use('/api/progress', createProgressRouter({ filePath: liveTempFile, rootDir: tempDir }));
    const sLive = liveApp.listen(0);
    await new Promise((r) => sLive.once('listening', r));
    const liveUrl = `http://127.0.0.1:${sLive.address().port}/api/progress`;
    const r1 = await fetch(liveUrl);
    assert.equal(r1.headers.get('cache-control'), 'no-store');
    assert.equal((await r1.json()).computed.categories.backendPct, 50);

    fs.writeFileSync(liveTempFile, JSON.stringify({
        auditedAt: 't2',
        modules: [],
        technical: [{ name: 'be', category: 'backend', completionPct: 100 }],
        integrationFlows: [],
        documentationItems: [],
        synopsisObjectives: [],
        testing: { suites: [] },
    }));
    const r2 = await (await fetch(liveUrl)).json();
    assert.equal(r2.auditedAt, 't2');
    assert.equal(r2.computed.categories.backendPct, 100);
    sLive.close();
    console.log('PASS: 2 - missing (404), corrupt (500), no-store cache, and live file refresh');

    // 3. Real PROJECT_PROGRESS.json structural and honesty validation
    assert.ok(fs.existsSync(REAL_PROGRESS_FILE), 'PROJECT_PROGRESS.json must exist');
    const app = express();
    app.use('/api/progress', createProgressRouter({ filePath: REAL_PROGRESS_FILE, rootDir: REPO_ROOT }));
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    const base = `http://127.0.0.1:${server.address().port}/api/progress`;

    const res = await fetch(base);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.ok(body.computed && typeof body.computed.overallPct === 'number');
    assert.ok(body.computed.overallPct > 0 && body.computed.overallPct < 100);

    const moduleNames = new Set(body.modules.map((m) => m.name));
    for (const reqName of REQUIRED_MODULES) {
        assert.ok(moduleNames.has(reqName), `Missing required module: ${reqName}`);
    }
    for (const m of body.modules) {
        assert.ok(ALLOWED_STATUSES.includes(m.status), `Invalid status ${m.status} on ${m.name}`);
        if (m.status === 'Verified Complete') {
            assert.equal(
                Boolean(m.frontendGates?.browserVerified ?? m.gates?.browserVerified),
                true,
                `UI module ${m.name} cannot be Verified Complete without module browser verification`
            );
        }
    }
    const gm = body.modules.find((m) => m.name === 'Global Markets');
    assert.equal(gm.status, 'Not Started', 'Global Markets is an honest placeholder and must stay Not Started');

    const rem02 = body.remainingWork.find((item) => item.id === 'REM-02');
    const rem03 = body.remainingWork.find((item) => item.id === 'REM-03');
    assert.ok(rem02 && rem03, 'REM-02 and REM-03 gate records must exist');
    assert.equal(rem02?.status, 'Complete', 'REM-02 is complete only after the final PDF meets the page limit and is inspected');
    assert.equal(rem03?.status, 'Complete', 'REM-03 is complete for the editable source presentation');
    const objective4 = body.synopsisObjectives.find((objective) => objective.id === 4);
    assert.equal(objective4?.status, 'In Progress', 'Objective 4 must remain in progress without live broker execution or SEBI certification');
    assert.equal(objective4?.completionPct, 70);
    assert.deepEqual(
        body.synopsisObjectives.filter((objective) => objective.status === 'Verified Complete').map((objective) => objective.id),
        [1, 2, 3, 5],
        'only the four evidenced objectives count as completed'
    );
    assert.equal(body.computed.synopsis.total, 5);
    assert.equal(body.computed.synopsis.completed, 4);
    assert.equal(body.computed.synopsis.verified, 4);
    assert.equal(body.computed.synopsis.inProgress, 1);
    assert.equal(body.computed.synopsis.notStarted, 0);
    assert.equal(body.computed.synopsis.remaining, 1);
    assert.equal(body.computed.synopsis.strictPct, 80);
    const ieeePdf = body.documentationItems.find((item) => item.docPath === 'reports/IEEE_PDF/QuantSentinel-AI_IEEE_Paper.pdf');
    assert.ok(ieeePdf, 'The compiled IEEE PDF must be tracked in PROJECT_PROGRESS.json');
    const pdfGateValues = Object.values(ieeePdf?.verificationGates ?? {});
    assert.equal(ieeePdf?.status, 'Verified Complete');
    assert.equal(ieeePdf?.viewable, false, 'Binary PDF files are external artifacts, not text-viewer documents');
    assert.equal(pdfGateValues.length, 4);
    assert.ok(pdfGateValues.every(Boolean), 'All four PDF evidence gates must pass before REM-02 is complete');
    assert.equal(ieeePdf?.completionPct, Math.round((pdfGateValues.filter(Boolean).length / pdfGateValues.length) * 100));
    assert.equal(body.computed.categories.documentationPct, 100);
    assert.equal(body.computed.overallPct, 95.8);
    const vivaDeck = body.documentationItems.find((item) => item.docPath === 'reports/QuantSentinel-AI_Corrected_Viva_Deck.pptx');
    assert.ok(vivaDeck, 'The corrected viva deck must be tracked in PROJECT_PROGRESS.json');
    assert.equal(vivaDeck?.viewable, false, 'Binary presentation files are external artifacts, not text-viewer documents');

    const recomputed = computeProgressSummary(body);
    assert.deepEqual(body.computed, recomputed);
    assert.equal(body.computed.testingTotals.passed + body.computed.testingTotals.failed + body.computed.testingTotals.skipped, body.computed.testingTotals.total);
    console.log('PASS: 3 - PROJECT_PROGRESS.json schema, module coverage, and honesty invariants');

    // 4. Functional documentation endpoint reads allowlisted docs cleanly
    for (const docItem of body.documentationItems.filter((d) => d.viewable && d.docPath)) {
        const docRes = await fetch(`${base}/doc?path=${encodeURIComponent(docItem.docPath)}`);
        assert.equal(docRes.status, 200, `Expected 200 for allowlisted doc ${docItem.docPath}`);
        const docJson = await docRes.json();
        assert.equal(docJson.path, docItem.docPath);
        assert.ok(typeof docJson.content === 'string' && docJson.content.length > 20);
    }
    console.log('PASS: 4 - functional /api/progress/doc reads all viewable documentation items');

    // 5. Security check: path traversal and secret/arbitrary files blocked with 403
    assert.equal((await fetch(`${base}/doc?path=../server/.env`)).status, 403);
    assert.equal((await fetch(`${base}/doc?path=server/.env`)).status, 403);
    assert.equal((await fetch(`${base}/doc?path=package.json`)).status, 403);
    console.log('PASS: 5 - /api/progress/doc blocks traversal and non-allowlisted files (403)');

    console.log('All 5 tests passed.');
} finally {
    if (server) server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
}
