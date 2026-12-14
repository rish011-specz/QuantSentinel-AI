// server/features/assistant/test.js
// Tests the profile, chat memory, masking and prompt with an IN-MEMORY database.
// Your real database, the internet and Groq are never used.

import assert from 'node:assert/strict';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import {
    ValidationError,
    addMessage,
    clearMessages,
    countMessages,
    deleteProfile,
    getMessages,
    getProfile,
    getRecentMessages,
    initAssistantTables,
    redactSensitive,
    saveProfile,
} from './store.js';
import { buildPartnerPrompt } from './prompt.js';
import { createAssistantRouter } from './routes.js';

{
    const card = redactSensitive('my card 4111 1111 1111 1111 expires');
    assert.match(card, /\[number hidden\]/);
    assert.ok(!card.includes('4111'));
    assert.match(redactSensitive('PAN ABCDE1234F ok'), /\[PAN hidden\]/);
    assert.match(redactSensitive('ifsc SBIN0001234'), /\[IFSC hidden\]/);
    const otp = redactSensitive('otp is 482913');
    assert.match(otp, /\[secret hidden\]/);
    assert.ok(!otp.includes('482913'));
    assert.match(redactSensitive('my pin 1234'), /\[secret hidden\]/);
    assert.match(redactSensitive('password: hunter2'), /\[secret hidden\]/);
    const safe = 'I invested ₹1,00,000 in TCS and SBIN on 2026-11-30 at 25.5%';
    assert.equal(redactSensitive(safe), safe);
    console.log('PASS: 1 - sensitive text is masked, normal text is untouched');
}

const db = new DatabaseSync(':memory:');
initAssistantTables(db);

{
    assert.equal(getProfile(db), null);
    const base = { displayName: 'Rishika', experience: 'beginner', riskTolerance: 'medium' };
    assert.throws(() => saveProfile(db, { ...base, displayName: '  ' }), ValidationError);
    assert.throws(() => saveProfile(db, { ...base, experience: 'pro' }), /experience/i);
    assert.throws(() => saveProfile(db, { ...base, riskTolerance: 'wild' }), /risk/i);
    assert.throws(() => saveProfile(db, { ...base, email: 'nope' }), /email/i);
    assert.throws(() => saveProfile(db, { ...base, horizonYears: 100 }), /horizon/i);
    assert.throws(() => saveProfile(db, { ...base, monthlyInvestable: -5 }), /monthly/i);
    assert.equal(getProfile(db), null); // invalid input saved nothing

    const saved = saveProfile(
        db,
        { ...base, displayName: ' Rishika ', email: 'r@example.com', horizonYears: 5, monthlyInvestable: 10000, goals: 'House in 5 years. PAN ABCDE1234F' },
        Date.UTC(2026, 10, 30)
    );
    assert.equal(saved.displayName, 'Rishika');
    assert.equal(saved.riskTolerance, 'medium');
    assert.equal(saved.horizonYears, 5);
    assert.equal(saved.monthlyInvestable, 10000);
    assert.match(saved.goals, /\[PAN hidden\]/);
    assert.ok(!saved.goals.includes('ABCDE1234F'));

    const updated = saveProfile(db, { ...base, displayName: 'Rishika T' }, Date.UTC(2026, 11, 1));
    assert.equal(updated.displayName, 'Rishika T');
    assert.equal(updated.createdAt, saved.createdAt);
    assert.notEqual(updated.updatedAt, saved.updatedAt);
    assert.equal(updated.email, null);
    assert.equal(updated.horizonYears, null);
    assert.equal(updated.goals, null);

    deleteProfile(db);
    assert.equal(getProfile(db), null);
    console.log('PASS: 2 - profile validation, save, update and delete');
}

{
    addMessage(db, 'user', 'my card 4111 1111 1111 1111');
    assert.ok(!getMessages(db)[0].content.includes('4111'));
    assert.throws(() => addMessage(db, 'system', 'x'), /Role/);
    clearMessages(db);
    assert.equal(countMessages(db), 0);

    for (let i = 1; i <= 210; i += 1) addMessage(db, i % 2 === 1 ? 'user' : 'assistant', `m${i}`);
    assert.equal(countMessages(db), 200); // only the latest 200 are kept
    const recent = getRecentMessages(db, 3);
    assert.deepEqual(recent.map((m) => m.content), ['m208', 'm209', 'm210']);
    assert.equal(recent[2].role, 'assistant');
    assert.equal(getMessages(db, 5).length, 5);
    clearMessages(db);
    assert.equal(countMessages(db), 0);
    console.log('PASS: 3 - chat memory is masked, limited to 200 messages and clearable');
}

{
    const empty = buildPartnerPrompt({ profile: null, portfolioText: null });
    assert.ok(empty.includes('Quanty'));
    assert.ok(empty.includes('Never promise or guarantee returns'));
    assert.ok(empty.includes('Do not give personalised investment or trading advice'));
    assert.ok(empty.includes('do not assess whether a security or strategy suits the user'));

    const profile = {
        displayName: 'Rishika',
        email: 'secret@example.com',
        experience: 'beginner',
        riskTolerance: 'low',
        horizonYears: 5,
        monthlyInvestable: 10000,
        goals: 'Buy a house',
    };
    const full = buildPartnerPrompt({ profile, portfolioText: 'TOTALS - invested ₹1,000.00' });
    assert.ok(!full.includes('Rishika'));
    assert.ok(!full.includes('Buy a house'));
    assert.ok(!full.includes('Low (gets very uncomfortable'));
    assert.ok(full.includes('TOTALS - invested ₹1,000.00'));
    assert.ok(!full.includes('secret@example.com')); // the email is never sent to the AI
    console.log('PASS: 4 - prompt excludes personal profile guidance and keeps portfolio explanations factual');
}

let server;
try {
    const app = express();
    app.use(express.json());
    app.use('/api/assistant', createAssistantRouter({ db }));
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/assistant`;
    const call = async (path, method = 'GET', body) => {
        const response = await fetch(base + path, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
        });
        return { status: response.status, data: await response.json() };
    };

    assert.equal((await call('/profile')).data.profile, null);
    assert.equal((await call('/profile', 'PUT', { displayName: '' })).status, 400);
    const ok = await call('/profile', 'PUT', { displayName: 'Rishika', experience: 'beginner', riskTolerance: 'low', horizonYears: 3 });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.profile.displayName, 'Rishika');
    assert.equal((await call('/profile')).data.profile.horizonYears, 3);

    addMessage(db, 'user', 'hello');
    addMessage(db, 'assistant', 'hi');
    const history = await call('/history');
    assert.equal(history.data.count, 2);
    assert.equal(history.data.messages.length, 2);
    assert.equal((await call('/history', 'DELETE')).data.count, 0);
    assert.equal((await call('/profile', 'DELETE')).data.profile, null);
    assert.equal((await call('/profile')).data.profile, null);
    console.log('PASS: 5 - assistant routes');

    console.log('All 5 tests passed.');
} finally {
    if (server) server.close();
    db.close();
}