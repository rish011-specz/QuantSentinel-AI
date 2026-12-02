// server/features/paper/routes.js
// /api/paper: a PRACTICE account with simulated bank and broker money, filled at real end-of-day closes.
// No real order is ever placed and no real money is involved.

import { Router } from 'express';
import { getProfile } from '../assistant/store.js';
import { buildPartnerPrompt } from '../assistant/prompt.js';
import { buildPositions, checkOrder, round2, valueHoldings, CHARGE_RATE } from './engine.js';
import { PriceError, createDefaultGetPrice } from './prices.js';
import {
    allOrdersAsc,
    createAccount,
    executeOrder,
    getAccount,
    initPaperTables,
    listOrders,
    setBalances,
} from './store.js';

class ValidationError extends Error { }

const LANGUAGE = {
    english: 'simple English',
    hinglish: 'simple Hinglish (Hindi written in English letters)',
    hindi: 'simple Hindi',
};

const inr = (value) =>
    `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function sendError(res, error, fallback) {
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

    const stopRaw = body.stopPrice;
    const stopPrice = stopRaw === undefined || stopRaw === null || stopRaw === '' ? null : Number(stopRaw);
    if (stopPrice !== null && !Number.isFinite(stopPrice)) throw new ValidationError('Stop-loss must be a number.');

    const limits = {};
    const given = body.limits ?? {};
    for (const key of ['maxStockPercent', 'riskPerTradePercent', 'minCashPercent']) {
        const value = Number(given[key]);
        if (Number.isFinite(value) && value > 0 && value <= 100) limits[key] = value;
    }
    return { symbol, side, quantity, stopPrice, limits };
}

function demoBlock(language) {
    return `PRACTICE (DEMO) MODE
The user is practising on a SIMULATED account: a simulated bank balance, a simulated broker wallet and virtual money, filled at real end-of-day closing prices. No real orders are placed and no real money is at risk. Say clearly that this is a practice account, then teach as if the decision were real.
Explain in simple words, in these parts:
1. Can this order go ahead, and why or why not (use the CHECKS below).
2. What the numbers mean (order value, charges, money left, share of the account).
3. What could go wrong: include the 10% fall example, and the stop-loss loss if one is given.
4. Safer ways to approach it: a smaller size, buying in parts, keeping a cash buffer, spreading across sectors, a stop-loss, or a regular monthly plan. Do NOT name a specific stock to buy.
5. One closing line.
Keep it short and plain. Reply in ${LANGUAGE[language]}.`;
}

function describeForReview({ account, positions, preview, name }) {
    const lines = [];
    lines.push('PRACTICE ACCOUNT (simulated money)');
    lines.push(`- Practice bank balance: ${inr(account.bankBalance)}`);
    lines.push(`- Practice broker wallet: ${inr(account.brokerCash)}`);
    lines.push(
        positions.length === 0
            ? '- Holdings: none yet'
            : `- Holdings: ${positions.map((p) => `${p.symbol} ${p.quantity} shares (average ${inr(p.avgPrice)})`).join(', ')}`
    );
    lines.push('');
    lines.push('PROPOSED ORDER');
    lines.push(
        `- ${preview.side} ${preview.quantity} shares of ${preview.symbol}${name ? ` (${name})` : ''} at the last close of ${inr(preview.price)} (end of day, ${preview.priceDate})`
    );
    lines.push(
        `- Order value: ${inr(preview.value)}; charges (${CHARGE_RATE * 100}% demo assumption): ${inr(preview.charges)}; ${preview.side === 'BUY' ? 'total cost' : 'money received'}: ${inr(preview.total)}`
    );
    lines.push(
        `- After the order: wallet cash ${inr(preview.after.cash)}; ${preview.symbol} would be ${preview.after.positionPercent}% of the account; cash would be ${preview.after.cashPercent}% of the account`
    );
    lines.push('');
    lines.push('CHECKS');
    if (preview.blocked.length === 0 && preview.warnings.length === 0 && preview.info.length === 0) lines.push('- none');
    for (const text of preview.blocked) lines.push(`- BLOCKED: ${text}`);
    for (const text of preview.warnings) lines.push(`- WARNING: ${text}`);
    for (const text of preview.info) lines.push(`- NOTE: ${text}`);
    lines.push('');
    lines.push('Explain this order to the user.');
    return lines.join('\n');
}

export function createPaperRouter({ db, askQuanty, getPrice }) {
    initPaperTables(db);
    const priceOf = getPrice ?? createDefaultGetPrice(db);
    const router = Router();

    async function computePreview(order) {
        const account = getAccount(db);
        if (!account) throw new ValidationError('Create a practice account first.');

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

        const result = checkOrder({
            symbol: order.symbol,
            side: order.side,
            quantity: order.quantity,
            price: price.close,
            brokerCash: account.brokerCash,
            positions,
            closes,
            limits: order.limits,
            stopPrice: order.stopPrice,
            unpriced,
        });
        return { ...result, name: price.name, priceDate: price.date };
    }

    router.get('/account', async (req, res) => {
        try {
            const account = getAccount(db);
            if (!account) return res.json({ setup: false });

            const { positions, realizedPnl } = buildPositions(allOrdersAsc(db));
            const closes = {};
            const dates = {};
            for (const position of positions) {
                try {
                    const info = await priceOf(position.symbol);
                    closes[position.symbol] = info.close;
                    dates[position.symbol] = info.date;
                } catch {
                    // reported as unpriced below
                }
            }

            const valued = valueHoldings(positions, closes);
            const holdings = valued.rows.map((row) => ({ ...row, priceDate: dates[row.symbol] ?? null }));
            const totalValue =
                valued.unpriced > 0 ? null : round2(account.bankBalance + account.brokerCash + valued.holdingsValue);
            const pnl = totalValue === null ? null : round2(totalValue - account.startingTotal);

            return res.json({
                setup: true,
                account,
                holdings,
                totals: {
                    holdingsValue: valued.holdingsValue,
                    unpricedCount: valued.unpriced,
                    totalValue,
                    pnl,
                    pnlPercent: pnl === null ? null : round2((pnl / account.startingTotal) * 100),
                    realizedPnl,
                },
            });
        } catch (error) {
            return sendError(res, error, 'Could not load the practice account.');
        }
    });

    router.post('/setup', (req, res) => {
        try {
            const amount = Number((req.body ?? {}).startingBank);
            if (!Number.isFinite(amount) || amount < 1000 || amount > 100000000) {
                throw new ValidationError('Choose a practice bank balance between ₹1,000 and ₹10,00,00,000.');
            }
            res.json({ account: createAccount(db, amount) });
        } catch (error) {
            sendError(res, error, 'Could not create the practice account.');
        }
    });

    router.post('/transfer', (req, res) => {
        try {
            const account = getAccount(db);
            if (!account) throw new ValidationError('Create a practice account first.');
            const body = req.body ?? {};
            const amount = Number(body.amount);
            if (!Number.isFinite(amount) || amount <= 0) throw new ValidationError('Enter an amount greater than 0.');

            if (body.direction === 'toBroker') {
                if (amount > account.bankBalance) throw new ValidationError('Not enough money in the practice bank.');
                setBalances(db, { bankBalance: account.bankBalance - amount, brokerCash: account.brokerCash + amount });
            } else if (body.direction === 'toBank') {
                if (amount > account.brokerCash) throw new ValidationError('Not enough money in the practice broker wallet.');
                setBalances(db, { bankBalance: account.bankBalance + amount, brokerCash: account.brokerCash - amount });
            } else {
                throw new ValidationError('Direction must be toBroker or toBank.');
            }
            res.json({ account: getAccount(db) });
        } catch (error) {
            sendError(res, error, 'Could not transfer the money.');
        }
    });

    router.post('/preview', async (req, res) => {
        try {
            res.json({ preview: await computePreview(parseOrder(req.body ?? {})) });
        } catch (error) {
            sendError(res, error, 'Could not check the order.');
        }
    });

    router.post('/order', async (req, res) => {
        try {
            const order = parseOrder(req.body ?? {});
            const preview = await computePreview(order);
            if (!preview.canPlace) return res.status(400).json({ error: preview.blocked.join(' '), preview });

            const account = getAccount(db);
            const newCash = preview.side === 'BUY' ? account.brokerCash - preview.total : account.brokerCash + preview.total;
            const saved = executeOrder(
                db,
                {
                    symbol: preview.symbol,
                    exchange: 'NSE',
                    side: preview.side,
                    quantity: preview.quantity,
                    price: preview.price,
                    charges: preview.charges,
                    priceDate: preview.priceDate,
                },
                newCash
            );
            return res.status(201).json({
                message: `Practice order placed: ${preview.side} ${preview.quantity} ${preview.symbol}.`,
                order: saved,
                brokerCash: round2(newCash),
                preview,
            });
        } catch (error) {
            return sendError(res, error, 'Could not place the practice order.');
        }
    });

    router.get('/orders', (req, res) => {
        try {
            res.json({ orders: listOrders(db, 100) });
        } catch (error) {
            sendError(res, error, 'Could not load the orders.');
        }
    });

    router.post('/review', async (req, res) => {
        try {
            if (typeof askQuanty !== 'function') {
                return res.status(503).json({ error: 'Quanty is not available right now.' });
            }
            const body = req.body ?? {};
            const order = parseOrder(body);
            const language = Object.hasOwn(LANGUAGE, body.language) ? body.language : 'english';

            const preview = await computePreview(order);
            const account = getAccount(db);
            const { positions } = buildPositions(allOrdersAsc(db));

            let profile = null;
            try {
                profile = getProfile(db);
            } catch {
                profile = null;
            }

            const system = `${buildPartnerPrompt({ profile, portfolioText: null })}\n\n${demoBlock(language)}`;
            const user = describeForReview({ account, positions, preview, name: preview.name });

            let review;
            try {
                review = await askQuanty({ system, user });
            } catch (error) {
                return res.status(502).json({ error: `Quanty could not review this order: ${error.message}`, preview });
            }
            return res.json({ review, preview });
        } catch (error) {
            return sendError(res, error, 'Could not review the order.');
        }
    });

    return router;
}