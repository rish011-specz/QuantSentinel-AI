// server/services/testGoalsAlerts.js
// Tests goals, alerts and the portfolio context on a TEMPORARY database.
// Your real database (server/data/quantsentinel.db) is never touched.

import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { calculateGoalProgress, evaluateAlert, projectMonthsToTarget } from './goalsAlerts.js';

// ---------- Pure logic ----------
{
    assert.deepEqual(projectMonthsToTarget({ startValue: 500, targetValue: 1000, annualReturnPercent: 0, monthlyContribution: 100 }), { reached: true, months: 5 });
    assert.deepEqual(projectMonthsToTarget({ startValue: 1000, targetValue: 1210, annualReturnPercent: 12, monthlyContribution: 0 }), { reached: true, months: 20 });
    assert.deepEqual(projectMonthsToTarget({ startValue: 2000, targetValue: 1000, annualReturnPercent: 5, monthlyContribution: 0 }), { reached: true, months: 0 });
    assert.deepEqual(projectMonthsToTarget({ startValue: 0, targetValue: 1000, annualReturnPercent: 5, monthlyContribution: 0 }), { reached: false, months: null });
    console.log('PASS: 1 - projection months');
}

{
    const goal = { targetValue: 1000, targetInvested: 800, expectedAnnualReturn: 0, monthlyContribution: 100 };
    const priced = calculateGoalProgress(goal, { allPriced: true, currentValue: 500, investedValue: 400, holdingsCount: 2 });
    assert.equal(priced.value.percent, 50);
    assert.equal(priced.value.remaining, 500);
    assert.equal(priced.invested.percent, 50);
    assert.equal(priced.projection.months, 5);
    assert.equal(priced.projection.hypothetical, true);

    const unpriced = calculateGoalProgress(goal, { allPriced: false, currentValue: null, investedValue: 400, holdingsCount: 2 });
    assert.equal(unpriced.value.available, false);
    assert.equal(unpriced.projection.available, false);
    assert.equal(unpriced.invested.available, true);

    const empty = calculateGoalProgress(goal, { allPriced: false, currentValue: null, investedValue: 0, holdingsCount: 0 });
    assert.equal(empty.value.current, 0);
    assert.equal(empty.projection.months, 10);

    const noAssumption = calculateGoalProgress(
        { targetValue: 1000, targetInvested: null, expectedAnnualReturn: null, monthlyContribution: null },
        { allPriced: true, currentValue: 500, investedValue: 400, holdingsCount: 2 }
    );
    assert.equal(noAssumption.projection, null);
    assert.equal(noAssumption.invested, null);
    console.log('PASS: 2 - goal progress and projection rules');
}

{
    const context = {
        totals: { allPriced: true, currentValue: 2300, holdingsCount: 2 },
        allocation: {
            basis: 'current value',
            byStock: [{ name: 'TCS (NSE)', percent: 91.3 }, { name: 'INFY (NSE)', percent: 8.7 }],
            bySector: [{ name: 'IT Services', percent: 91.3 }, { name: 'Unclassified', percent: 8.7 }],
        },
    };
    const alert = (type, threshold, extra = {}) => ({ type, threshold, active: 1, ...extra });

    assert.equal(evaluateAlert(alert('PORTFOLIO_VALUE_BELOW', 3000), context, null).status, 'triggered');
    assert.equal(evaluateAlert(alert('PORTFOLIO_VALUE_BELOW', 2000), context, null).status, 'ok');
    assert.equal(evaluateAlert(alert('PORTFOLIO_VALUE_ABOVE', 2000), context, null).status, 'triggered');
    const notPriced = { ...context, totals: { allPriced: false, currentValue: null, holdingsCount: 2 } };
    assert.equal(evaluateAlert(alert('PORTFOLIO_VALUE_BELOW', 3000), notPriced, null).status, 'unavailable');

    assert.equal(evaluateAlert(alert('STOCK_CONCENTRATION', 25), context, null).status, 'triggered');
    assert.equal(evaluateAlert(alert('STOCK_CONCENTRATION', 95), context, null).status, 'ok');
    assert.equal(evaluateAlert(alert('SECTOR_CONCENTRATION', 40), context, null).status, 'triggered');
    const noSectors = { ...context, allocation: { ...context.allocation, bySector: [{ name: 'Unclassified', percent: 100 }] } };
    assert.equal(evaluateAlert(alert('SECTOR_CONCENTRATION', 40), noSectors, null).status, 'unavailable');

    const stock = { symbol: 'TCS', current_price: 140, price_updated_at: '2026-11-27T10:00:00.000Z' };
    assert.equal(evaluateAlert(alert('STOCK_PRICE_BELOW', 150), context, stock).status, 'triggered');
    assert.equal(evaluateAlert(alert('STOCK_PRICE_ABOVE', 150), context, stock).status, 'ok');
    assert.equal(evaluateAlert(alert('STOCK_PRICE_BELOW', 150), context, { ...stock, current_price: null }).status, 'unavailable');
    assert.equal(evaluateAlert(alert('STOCK_PRICE_BELOW', 150), context, null).status, 'unavailable');

    assert.equal(evaluateAlert(alert('DAILY_LOSS_LIMIT', 500), context, null).status, 'unavailable');
    assert.equal(evaluateAlert(alert('PORTFOLIO_DRAWDOWN', 10), context, null).status, 'unavailable');
    assert.equal(evaluateAlert(alert('PERCENT_MOVEMENT', 5), context, stock).status, 'unavailable');
    assert.equal(evaluateAlert(alert('PORTFOLIO_VALUE_BELOW', 3000, { active: 0 }), context, null).status, 'paused');
    console.log('PASS: 3 - alert checks (including honest "unavailable" for history-based alerts)');
}

// ---------- Routes on a temporary database ----------
const testDbPath = path.join(os.tmpdir(), `quantsentinel-test-goals-${Date.now()}.db`);
process.env.QS_DB_PATH = testDbPath;

const { default: db } = await import('../db/database.js');
const { default: goalsAlertsRoutes } = await import('../routes/goalsAlerts.js');

const app = express();
app.use(express.json());
app.use('/api/portfolio', goalsAlertsRoutes);

const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/api/portfolio`;

async function call(method, urlPath, body) {
    const response = await fetch(base + urlPath, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: await response.json() };
}

try {
    // Setup: TCS, 10 shares bought at 100, manual price 140 (value 1400, invested 1000)
    const tcsId = Number(
        db
            .prepare('INSERT INTO stocks (symbol, exchange, company_name, current_price, price_source, price_updated_at) VALUES (?, ?, ?, ?, ?, ?)')
            .run('TCS', 'NSE', 'Tata Consultancy Services', 140, 'manual', '2026-11-27T10:00:00.000Z').lastInsertRowid
    );
    db.prepare('INSERT INTO transactions (stock_id, type, quantity, price, fees, trade_date) VALUES (?, ?, ?, ?, ?, ?)').run(
        tcsId, 'BUY', 10, 100, 0, '2026-01-01'
    );

    // Goals
    {
        assert.equal((await call('GET', '/goals')).data.goal, null);

        assert.equal((await call('PUT', '/goals', {})).status, 400);
        assert.equal((await call('PUT', '/goals', { target_value: -5 })).status, 400);
        assert.equal((await call('PUT', '/goals', { target_value: 1000, expected_annual_return: 500 })).status, 400);

        const saved = await call('PUT', '/goals', { target_value: 5000, target_invested: 2000, expected_annual_return: 0, monthly_contribution: 100 });
        assert.equal(saved.status, 200);

        const { data } = await call('GET', '/goals');
        assert.equal(data.goal.targetValue, 5000);
        assert.equal(data.progress.value.percent, 28);
        assert.equal(data.progress.invested.percent, 50);
        assert.equal(data.progress.projection.months, 36);
        assert.equal(data.progress.projection.hypothetical, true);

        await call('DELETE', '/goals');
        assert.equal((await call('GET', '/goals')).data.goal, null);
        console.log('PASS: 4 - goals save, validate, progress, clear');
    }

    // Alerts
    {
        const bad = [
            { type: 'NOPE', threshold: 5 },
            { type: 'PORTFOLIO_VALUE_BELOW', threshold: 0 },
            { type: 'STOCK_CONCENTRATION', threshold: 150 },
            { type: 'STOCK_PRICE_ABOVE', threshold: 200 },
            { type: 'STOCK_PRICE_ABOVE', threshold: 200, stock_id: 999 },
        ];
        for (const body of bad) {
            assert.equal((await call('POST', '/alerts', body)).status, 400, JSON.stringify(body));
        }

        const first = await call('POST', '/alerts', { type: 'PORTFOLIO_VALUE_BELOW', threshold: 2000 });
        assert.equal(first.status, 201);
        assert.equal((await call('POST', '/alerts', { type: 'STOCK_PRICE_ABOVE', threshold: 200, stock_id: tcsId })).status, 201);
        assert.equal((await call('POST', '/alerts', { type: 'SECTOR_CONCENTRATION', threshold: 40 })).status, 201);
        assert.equal((await call('POST', '/alerts', { type: 'DAILY_LOSS_LIMIT', threshold: 500 })).status, 201);

        const list = await call('GET', '/alerts');
        assert.equal(list.data.alerts.length, 4);
        assert.equal(list.data.monitoring.live, false);
        const byType = Object.fromEntries(list.data.alerts.map((a) => [a.type, a]));
        assert.equal(byType.PORTFOLIO_VALUE_BELOW.status, 'triggered');
        assert.equal(byType.STOCK_PRICE_ABOVE.status, 'ok');
        assert.equal(byType.STOCK_PRICE_ABOVE.symbol, 'TCS');
        assert.equal(byType.SECTOR_CONCENTRATION.status, 'unavailable');
        assert.equal(byType.DAILY_LOSS_LIMIT.status, 'unavailable');

        const firstId = first.data.id;
        assert.equal((await call('PATCH', `/alerts/${firstId}`, { active: 'no' })).status, 400);
        assert.equal((await call('PATCH', `/alerts/${firstId}`, { active: false })).status, 200);
        const paused = (await call('GET', '/alerts')).data.alerts.find((a) => a.id === firstId);
        assert.equal(paused.status, 'paused');
        assert.equal(paused.active, false);
        assert.equal((await call('PATCH', '/alerts/9999', { active: true })).status, 404);

        assert.equal((await call('DELETE', `/alerts/${firstId}`)).status, 200);
        assert.equal((await call('DELETE', `/alerts/${firstId}`)).status, 404);
        assert.equal((await call('GET', '/alerts')).data.alerts.length, 3);
        console.log('PASS: 5 - alerts create, validate, check, pause, delete');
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