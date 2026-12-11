// server/features/feedback/test.js
// Tests the Signal Review (HITL) routes on a TEMPORARY SQLite database.
// Never touches server/data/feedback.db.

import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFeedbackRouter } from './routes.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-feedback-test-'));
const dbPath = path.join(dir, 'feedback.db');

function startServer(router) {
    const app = express();
    app.use(express.json());
    app.use('/api/feedback', router);
    const server = app.listen(0);
    return new Promise((resolve) => server.once('listening', () => resolve(server)));
}

let router1;
let router2;
let server1;
let server2;
const syncedRows = [];

try {
    router1 = createFeedbackRouter({
        dbPath,
        onSyncRag: async (row) => { syncedRows.push(row); },
    });
    server1 = await startServer(router1);
    const base1 = `http://127.0.0.1:${server1.address().port}/api/feedback`;

    // 1. Validation errors
    const badSym = await fetch(base1, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'BAD SYMBOL!', bias: 'bullish', verdict: 'agree' }),
    });
    assert.equal(badSym.status, 400);

    const badBias = await fetch(base1, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'TCS', bias: 'strong_buy', verdict: 'agree' }),
    });
    assert.equal(badBias.status, 400);

    const badVerdict = await fetch(base1, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'TCS', bias: 'bullish', verdict: 'maybe' }),
    });
    assert.equal(badVerdict.status, 400);
    console.log('PASS: 1 - input validation rejects invalid symbol, bias, and verdict');

    // 2. Submit valid feedback
    const p1 = await fetch(base1, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'tcs', bias: 'bullish', verdict: 'agree', note: '  Trend looks clear  ' }),
    });
    assert.equal(p1.status, 200);
    const d1 = await p1.json();
    assert.equal(d1.ok, true);
    assert.ok(d1.id >= 1);
    assert.equal(d1.ragSynced, true);
    assert.equal(syncedRows.length, 1);
    assert.equal(syncedRows[0].symbol, 'TCS');

    const p2 = await fetch(base1, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'INFY', bias: 'bearish', verdict: 'disagree', note: '' }),
    });
    assert.equal(p2.status, 200);
    console.log('PASS: 2 - valid reviews are stored and synced to RAG hook');

    // 3. Persistence across server/router restart even when RAG ML service is offline
    await new Promise((r) => server1.close(r));
    server1 = null;
    router1.closeDb();
    router1 = null;

    router2 = createFeedbackRouter({ dbPath, mlUrl: 'http://127.0.0.1:1' });
    server2 = await startServer(router2);
    const base2 = `http://127.0.0.1:${server2.address().port}/api/feedback`;

    const p3 = await fetch(base2, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'SBIN', bias: 'neutral', verdict: 'agree', note: 'Offline RAG tolerant' }),
    });
    assert.equal(p3.status, 200);
    const d3 = await p3.json();
    assert.equal(d3.ragSynced, false);

    const res = await fetch(base2);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.feedback.length, 3);
    assert.equal(body.feedback[0].symbol, 'SBIN');
    assert.equal(body.feedback[1].symbol, 'INFY');
    assert.equal(body.feedback[2].symbol, 'TCS');
    assert.equal(body.feedback[2].note, 'Trend looks clear');
    assert.equal(body.summary.length, 3);
    console.log('PASS: 3 - SQLite persistence verified across restart (with offline RAG fallback)');

    console.log('All 3 tests passed.');
} finally {
    if (server1) server1.close();
    if (server2) server2.close();
    if (router1) router1.closeDb();
    if (router2) router2.closeDb();
    fs.rmSync(dir, { recursive: true, force: true });
}
