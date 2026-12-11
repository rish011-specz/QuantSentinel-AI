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
        if (body.testing?.browserVerification?.status !== 'Verified Complete') {
            assert.notEqual(m.status, 'Verified Complete', `UI module ${m.name} cannot be Verified Complete without browser verification`);
        }
    }
    const gm = body.modules.find((m) => m.name === 'Global Markets');
    assert.equal(gm.status, 'Not Started', 'Global Markets is an honest placeholder and must stay Not Started');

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
