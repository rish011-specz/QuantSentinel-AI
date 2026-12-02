// server/features/paper/test.js
// Tests the practice account with fake prices, a fake Quanty and an IN-MEMORY database.
// Your real database, the internet and Groq are never used.

import assert from 'node:assert/strict';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { buildPositions, orderCharges } from './engine.js';
import { PriceError } from './prices.js';
import { createPaperRouter } from './routes.js';

{
    assert.equal(orderCharges(10000), 10);
    assert.equal(orderCharges(333.33), 0.33);
    assert.deepEqual(buildPositions([]), { positions: [], realizedPnl: 0 });
    console.log('PASS: 1 - charges and empty positions');
}

const prices = {
    TCS: { close: 100, name: 'Tata Consultancy Services' },
    INFY: { close: 50, name: 'Infosys' },
};
const getPrice = async (symbol) => {
    if (!prices[symbol]) throw new PriceError(`${symbol} was not found among NSE equities.`, 404);
    return { symbol, name: prices[symbol].name, close: prices[symbol].close, date: '2026-11-27' };
};

let askCall = null;
const askQuanty = async (args) => {
    askCall = args;
    return 'REVIEW TEXT';
};

const db = new DatabaseSync(':memory:');
const app = express();
app.use(express.json());
app.use('/api/paper', createPaperRouter({ db, askQuanty, getPrice }));
const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/api/paper`;

async function call(path, method = 'GET', body) {
    const response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: await response.json() };
}

try {
    assert.equal((await call('/account')).data.setup, false);
    assert.equal((await call('/preview', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 1 })).status, 400); // no account yet
    assert.equal((await call('/setup', 'POST', { startingBank: 500 })).status, 400);
    const setup = await call('/setup', 'POST', { startingBank: 500000 });
    assert.equal(setup.status, 200);
    assert.equal(setup.data.account.bankBalance, 500000);
    assert.equal(setup.data.account.brokerCash, 0);
    console.log('PASS: 2 - practice account setup and validation');

    assert.equal((await call('/transfer', 'POST', { direction: 'toBroker', amount: 200000 })).data.account.brokerCash, 200000);
    assert.equal((await call('/transfer', 'POST', { direction: 'toBroker', amount: 400000 })).status, 400);
    assert.equal((await call('/transfer', 'POST', { direction: 'toBroker', amount: 0 })).status, 400);
    assert.equal((await call('/transfer', 'POST', { direction: 'sideways', amount: 5 })).status, 400);
    const afterTransfer = (await call('/account')).data.account;
    assert.equal(afterTransfer.bankBalance, 300000);
    assert.equal(afterTransfer.brokerCash, 200000);
    console.log('PASS: 3 - transfers between practice bank and broker wallet');

    const p1 = (await call('/preview', 'POST', { symbol: 'tcs', side: 'BUY', quantity: 100 })).data.preview;
    assert.equal(p1.value, 10000);
    assert.equal(p1.charges, 10);
    assert.equal(p1.total, 10010);
    assert.equal(p1.canPlace, true);
    assert.deepEqual(p1.blocked, []);
    assert.deepEqual(p1.warnings, []);
    assert.equal(p1.after.cash, 189990);
    assert.equal(p1.after.positionPercent, 5);
    assert.equal(p1.priceDate, '2026-11-27');

    const tooBig = await call('/preview', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 20000 });
    assert.equal(tooBig.data.preview.canPlace, false);
    assert.match(tooBig.data.preview.blocked[0], /Not enough funds/);
    console.log('PASS: 4 - order check, including blocked "not enough funds"');

    const placed = await call('/order', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 100 });
    assert.equal(placed.status, 201);
    assert.equal(placed.data.brokerCash, 189990);
    const refused = await call('/order', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 20000 });
    assert.equal(refused.status, 400);
    assert.match(refused.data.error, /Not enough funds/);
    assert.equal((await call('/account')).data.account.brokerCash, 189990); // the refused order changed nothing

    const infy = (await call('/preview', 'POST', { symbol: 'INFY', side: 'BUY', quantity: 3000 })).data.preview;
    assert.equal(infy.canPlace, true);
    assert.equal(infy.after.cash, 39840);
    assert.ok(infy.warnings.some((text) => text.includes('75.06')), 'expected a one-stock concentration warning');
    assert.equal((await call('/order', 'POST', { symbol: 'INFY', side: 'BUY', quantity: 3000 })).data.brokerCash, 39840);
    console.log('PASS: 5 - placing orders, and warnings for an oversized position');

    const badStop = (await call('/preview', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 10, stopPrice: 100 })).data.preview;
    assert.equal(badStop.canPlace, false);
    assert.ok(badStop.blocked.some((text) => /stop-loss/i.test(text)));
    const riskyStop = (await call('/preview', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 100, stopPrice: 50 })).data.preview;
    assert.equal(riskyStop.canPlace, true);
    assert.ok(riskyStop.warnings.some((text) => /stop-loss risk/i.test(text)));
    console.log('PASS: 6 - stop-loss checks');

    const account1 = (await call('/account')).data;
    const tcs1 = account1.holdings.find((h) => h.symbol === 'TCS');
    const infy1 = account1.holdings.find((h) => h.symbol === 'INFY');
    assert.equal(tcs1.quantity, 100);
    assert.equal(tcs1.avgPrice, 100.1);
    assert.equal(tcs1.pnl, -10);
    assert.equal(infy1.avgPrice, 50.05);
    assert.equal(infy1.pnl, -150);
    assert.equal(account1.totals.holdingsValue, 160000);
    assert.equal(account1.totals.totalValue, 499840);
    assert.equal(account1.totals.pnl, -160); // only the charges so far
    assert.equal(account1.totals.pnlPercent, -0.03);
    assert.equal(account1.totals.realizedPnl, 0);
    console.log('PASS: 7 - holdings, average price and profit and loss');

    prices.TCS.close = 120;
    const oversell = (await call('/preview', 'POST', { symbol: 'TCS', side: 'SELL', quantity: 150 })).data.preview;
    assert.equal(oversell.canPlace, false);
    assert.match(oversell.blocked[0], /hold only 100/);

    const sell = (await call('/preview', 'POST', { symbol: 'TCS', side: 'SELL', quantity: 50 })).data.preview;
    assert.equal(sell.value, 6000);
    assert.equal(sell.charges, 6);
    assert.equal(sell.total, 5994);
    assert.ok(sell.info.some((text) => text.includes('989.00')));
    assert.equal((await call('/order', 'POST', { symbol: 'TCS', side: 'SELL', quantity: 50 })).data.brokerCash, 45834);

    const account2 = (await call('/account')).data;
    assert.equal(account2.holdings.find((h) => h.symbol === 'TCS').quantity, 50);
    assert.equal(account2.totals.realizedPnl, 989);
    assert.equal(account2.totals.holdingsValue, 156000);
    assert.equal(account2.totals.totalValue, 501834);
    assert.equal(account2.totals.pnl, 1834);
    assert.equal(account2.totals.pnlPercent, 0.37);
    console.log('PASS: 8 - selling: blocked oversell, realized profit and total profit and loss');

    const orders = (await call('/orders')).data.orders;
    assert.deepEqual(orders.map((o) => `${o.side} ${o.symbol}`), ['SELL TCS', 'BUY INFY', 'BUY TCS']);
    assert.equal((await call('/order', 'POST', { symbol: 'bad!!', side: 'BUY', quantity: 1 })).status, 400);
    assert.equal((await call('/order', 'POST', { symbol: 'NOPE', side: 'BUY', quantity: 1 })).status, 404);
    assert.equal((await call('/order', 'POST', { symbol: 'TCS', side: 'HOLD', quantity: 1 })).status, 400);
    assert.equal((await call('/order', 'POST', { symbol: 'TCS', side: 'BUY', quantity: 1.5 })).status, 400);
    console.log('PASS: 9 - orders history and input validation');

    const review = await call('/review', 'POST', { symbol: 'TCS', side: 'SELL', quantity: 10, language: 'hinglish' });
    assert.equal(review.status, 200);
    assert.equal(review.data.review, 'REVIEW TEXT');
    assert.ok(askCall.system.includes('PRACTICE (DEMO) MODE'));
    assert.ok(askCall.system.includes('Hinglish'));
    assert.ok(askCall.system.includes('Do NOT name a specific stock'));
    assert.ok(askCall.user.includes('TCS'));
    assert.ok(askCall.user.includes('PROPOSED ORDER'));
    assert.equal((await call('/review', 'POST', { symbol: 'NOPE', side: 'BUY', quantity: 1 })).status, 404);
    console.log('PASS: 10 - Quanty review is built from the real numbers and the safety rules');

    assert.equal((await call('/setup', 'POST', { startingBank: 100000 })).status, 200);
    assert.equal((await call('/orders')).data.orders.length, 0);
    const fresh = (await call('/account')).data;
    assert.equal(fresh.account.bankBalance, 100000);
    assert.equal(fresh.account.brokerCash, 0);
    assert.equal(fresh.holdings.length, 0);
    console.log('PASS: 11 - starting again clears the practice account');

    console.log('All 11 tests passed.');
} finally {
    server.close();
    db.close();
}