// server/db/testStockManagement.js
// Tests editing and removing stocks using a TEMPORARY database.
// Your real database (server/data/quantsentinel.db) is never touched.

import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

// Must be set BEFORE the database file is loaded.
const testDbPath = path.join(os.tmpdir(), `quantsentinel-test-stock-${Date.now()}.db`);
process.env.QS_DB_PATH = testDbPath;

const { default: db } = await import('./database.js');
const { default: portfolioRoutes } = await import('../routes/portfolio.js');

const app = express();
app.use(express.json());
app.use('/api/portfolio', portfolioRoutes);

const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/api/portfolio`;

async function call(method, urlPath, body) {
    const response = await fetch(base + urlPath, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json();
    return { status: response.status, data };
}

try {
    // Setup: two stocks, one BUY each
    const tcs = await call('POST', '/transactions', {
        symbol: 'TCS', exchange: 'NSE', company_name: 'Tata Consultancy Services',
        type: 'BUY', quantity: 10, price: 100, fees: 0, trade_date: '2026-01-01',
    });
    assert.equal(tcs.status, 201);
    const infy = await call('POST', '/transactions', {
        symbol: 'INFY', exchange: 'NSE', company_name: 'Infosys',
        type: 'BUY', quantity: 5, price: 50, fees: 0, trade_date: '2026-01-02',
    });
    assert.equal(infy.status, 201);
    const tcsId = tcs.data.stockId;

    // Test 1: editing name and sector keeps the history and numbers intact
    {
        const edit = await call('PATCH', `/stocks/${tcsId}`, { company_name: 'TCS Ltd', sector: 'IT Services' });
        assert.equal(edit.status, 200);

        const { data } = await call('GET', '/holdings');
        const holding = data.holdings.find((h) => h.symbol === 'TCS');
        assert.equal(holding.companyName, 'TCS Ltd');
        assert.equal(holding.sector, 'IT Services');
        assert.equal(holding.quantity, 10);
        assert.equal(holding.avgPrice, 100);

        const tx = await call('GET', '/transactions');
        assert.equal(tx.data.transactions.length, 2);
        console.log('PASS: 1 - edit company name and sector keeps history intact');
    }

    // Test 2: clearing the sector shows Unclassified
    {
        const edit = await call('PATCH', `/stocks/${tcsId}`, { sector: '' });
        assert.equal(edit.status, 200);
        const { data } = await call('GET', '/holdings');
        const holding = data.holdings.find((h) => h.symbol === 'TCS');
        assert.equal(holding.sector, 'Unclassified');
        assert.equal(holding.companyName, 'TCS Ltd');
        console.log('PASS: 2 - clearing the sector shows Unclassified');
    }

    // Test 3: invalid edits are refused
    {
        const empty = await call('PATCH', `/stocks/${tcsId}`, {});
        assert.equal(empty.status, 400);
        const blankName = await call('PATCH', `/stocks/${tcsId}`, { company_name: '   ' });
        assert.equal(blankName.status, 400);
        const longName = await call('PATCH', `/stocks/${tcsId}`, { company_name: 'x'.repeat(101) });
        assert.equal(longName.status, 400);
        const unknown = await call('PATCH', '/stocks/9999', { sector: 'Banks' });
        assert.equal(unknown.status, 404);
        console.log('PASS: 3 - invalid edits are refused');
    }

    // Test 4: removing without the right confirmation is refused and deletes nothing
    {
        const noConfirm = await call('DELETE', `/stocks/${tcsId}`);
        assert.equal(noConfirm.status, 400);
        const wrongConfirm = await call('DELETE', `/stocks/${tcsId}`, { confirm_symbol: 'XYZ' });
        assert.equal(wrongConfirm.status, 400);
        const unknown = await call('DELETE', '/stocks/9999', { confirm_symbol: 'TCS' });
        assert.equal(unknown.status, 404);

        const holdings = await call('GET', '/holdings');
        assert.equal(holdings.data.holdings.length, 2);
        const tx = await call('GET', '/transactions');
        assert.equal(tx.data.transactions.length, 2);
        console.log('PASS: 4 - remove without correct confirmation is refused');
    }

    // Test 5: removing with the right symbol deletes only that stock
    {
        const removed = await call('DELETE', `/stocks/${tcsId}`, { confirm_symbol: 'tcs' });
        assert.equal(removed.status, 200);
        assert.equal(removed.data.deletedTransactions, 1);

        const holdings = await call('GET', '/holdings');
        assert.equal(holdings.data.holdings.length, 1);
        assert.equal(holdings.data.holdings[0].symbol, 'INFY');
        assert.equal(holdings.data.holdings[0].quantity, 5);

        const tx = await call('GET', '/transactions');
        assert.equal(tx.data.transactions.length, 1);
        assert.equal(tx.data.transactions[0].symbol, 'INFY');

        const stockCount = db.prepare('SELECT COUNT(*) AS c FROM stocks').get().c;
        assert.equal(stockCount, 1);
        console.log('PASS: 5 - remove with correct symbol deletes only that stock');
    }

    console.log('All 5 tests passed.');
} finally {
    server.close();
    db.close();
    try {
        fs.unlinkSync(testDbPath);
        console.log('Test database deleted.');
    } catch {
        console.log('Could not delete the test database file:', testDbPath);
    }
}