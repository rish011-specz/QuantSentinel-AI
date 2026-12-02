// server/db/testPortfolioApi.js
// End-to-end test of the Portfolio API using a TEMPORARY database.
// Your real database (server/data/quantsentinel.db) is never touched.

import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

// Must be set BEFORE the database file is loaded.
const testDbPath = path.join(os.tmpdir(), `quantsentinel-test-${Date.now()}.db`);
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
    // Test 1: empty portfolio
    {
        const { status, data } = await call('GET', '/holdings');
        assert.equal(status, 200);
        assert.equal(data.holdings.length, 0);
        assert.equal(data.summary.holdingsCount, 0);
        console.log('PASS: 1 - empty portfolio shows no holdings');
    }

    // Test 2: first BUY creates the stock
    let stockId;
    {
        const { status, data } = await call('POST', '/transactions', {
            symbol: 'tcs', exchange: 'NSE', company_name: 'Tata Consultancy Services',
            type: 'BUY', quantity: 10, price: 100, fees: 0, trade_date: '2026-01-01',
        });
        assert.equal(status, 201);
        assert.equal(data.position.quantity, 10);
        assert.equal(data.position.avgPrice, 100);
        stockId = data.stockId;
        console.log('PASS: 2 - first BUY creates the stock');
    }

    // Test 3: second BUY gives weighted average 110
    {
        const { status, data } = await call('POST', '/transactions', {
            symbol: 'TCS', exchange: 'NSE',
            type: 'BUY', quantity: 10, price: 120, fees: 0, trade_date: '2026-01-05',
        });
        assert.equal(status, 201);
        assert.equal(data.position.quantity, 20);
        assert.equal(data.position.avgPrice, 110);
        console.log('PASS: 3 - second BUY gives weighted average 110');
    }

    // Test 4: partial SELL
    {
        const { status, data } = await call('POST', '/transactions', {
            symbol: 'TCS', exchange: 'NSE',
            type: 'SELL', quantity: 5, price: 130, fees: 0, trade_date: '2026-01-10',
        });
        assert.equal(status, 201);
        assert.equal(data.position.quantity, 15);
        assert.equal(data.position.avgPrice, 110);
        assert.equal(data.position.totalCost, 1650);
        assert.equal(data.position.realizedPnl, 100);
        console.log('PASS: 4 - partial SELL gives realized P&L 100');
    }

    // Test 5: overselling and backdated overselling are refused
    {
        const tooMany = await call('POST', '/transactions', {
            symbol: 'TCS', exchange: 'NSE',
            type: 'SELL', quantity: 100, price: 130, fees: 0, trade_date: '2026-01-20',
        });
        assert.equal(tooMany.status, 400);
        assert.match(tooMany.data.error, /Cannot sell/);

        const backdated = await call('POST', '/transactions', {
            symbol: 'TCS', exchange: 'NSE',
            type: 'SELL', quantity: 18, price: 100, fees: 0, trade_date: '2026-01-02',
        });
        assert.equal(backdated.status, 400);
        assert.match(backdated.data.error, /Cannot sell/);
        console.log('PASS: 5 - overselling and backdated overselling are refused');
    }

    // Test 6: a new stock without a company name is refused
    {
        const { status, data } = await call('POST', '/transactions', {
            symbol: 'WIPRO', exchange: 'NSE',
            type: 'BUY', quantity: 1, price: 100, fees: 0, trade_date: '2026-01-03',
        });
        assert.equal(status, 400);
        assert.match(data.error, /Company name/);
        console.log('PASS: 6 - new stock without company name is refused');
    }

    // Test 7: holdings figures, and no price means no unrealized P&L
    {
        const { status, data } = await call('GET', '/holdings');
        assert.equal(status, 200);
        assert.equal(data.holdings.length, 1);
        const holding = data.holdings[0];
        assert.equal(holding.symbol, 'TCS');
        assert.equal(holding.quantity, 15);
        assert.equal(holding.avgPrice, 110);
        assert.equal(holding.investedValue, 1650);
        assert.equal(holding.realizedPnl, 100);
        assert.equal(holding.sector, 'Unclassified');
        assert.equal(holding.currentPrice, null);
        assert.equal(holding.unrealizedPnl, null);
        assert.equal(data.summary.totalRealizedPnl, 100);
        console.log('PASS: 7 - holdings correct; no price means no unrealized P&L');
    }

    // Test 8: manual price gives unrealized P&L
    {
        const update = await call('PATCH', `/stocks/${stockId}/price`, { price: 140 });
        assert.equal(update.status, 200);

        const { data } = await call('GET', '/holdings');
        const holding = data.holdings[0];
        assert.equal(holding.currentPrice, 140);
        assert.equal(holding.priceSource, 'manual');
        assert.ok(holding.priceUpdatedAt);
        assert.equal(holding.currentValue, 2100);
        assert.equal(holding.unrealizedPnl, 450);
        assert.equal(holding.returnPercent, 27.27);
        console.log('PASS: 8 - manual price gives unrealized P&L 450');
    }

    // Test 9: invalid and unknown price updates are refused
    {
        const negative = await call('PATCH', `/stocks/${stockId}/price`, { price: -5 });
        assert.equal(negative.status, 400);
        const unknown = await call('PATCH', '/stocks/9999/price', { price: 100 });
        assert.equal(unknown.status, 404);
        console.log('PASS: 9 - invalid and unknown price updates are refused');
    }

    // Test 10: history lists newest first
    {
        const { status, data } = await call('GET', '/transactions');
        assert.equal(status, 200);
        assert.equal(data.transactions.length, 3);
        assert.equal(data.transactions[0].type, 'SELL');
        assert.equal(data.transactions[0].trade_date, '2026-01-10');
        assert.equal(data.transactions[2].trade_date, '2026-01-01');
        console.log('PASS: 10 - transaction history lists newest first');
    }

    // Test 11: refused requests saved nothing
    {
        const txCount = db.prepare('SELECT COUNT(*) AS c FROM transactions').get().c;
        const stockCount = db.prepare('SELECT COUNT(*) AS c FROM stocks').get().c;
        assert.equal(txCount, 3);
        assert.equal(stockCount, 1);
        console.log('PASS: 11 - refused requests saved nothing');
    }

    console.log('All 11 tests passed.');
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