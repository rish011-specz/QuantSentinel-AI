// server/features/execution/routes.js
// /api/execution: the Compliant Execution Gate for the PRACTICE account.
//
// Flow: propose -> pre-trade controls -> (PENDING) -> human confirms -> controls run AGAIN -> practice fill -> audit.
// Every step is written to a hash-chained audit log. No real order is placed and no real money is involved.
// Modelled on regulated pre-trade controls for education. This is not a certified SEBI compliance engine.

import { Router } from 'express';
import { todayIst } from '../marketdata/dates.js';
import { buildPositions, checkOrder } from '../paper/engine.js';
import { PriceError, createDefaultGetPrice } from '../paper/prices.js';
import { allOrdersAsc, getAccount } from '../paper/store.js';
import { appendAudit, listAudit, verifyChain } from './auditLog.js';
import { resolveBroker } from './broker.js';
import { evaluateControls, validateSettingsPatch } from './controls.js';
import { createConsensusGuardrail } from './guardrail.js';
import {
    claimForConfirm,
    createProposal,
    dayStats,
    finishProposal,
    getProposal,
    getSettings,
    hasRecentDuplicate,
    initExecutionTables,
    listProposals,
    saveSettings,
} from './store.js';

class ValidationError extends Error { }
class HttpError extends Error {
    constructor(status, message, extra = {}) {
        super(message);
        this.status = status;
        this.extra = extra;
    }
}

const cleanName = (value, fallback) => {
    const text = typeof value === 'string' ? value.trim().slice(0, 40) : '';
    return text || fallback;
};

function sendError(res, error, fallback) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message, ...error.extra });
    if (error instanceof ValidationError) return res.status(400).json({ error: error.message });
    if (error instanceof PriceError) return res.status(error.status).json({ error: error.message });
    console.error(fallback, error);
    return res.status(500).json({ error: fallback });
}

function parseOrder(body) {
    const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
    if (!/^[A-Z0-9&-]{1,20}$/.test(symbol)) throw new ValidationError('Enter a valid NSE symbol, for example TCS.');

    const side = typeof body.side === 'string' ? body.side.trim().toUpperCase() : '';
    if (side !== 'BUY' && side !== 'SELL') throw new ValidationError('Side must be BUY or SELL.');

    const quantity = Number(body.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 10000000) {
        throw new ValidationError('Quantity must be a whole number of shares, 1 or more.');
    }

    const raw = body.stopPrice;
    const stopPrice = raw === undefined || raw === null || raw === '' ? null : Number(raw);
    if (stopPrice !== null && !Number.isFinite(stopPrice)) throw new ValidationError('Stop-loss must be a number.');
    return { symbol, side, quantity, stopPrice };
}

const failedReasons = (checks) =>
    checks.filter((c) => c.status === 'FAIL').map((c) => `${c.label}: ${c.detail}`).join(' ');

export function createExecutionRouter({
    db,
    getPrice,
    getGuardrail,
    broker,
    now = () => Date.now(),
    today = () => todayIst(),
} = {}) {
    initExecutionTables(db);
    const priceOf = getPrice ?? createDefaultGetPrice(db);
    const guardrailOf = getGuardrail ?? createConsensusGuardrail();
    const gate = broker ?? resolveBroker({ db, mode: process.env.EXEC_BROKER_MODE || 'paper' });
    const router = Router();

    // Loads the practice account and the latest price, then runs the practice engine and every pre-trade control.
    async function assess(order, { checkDuplicate }) {
        const account = getAccount(db);
        if (!account) throw new ValidationError('Create a practice account first (Practice Trading page).');
        const settings = getSettings(db);

        const { positions } = buildPositions(allOrdersAsc(db));
        const price = await priceOf(order.symbol);

        const closes = {};
        const unpriced = [];
        for (const position of positions) {
            if (position.symbol === order.symbol) {
                closes[position.symbol] = price.close;
                continue;
            }
            try {
                closes[position.symbol] = (await priceOf(position.symbol)).close;
            } catch {
                unpriced.push(position.symbol);
            }
        }

        const preview = checkOrder({
            symbol: order.symbol,
            side: order.side,
            quantity: order.quantity,
            price: price.close,
            brokerCash: account.brokerCash,
            positions,
            closes,
            limits: {},
            stopPrice: order.stopPrice,
            unpriced,
        });

        let guardrail = null;
        if (order.side === 'BUY' && settings.requireGuardrailForBuy) guardrail = await guardrailOf(order.symbol);

        const sinceIso = new Date(now() - settings.duplicateWindowSeconds * 1000).toISOString();
        const duplicateRecent = checkDuplicate && settings.duplicateWindowSeconds > 0 ? hasRecentDuplicate(db, order, sinceIso) : false;

        const result = evaluateControls({
            order,
            preview,
            price,
            today: today(),
            settings,
            stats: dayStats(db, today()),
            guardrail,
            duplicateRecent,
        });
        return { account, settings, preview, price, guardrail, ...result };
    }

    function expireOverdue() {
        const nowIso = new Date(now()).toISOString();
        const overdue = listProposals(db, 200).filter((p) => p.status === 'PENDING' && p.expiresAt < nowIso);
        for (const p of overdue) {
            finishProposal(db, p.id, { status: 'EXPIRED', reason: 'Not confirmed in time.', decidedAt: nowIso, decidedBy: 'system' });
            appendAudit(db, { event: 'ORDER_EXPIRED', proposalId: p.id, actor: 'system', payload: { symbol: p.symbol, side: p.side, quantity: p.quantity }, now: now() });
        }
    }

    router.get('/status', (req, res) => {
        try {
            const settings = getSettings(db);
            res.json({
                mode: gate.mode,
                liveBrokerEnabled: gate.live === true,
                notice: 'Practice execution only. No real order is ever sent. Controls are modelled on regulated pre-trade controls and are not a certified SEBI compliance engine.',
                killSwitch: settings.killSwitch,
                settings,
                today: today(),
            });
        } catch (error) {
            sendError(res, error, 'Could not load the execution status.');
        }
    });

    router.put('/settings', (req, res) => {
        try {
            const body = req.body ?? {};
            const patch = body.settings ?? {};
            if (Object.hasOwn(patch, 'killSwitch')) throw new ValidationError('Use the kill-switch control to halt or resume trading.');
            const { clean, error } = validateSettingsPatch(patch);
            if (error) throw new ValidationError(error);

            const before = getSettings(db);
            const after = saveSettings(db, clean);
            const changes = {};
            for (const key of Object.keys(clean)) {
                if (before[key] !== after[key]) changes[key] = { from: before[key], to: after[key] };
            }
            if (Object.keys(changes).length > 0) {
                appendAudit(db, { event: 'SETTINGS_CHANGED', actor: cleanName(body.by, 'user'), payload: { changes }, now: now() });
            }
            res.json({ settings: after });
        } catch (error) {
            sendError(res, error, 'Could not save the settings.');
        }
    });

    router.post('/kill-switch', (req, res) => {
        try {
            const body = req.body ?? {};
            if (typeof body.halted !== 'boolean') throw new ValidationError('halted must be true or false.');
            const before = getSettings(db).killSwitch;
            saveSettings(db, { killSwitch: body.halted });
            if (before !== body.halted) {
                appendAudit(db, {
                    event: body.halted ? 'KILL_SWITCH_ON' : 'KILL_SWITCH_OFF',
                    actor: cleanName(body.by, 'user'),
                    payload: { reason: typeof body.reason === 'string' ? body.reason.slice(0, 200) : '' },
                    now: now(),
                });
            }
            res.json({ killSwitch: body.halted });
        } catch (error) {
            sendError(res, error, 'Could not change the kill switch.');
        }
    });

    router.post('/propose', async (req, res) => {
        const body = req.body ?? {};
        const actor = cleanName(body.requestedBy, 'user');
        try {
            expireOverdue();
            const order = parseOrder(body);

            let result;
            try {
                result = await assess(order, { checkDuplicate: true });
            } catch (error) {
                if (error instanceof PriceError) {
                    appendAudit(db, { event: 'ORDER_ERROR', actor, payload: { ...order, error: error.message }, now: now() });
                }
                throw error;
            }

            const createdAt = new Date(now()).toISOString();
            const expiresAt = new Date(now() + result.settings.confirmTtlMinutes * 60000).toISOString();
            const base = {
                symbol: order.symbol,
                side: order.side,
                quantity: order.quantity,
                stopPrice: order.stopPrice,
                checks: result.checks,
                refPrice: result.price.close,
                priceDate: result.price.date,
                createdAt,
                expiresAt,
                decidedBy: 'system',
            };

            if (!result.passed) {
                const proposal = createProposal(db, { ...base, status: 'REJECTED', reason: failedReasons(result.checks) });
                appendAudit(db, {
                    event: 'ORDER_REJECTED',
                    proposalId: proposal.id,
                    actor,
                    payload: { symbol: order.symbol, side: order.side, quantity: order.quantity, failed: result.checks.filter((c) => c.status === 'FAIL').map((c) => c.code) },
                    now: now(),
                });
                return res.status(422).json({ error: 'The order was refused by the pre-trade controls.', proposal, preview: result.preview });
            }

            const proposal = createProposal(db, { ...base, status: 'PENDING', reason: null });
            appendAudit(db, {
                event: 'ORDER_PROPOSED',
                proposalId: proposal.id,
                actor,
                payload: { symbol: order.symbol, side: order.side, quantity: order.quantity, stopPrice: order.stopPrice, refPrice: result.price.close, expiresAt },
                now: now(),
            });
            return res.status(201).json({ proposal, preview: result.preview, guardrail: result.guardrail });
        } catch (error) {
            return sendError(res, error, 'Could not check the order.');
        }
    });

    router.post('/proposals/:id/confirm', async (req, res) => {
        const id = Number(req.params.id);
        let claimed = false;
        try {
            const body = req.body ?? {};
            const confirmedBy = typeof body.confirmedBy === 'string' ? body.confirmedBy.trim().slice(0, 40) : '';
            if (!confirmedBy) throw new ValidationError('Enter who is confirming this order (confirmedBy).');
            if (!Number.isInteger(id)) throw new ValidationError('Bad proposal id.');

            expireOverdue();
            const proposal = getProposal(db, id);
            if (!proposal) throw new HttpError(404, 'Proposal not found.');
            if (proposal.status === 'EXPIRED') throw new HttpError(410, 'This proposal expired before it was confirmed. Propose the order again.');
            if (proposal.status !== 'PENDING') throw new HttpError(409, `This proposal is already ${proposal.status}.`);

            if (!claimForConfirm(db, id)) throw new HttpError(409, 'This proposal is already being confirmed.');
            claimed = true;

            const order = { symbol: proposal.symbol, side: proposal.side, quantity: proposal.quantity, stopPrice: proposal.stopPrice };
            const decidedAt = new Date(now()).toISOString();

            let result;
            try {
                result = await assess(order, { checkDuplicate: false });
            } catch (error) {
                const reason = `The order could not be re-checked at confirmation: ${error.message}`;
                finishProposal(db, id, { status: 'REJECTED', reason, decidedAt, decidedBy: confirmedBy });
                appendAudit(db, { event: 'ORDER_REJECTED_AT_CONFIRM', proposalId: id, actor: confirmedBy, payload: { error: error.message }, now: now() });
                claimed = false;
                throw error;
            }

            if (!result.passed) {
                const rejected = finishProposal(db, id, {
                    status: 'REJECTED',
                    reason: failedReasons(result.checks),
                    checks: result.checks,
                    decidedAt,
                    decidedBy: confirmedBy,
                    refPrice: result.price.close,
                    priceDate: result.price.date,
                });
                appendAudit(db, {
                    event: 'ORDER_REJECTED_AT_CONFIRM',
                    proposalId: id,
                    actor: confirmedBy,
                    payload: { failed: result.checks.filter((c) => c.status === 'FAIL').map((c) => c.code) },
                    now: now(),
                });
                claimed = false;
                return res.status(422).json({ error: 'The controls failed when the order was re-checked at confirmation, so it was not placed.', proposal: rejected, preview: result.preview });
            }

            const p = result.preview;
            const newCash = p.side === 'BUY' ? result.account.brokerCash - p.total : result.account.brokerCash + p.total;
            let saved;
            try {
                saved = gate.execute(
                    { symbol: p.symbol, side: p.side, quantity: p.quantity, price: p.price, charges: p.charges, priceDate: result.price.date },
                    newCash,
                    now()
                );
            } catch (error) {
                finishProposal(db, id, { status: 'REJECTED', reason: 'The practice broker failed to fill the order.', decidedAt, decidedBy: confirmedBy });
                appendAudit(db, { event: 'ORDER_FAILED', proposalId: id, actor: confirmedBy, payload: { error: error.message }, now: now() });
                claimed = false;
                throw error;
            }

            const done = finishProposal(db, id, {
                status: 'EXECUTED',
                reason: null,
                checks: result.checks,
                decidedAt,
                decidedBy: confirmedBy,
                paperOrderId: saved.id,
                tradeDay: today(),
                executedValue: p.value,
                refPrice: result.price.close,
                priceDate: result.price.date,
            });
            claimed = false;
            appendAudit(db, {
                event: 'ORDER_EXECUTED',
                proposalId: id,
                actor: confirmedBy,
                payload: {
                    mode: gate.mode,
                    paperOrderId: saved.id,
                    symbol: p.symbol,
                    side: p.side,
                    quantity: p.quantity,
                    price: p.price,
                    value: p.value,
                    charges: p.charges,
                    priceDate: result.price.date,
                },
                now: now(),
            });
            return res.status(201).json({
                message: `Practice order executed: ${p.side} ${p.quantity} ${p.symbol}.`,
                proposal: done,
                order: saved,
                brokerCash: Math.round((newCash + Number.EPSILON) * 100) / 100,
            });
        } catch (error) {
            if (claimed) {
                // Unexpected failure after the claim: leave nothing stuck in CONFIRMING.
                try {
                    finishProposal(db, id, { status: 'REJECTED', reason: 'An unexpected error stopped the order.', decidedAt: new Date(now()).toISOString(), decidedBy: 'system' });
                    appendAudit(db, { event: 'ORDER_FAILED', proposalId: id, actor: 'system', payload: { error: String(error?.message || error) }, now: now() });
                } catch {
                    // nothing more can be done here
                }
            }
            return sendError(res, error, 'Could not confirm the order.');
        }
    });

    router.post('/proposals/:id/cancel', (req, res) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id)) throw new ValidationError('Bad proposal id.');
            const by = cleanName((req.body ?? {}).cancelledBy, 'user');
            const proposal = getProposal(db, id);
            if (!proposal) throw new HttpError(404, 'Proposal not found.');
            if (proposal.status !== 'PENDING') throw new HttpError(409, `Only a pending proposal can be cancelled; this one is ${proposal.status}.`);
            const done = finishProposal(db, id, { status: 'CANCELLED', reason: 'Cancelled by the user.', decidedAt: new Date(now()).toISOString(), decidedBy: by });
            appendAudit(db, { event: 'ORDER_CANCELLED', proposalId: id, actor: by, payload: { symbol: proposal.symbol }, now: now() });
            res.json({ proposal: done });
        } catch (error) {
            sendError(res, error, 'Could not cancel the order.');
        }
    });

    router.get('/proposals', (req, res) => {
        try {
            expireOverdue();
            const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
            res.json({ proposals: listProposals(db, limit) });
        } catch (error) {
            sendError(res, error, 'Could not load the proposals.');
        }
    });

    router.get('/audit', (req, res) => {
        try {
            const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 500);
            res.json({ entries: listAudit(db, limit) });
        } catch (error) {
            sendError(res, error, 'Could not load the audit log.');
        }
    });

    router.get('/audit/verify', (req, res) => {
        try {
            res.json(verifyChain(db));
        } catch (error) {
            sendError(res, error, 'Could not verify the audit log.');
        }
    });

    return router;
}
