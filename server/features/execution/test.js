// server/features/execution/test.js
// Tests the Compliant Execution Gate with fake prices, a fake Risk Guardrail, a fake clock and an IN-MEMORY database.
// Your real database, the internet, Groq and the ML service are never used.

import assert from 'node:assert/strict';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { appendAudit, initAuditTables, listAudit, verifyChain } from './auditLog.js';
import { LiveBrokerNotImplemented, resolveBroker } from './broker.js';
import { DEFAULT_EXEC_SETTINGS, evaluateControls, validateSettingsPatch } from './controls.js';
import { createExecutionRouter } from './routes.js';
import { createConsensusGuardrail } from './guardrail.js';
import { PriceError } from '../paper/prices.js';
import { allOrdersAsc, createAccount, getAccount, initPaperTables, setBalances } from '../paper/store.js';

const TODAY = '2026-12-05';
const T0 = Date.parse('2026-12-05T05:00:00Z');

// ---------------------------------------------------------------- 1. pure controls
const codesFailed = (r) => r.checks.filter((c) => c.status === 'FAIL').map((c) => c.code);
function ctx(over = {}) {
    const base = {
        order: { symbol: 'TCS', side: 'BUY', quantity: 100, stopPrice: 98 },
        preview: { blocked: [], value: 10000, charges: 10, after: { positionPercent: 1, cashPercent: 98, accountValue: 1000000 } },
        price: { close: 100, date: '2026-12-04' },
        today: TODAY,
        settings: {},
        stats: { ordersToday: 0, turnoverToday: 0 },
        guardrail: { available: true, approved: true },
        duplicateRecent: false,
    };
    return { ...base, ...over };
}
{
    const good = evaluateControls(ctx());
    assert.equal(good.passed, true);
    assert.equal(good.checks.length, 13);

    assert.deepEqual(codesFailed(evaluateControls(ctx({ settings: { killSwitch: true } }))), ['KILL_SWITCH']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ preview: { ...ctx().preview, blocked: ['Not enough funds.'] } }))), ['ORDER_VALID']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ order: { ...ctx().order, quantity: 6000 } }))), ['MAX_QUANTITY']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ preview: { ...ctx().preview, value: 250000 } }))), ['MAX_ORDER_VALUE']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ price: { close: 100, date: '2026-11-20' } }))), ['PRICE_FRESH']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ price: { close: 100, date: 'garbage' } }))), ['PRICE_FRESH']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ stats: { ordersToday: 20, turnoverToday: 0 } }))), ['DAILY_ORDER_COUNT']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ stats: { ordersToday: 0, turnoverToday: 995000 } }))), ['DAILY_TURNOVER']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ duplicateRecent: true }))), ['DUPLICATE']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ preview: { ...ctx().preview, after: { positionPercent: 30, cashPercent: 70, accountValue: 1000000 } } }))), ['POSITION_LIMIT']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ preview: { ...ctx().preview, after: { positionPercent: 5, cashPercent: 4, accountValue: 1000000 } } }))), ['CASH_BUFFER']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ order: { ...ctx().order, stopPrice: null } }))), ['STOP_LOSS_REQUIRED', 'TRADE_RISK']);
    // loss at stop: 100 * (100 - 50) + 10 = 5010 on 1,000,000 = 0.5% (ok); on 100,000 it is 5.01% (fails the 2% cap)
    assert.deepEqual(codesFailed(evaluateControls(ctx({ order: { ...ctx().order, stopPrice: 50 }, preview: { ...ctx().preview, after: { positionPercent: 5, cashPercent: 50, accountValue: 100000 } } }))), ['TRADE_RISK']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ guardrail: { available: true, approved: false, reasons: ['Daily ATR 4.00% > 3.5% limit'] } }))), ['RISK_GUARDRAIL']);
    assert.deepEqual(codesFailed(evaluateControls(ctx({ guardrail: { available: false } }))), ['RISK_GUARDRAIL']); // fail-closed
    assert.deepEqual(codesFailed(evaluateControls(ctx({ guardrail: null }))), ['RISK_GUARDRAIL']); // fail-closed
    assert.equal(evaluateControls(ctx({ guardrail: { available: false }, settings: { requireGuardrailForBuy: false } })).passed, true);

    // A SELL is never blocked by the BUY-only exposure and guardrail controls.
    const sell = evaluateControls(ctx({
        order: { symbol: 'TCS', side: 'SELL', quantity: 10, stopPrice: null },
        guardrail: { available: false },
        preview: { ...ctx().preview, after: { positionPercent: 90, cashPercent: 1, accountValue: 1000000 } },
    }));
    assert.equal(sell.passed, true);

    assert.ok(validateSettingsPatch({ maxQuantity: 10 }).clean);
    for (const bad of [{ maxQuantity: 0 }, { maxQuantity: 'x' }, { nope: 1 }, { requireStopLossOnBuy: 'yes' }, {}, null, []]) {
        assert.ok(validateSettingsPatch(bad).error, JSON.stringify(bad));
    }
    console.log('PASS: 1 - every pre-trade control passes and fails as designed, guardrail is fail-closed, SELL is not over-blocked');
}

// ---------------------------------------------------------------- 2. audit chain
{
    const db = new DatabaseSync(':memory:');
    initAuditTables(db);
    assert.deepEqual(verifyChain(db), { ok: true, count: 0, headHash: '0'.repeat(64) });
    for (let i = 1; i <= 4; i++) appendAudit(db, { event: 'E' + i, proposalId: i, actor: 'tester', payload: { i }, now: T0 + i });
    const ok = verifyChain(db);
    assert.equal(ok.ok, true);
    assert.equal(ok.count, 4);
    assert.equal(listAudit(db, 10)[0].event, 'E4');

    assert.throws(() => db.exec("UPDATE exec_audit SET actor = 'mallory' WHERE id = 2"), /append-only/);
    assert.throws(() => db.exec('DELETE FROM exec_audit WHERE id = 2'), /append-only/);
    assert.equal(verifyChain(db).ok, true);

    // Even with the triggers dropped, editing or removing a row is detected.
    db.exec('DROP TRIGGER exec_audit_no_update');
    db.exec("UPDATE exec_audit SET payload = '{\"i\":999}' WHERE id = 2");
    const edited = verifyChain(db);
    assert.equal(edited.ok, false);
    assert.equal(edited.brokenAt, 2);

    const db2 = new DatabaseSync(':memory:');
    initAuditTables(db2);
    for (let i = 1; i <= 4; i++) appendAudit(db2, { event: 'E' + i, actor: 'tester', now: T0 + i });
    db2.exec('DROP TRIGGER exec_audit_no_delete');
    db2.exec('DELETE FROM exec_audit WHERE id = 2');
    const removed = verifyChain(db2);
    assert.equal(removed.ok, false);
    assert.equal(removed.brokenAt, 3);
    console.log('PASS: 2 - audit log is append-only (triggers) and tamper-evident (edit and removal both detected)');
}

// ---------------------------------------------------------------- app factory
const prices = { TCS: { close: 100, name: 'Tata Consultancy Services', date: '2026-12-04' }, INFY: { close: 50, name: 'Infosys', date: '2026-12-04' } };
let priceDelayMs = 0; // a slow price lookup lets two requests genuinely overlap
const getPrice = async (symbol) => {
    if (priceDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, priceDelayMs));
    if (!prices[symbol]) throw new PriceError(`${symbol} was not found among NSE equities.`, 404);
    return { symbol, name: prices[symbol].name, close: prices[symbol].close, date: prices[symbol].date };
};

async function makeApp({ guardrail = { available: true, approved: true, riskStatus: 'approved' }, brokerCash = 1000000 } = {}) {
    const db = new DatabaseSync(':memory:');
    initPaperTables(db);
    createAccount(db, brokerCash);
    setBalances(db, { bankBalance: 0, brokerCash });

    const state = { clock: T0, guardrailCalls: [], guardrail };
    const app = express();
    app.use(express.json());
    app.use(
        '/api/execution',
        createExecutionRouter({
            db,
            getPrice,
            getGuardrail: async (symbol) => {
                state.guardrailCalls.push(symbol);
                return state.guardrail;
            },
            now: () => state.clock,
            today: () => TODAY,
        })
    );
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api/execution`;
    const call = async (path, method = 'GET', body) => {
        const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
        return { status: response.status, data: await response.json() };
    };
    return { db, state, call, close: () => server.close() };
}
const buy = (extra = {}) => ({ symbol: 'TCS', side: 'BUY', quantity: 100, stopPrice: 98, requestedBy: 'rishika', ...extra });

// ---------------------------------------------------------------- 3. happy path
{
    const t = await makeApp();
    try {
        const status = (await t.call('/status')).data;
        assert.equal(status.mode, 'PAPER');
        assert.equal(status.liveBrokerEnabled, false);
        assert.equal(status.killSwitch, false);

        const proposed = await t.call('/propose', 'POST', buy());
        assert.equal(proposed.status, 201);
        assert.equal(proposed.data.proposal.status, 'PENDING');
        assert.equal(proposed.data.proposal.checks.length, 13);
        assert.ok(proposed.data.proposal.checks.every((c) => c.status === 'PASS'));
        assert.equal(allOrdersAsc(t.db).length, 0, 'proposing must not place an order');
        assert.equal(getAccount(t.db).brokerCash, 1000000);

        const id = proposed.data.proposal.id;
        assert.equal((await t.call(`/proposals/${id}/confirm`, 'POST', {})).status, 400); // a named human must confirm
        assert.equal(allOrdersAsc(t.db).length, 0);

        const confirmed = await t.call(`/proposals/${id}/confirm`, 'POST', { confirmedBy: 'Dr. Kumar' });
        assert.equal(confirmed.status, 201);
        assert.equal(confirmed.data.proposal.status, 'EXECUTED');
        assert.equal(confirmed.data.brokerCash, 989990);
        assert.equal(getAccount(t.db).brokerCash, 989990);
        const orders = allOrdersAsc(t.db);
        assert.equal(orders.length, 1);
        assert.equal(orders[0].quantity, 100);
        assert.equal(confirmed.data.proposal.paperOrderId, orders[0].id);

        assert.equal((await t.call(`/proposals/${id}/confirm`, 'POST', { confirmedBy: 'Dr. Kumar' })).status, 409);
        assert.equal(allOrdersAsc(t.db).length, 1, 'a second confirm must not place a second order');

        const events = (await t.call('/audit')).data.entries.map((e) => e.event).reverse();
        assert.deepEqual(events, ['ORDER_PROPOSED', 'ORDER_EXECUTED']);
        const executed = (await t.call('/audit')).data.entries[0];
        assert.equal(executed.actor, 'Dr. Kumar');
        assert.equal(executed.payload.mode, 'PAPER');
        assert.equal((await t.call('/audit/verify')).data.ok, true);

        // SELL: allowed, does not consult the guardrail
        const callsBefore = t.state.guardrailCalls.length;
        const sell = await t.call('/propose', 'POST', { symbol: 'TCS', side: 'SELL', quantity: 40, requestedBy: 'rishika' });
        assert.equal(sell.status, 201);
        assert.equal(t.state.guardrailCalls.length, callsBefore);
        assert.equal((await t.call(`/proposals/${sell.data.proposal.id}/confirm`, 'POST', { confirmedBy: 'rishika' })).status, 201);
        assert.equal(allOrdersAsc(t.db).length, 2);
    } finally {
        t.close();
    }
    console.log('PASS: 3 - propose -> named human confirms -> practice fill -> audit, double-confirm blocked, SELL skips guardrail');
}

// ---------------------------------------------------------------- 4. refusals
{
    const t = await makeApp();
    try {
        const noStop = await t.call('/propose', 'POST', buy({ stopPrice: null }));
        assert.equal(noStop.status, 422);
        assert.equal(noStop.data.proposal.status, 'REJECTED');
        assert.ok(noStop.data.proposal.checks.some((c) => c.code === 'STOP_LOSS_REQUIRED' && c.status === 'FAIL'));

        const tooBig = await t.call('/propose', 'POST', buy({ quantity: 3000, stopPrice: 99 }));
        assert.equal(tooBig.status, 422);
        const failed = tooBig.data.proposal.checks.filter((c) => c.status === 'FAIL').map((c) => c.code);
        assert.ok(failed.includes('POSITION_LIMIT') && failed.includes('MAX_ORDER_VALUE'));

        const oversell = await t.call('/propose', 'POST', { symbol: 'TCS', side: 'SELL', quantity: 5 });
        assert.equal(oversell.status, 422);
        assert.ok(oversell.data.proposal.checks.some((c) => c.code === 'ORDER_VALID' && c.status === 'FAIL'));

        assert.equal((await t.call('/propose', 'POST', { symbol: 'NOPE', side: 'BUY', quantity: 1, stopPrice: 1 })).status, 404);
        assert.equal((await t.call('/propose', 'POST', { symbol: 'TCS', side: 'HOLD', quantity: 1 })).status, 400);
        assert.equal((await t.call('/propose', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 1.5 })).status, 400);

        t.state.guardrail = { available: true, approved: false, riskStatus: 'vetoed', reasons: ['Daily ATR 4.20% > 3.5% limit'] };
        const veto = await t.call('/propose', 'POST', buy({ quantity: 90 }));
        assert.equal(veto.status, 422);
        assert.ok(veto.data.proposal.reason.includes('vetoed'));

        t.state.guardrail = { available: false };
        const down = await t.call('/propose', 'POST', buy({ quantity: 80 }));
        assert.equal(down.status, 422);
        assert.ok(down.data.proposal.checks.some((c) => c.code === 'RISK_GUARDRAIL' && c.status === 'FAIL'));

        assert.equal(allOrdersAsc(t.db).length, 0, 'no refused order may reach the account');
        const verify = (await t.call('/audit/verify')).data;
        assert.equal(verify.ok, true);
        const events = (await t.call('/audit?limit=500')).data.entries.map((e) => e.event);
        assert.ok(events.filter((e) => e === 'ORDER_REJECTED').length >= 5);
        assert.ok(events.includes('ORDER_ERROR'));
    } finally {
        t.close();
    }
    console.log('PASS: 4 - refused orders are stored and audited, never reach the account; guardrail veto and outage both refuse a BUY');
}

// ---------------------------------------------------------------- 5. kill switch, re-check at confirm
{
    const t = await makeApp();
    try {
        const p = await t.call('/propose', 'POST', buy());
        assert.equal(p.status, 201);
        const id = p.data.proposal.id;

        assert.equal((await t.call('/kill-switch', 'POST', { halted: 'yes' })).status, 400);
        assert.equal((await t.call('/kill-switch', 'POST', { halted: true, by: 'rishika', reason: 'demo' })).status, 200);
        assert.equal((await t.call('/status')).data.killSwitch, true);

        const afterHalt = await t.call(`/proposals/${id}/confirm`, 'POST', { confirmedBy: 'rishika' });
        assert.equal(afterHalt.status, 422, 'controls run again at confirmation');
        assert.equal(afterHalt.data.proposal.status, 'REJECTED');
        assert.equal(allOrdersAsc(t.db).length, 0);

        assert.equal((await t.call('/propose', 'POST', buy({ quantity: 50 }))).status, 422); // halted
        await t.call('/kill-switch', 'POST', { halted: false, by: 'rishika' });
        assert.equal((await t.call('/propose', 'POST', buy({ quantity: 50 }))).status, 201);

        const events = (await t.call('/audit?limit=500')).data.entries.map((e) => e.event);
        assert.ok(events.includes('KILL_SWITCH_ON') && events.includes('KILL_SWITCH_OFF') && events.includes('ORDER_REJECTED_AT_CONFIRM'));
        assert.equal((await t.call('/audit/verify')).data.ok, true);
    } finally {
        t.close();
    }
    console.log('PASS: 5 - kill switch halts trading and controls are re-checked when the human confirms');
}

// ---------------------------------------------------------------- 6. expiry, cancel, duplicates
{
    const t = await makeApp();
    try {
        const p = await t.call('/propose', 'POST', buy());
        const id = p.data.proposal.id;

        const dup = await t.call('/propose', 'POST', buy());
        assert.equal(dup.status, 422);
        assert.ok(dup.data.proposal.checks.some((c) => c.code === 'DUPLICATE' && c.status === 'FAIL'));

        t.state.clock += 11 * 60000; // past the 10 minute confirmation window
        const late = await t.call(`/proposals/${id}/confirm`, 'POST', { confirmedBy: 'rishika' });
        assert.equal(late.status, 410);
        assert.equal(allOrdersAsc(t.db).length, 0);
        assert.equal((await t.call('/proposals')).data.proposals.find((x) => x.id === id).status, 'EXPIRED');
        assert.ok((await t.call('/audit?limit=500')).data.entries.some((e) => e.event === 'ORDER_EXPIRED' && e.proposalId === id));

        const again = await t.call('/propose', 'POST', buy({ quantity: 20 }));
        assert.equal(again.status, 201);
        const cancelled = await t.call(`/proposals/${again.data.proposal.id}/cancel`, 'POST', { cancelledBy: 'rishika' });
        assert.equal(cancelled.data.proposal.status, 'CANCELLED');
        assert.equal((await t.call(`/proposals/${again.data.proposal.id}/confirm`, 'POST', { confirmedBy: 'rishika' })).status, 409);
        assert.equal((await t.call('/proposals/999/cancel', 'POST', {})).status, 404);
        assert.equal(allOrdersAsc(t.db).length, 0);
    } finally {
        t.close();
    }
    console.log('PASS: 6 - proposals expire, can be cancelled, and identical orders are caught');
}

// ---------------------------------------------------------------- 7. settings and daily limits
{
    const t = await makeApp();
    try {
        assert.equal((await t.call('/settings', 'PUT', { settings: { killSwitch: true } })).status, 400);
        assert.equal((await t.call('/settings', 'PUT', { settings: { maxOrdersPerDay: 0 } })).status, 400);
        assert.equal((await t.call('/settings', 'PUT', { settings: { bogus: 1 } })).status, 400);
        const set = await t.call('/settings', 'PUT', { settings: { maxOrdersPerDay: 1, duplicateWindowSeconds: 0 }, by: 'rishika' });
        assert.equal(set.data.settings.maxOrdersPerDay, 1);

        const first = await t.call('/propose', 'POST', buy({ quantity: 10 }));
        assert.equal((await t.call(`/proposals/${first.data.proposal.id}/confirm`, 'POST', { confirmedBy: 'rishika' })).status, 201);
        const second = await t.call('/propose', 'POST', buy({ quantity: 11 }));
        assert.equal(second.status, 422);
        assert.ok(second.data.proposal.checks.some((c) => c.code === 'DAILY_ORDER_COUNT' && c.status === 'FAIL'));

        const changed = (await t.call('/audit?limit=500')).data.entries.find((e) => e.event === 'SETTINGS_CHANGED');
        assert.equal(changed.actor, 'rishika');
        assert.deepEqual(changed.payload.changes.maxOrdersPerDay, { from: DEFAULT_EXEC_SETTINGS.maxOrdersPerDay, to: 1 });
    } finally {
        t.close();
    }
    console.log('PASS: 7 - settings are validated and audited, daily order limit is enforced');
}

// ---------------------------------------------------------------- 8. two confirms at once
{
    const t = await makeApp();
    try {
        const p = await t.call('/propose', 'POST', buy());
        const id = p.data.proposal.id;
        priceDelayMs = 60; // both confirmations now wait on the price at the same time
        const results = await Promise.all([
            t.call(`/proposals/${id}/confirm`, 'POST', { confirmedBy: 'a' }),
            t.call(`/proposals/${id}/confirm`, 'POST', { confirmedBy: 'b' }),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
        assert.equal(allOrdersAsc(t.db).length, 1);
        assert.equal(getAccount(t.db).brokerCash, 989990);
    } finally {
        priceDelayMs = 0;
        t.close();
    }
    console.log('PASS: 8 - two simultaneous confirmations place exactly one order');
}

// ---------------------------------------------------------------- 9. no live broker, guardrail adapter
{
    assert.throws(() => resolveBroker({ db: null, mode: 'live' }), LiveBrokerNotImplemented);
    assert.throws(() => resolveBroker({ db: null, mode: 'dhan' }), LiveBrokerNotImplemented);
    assert.equal(resolveBroker({ db: new DatabaseSync(':memory:'), mode: 'paper' }).live, false);
    // Asking the router for a live broker is refused outright (the server then skips loading the gate).
    const saved = process.env.EXEC_BROKER_MODE;
    process.env.EXEC_BROKER_MODE = 'live';
    try {
        assert.throws(() => createExecutionRouter({ db: new DatabaseSync(':memory:'), getPrice, getGuardrail: async () => null }), LiveBrokerNotImplemented);
    } finally {
        if (saved === undefined) delete process.env.EXEC_BROKER_MODE;
        else process.env.EXEC_BROKER_MODE = saved;
    }

    const fakeFetch = (status, body) => async () => ({ ok: status < 400, status, json: async () => body });
    const g = (f) => createConsensusGuardrail({ fetchImpl: f, baseUrl: 'http://x' })('TCS');
    assert.deepEqual(
        await g(fakeFetch(200, { asOf: '2026-12-04', consensus: { verdict: 'Aligned bullish', risk: { ok: true, status: 'approved', approved: true, reasons: [] } } })),
        { available: true, approved: true, riskStatus: 'approved', verdict: 'Aligned bullish', reasons: [], asOf: '2026-12-04' }
    );
    const vetoed = await g(fakeFetch(200, { consensus: { risk: { ok: true, status: 'vetoed', approved: false, reasons: ['Vol 40.0% > 35% limit'] } } }));
    assert.equal(vetoed.approved, false);
    assert.deepEqual(vetoed.reasons, ['Vol 40.0% > 35% limit']);
    assert.equal((await g(fakeFetch(200, { consensus: { risk: { ok: false, status: 'unavailable', approved: null } } }))).available, false);
    assert.equal((await g(fakeFetch(503, { error: 'ML service down' }))).available, false);
    assert.equal((await g(async () => { throw new Error('connection refused'); })).available, false);
    console.log('PASS: 9 - a live broker cannot be switched on; guardrail adapter reads R and reports every failure as unavailable');
}

console.log('All 9 execution tests passed.');
