// server/routes/goalsAlerts.js
// Portfolio goals and alerts API (mounted at /api/portfolio, so paths are /goals and /alerts).
// Alerts are checked against MANUAL prices when requested. No live monitoring exists.

import { Router } from 'express';
import db from '../db/database.js';
import { buildPortfolioContext } from '../services/portfolioContext.js';
import { ALERT_TYPES, calculateGoalProgress, evaluateAlert } from '../services/goalsAlerts.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS portfolio_goal (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    target_value REAL,
    target_invested REAL,
    expected_annual_return REAL,
    monthly_contribution REAL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS portfolio_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    threshold REAL NOT NULL CHECK (threshold > 0),
    stock_id INTEGER,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const router = Router();

class ValidationError extends Error { }

function cleanText(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
}

function optionalNumber(value, label, { min, max, minExclusive = false } = {}) {
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    if (!Number.isFinite(number)) throw new ValidationError(`${label} must be a number.`);
    if (min !== undefined && (minExclusive ? number <= min : number < min)) {
        throw new ValidationError(minExclusive ? `${label} must be greater than ${min}.` : `${label} must be ${min} or more.`);
    }
    if (max !== undefined && number > max) throw new ValidationError(`${label} must be ${max} or less.`);
    return number;
}

function sendError(res, error, fallbackMessage) {
    if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message });
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({ error: fallbackMessage });
}

function toGoal(row) {
    return {
        targetValue: row.target_value,
        targetInvested: row.target_invested,
        expectedAnnualReturn: row.expected_annual_return,
        monthlyContribution: row.monthly_contribution,
        updatedAt: row.updated_at,
    };
}

// ---------- Goals ----------

router.get('/goals', (req, res) => {
    try {
        const row = db.prepare('SELECT * FROM portfolio_goal WHERE id = 1').get();
        if (!row) return res.json({ goal: null, progress: null });
        const goal = toGoal(row);
        const context = buildPortfolioContext(db);
        return res.json({ goal, progress: calculateGoalProgress(goal, context.totals) });
    } catch (error) {
        return sendError(res, error, 'Could not load the goal.');
    }
});

router.put('/goals', (req, res) => {
    try {
        const body = req.body ?? {};
        const targetValue = optionalNumber(body.target_value, 'Target portfolio value', { min: 0, minExclusive: true });
        const targetInvested = optionalNumber(body.target_invested, 'Target invested amount', { min: 0, minExclusive: true });
        const annualReturn = optionalNumber(body.expected_annual_return, 'Assumed annual return', { min: -50, max: 100 });
        const monthly = optionalNumber(body.monthly_contribution, 'Planned monthly addition', { min: 0 });

        if (targetValue === null && targetInvested === null) {
            throw new ValidationError('Set a target portfolio value or a target invested amount.');
        }

        db.prepare(
            `INSERT INTO portfolio_goal (id, target_value, target_invested, expected_annual_return, monthly_contribution, updated_at)
       VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         target_value = excluded.target_value,
         target_invested = excluded.target_invested,
         expected_annual_return = excluded.expected_annual_return,
         monthly_contribution = excluded.monthly_contribution,
         updated_at = excluded.updated_at`
        ).run(targetValue, targetInvested, annualReturn, monthly, new Date().toISOString());

        return res.json({ message: 'Goal saved.' });
    } catch (error) {
        return sendError(res, error, 'Could not save the goal.');
    }
});

router.delete('/goals', (req, res) => {
    try {
        db.prepare('DELETE FROM portfolio_goal WHERE id = 1').run();
        return res.json({ message: 'Goal cleared.' });
    } catch (error) {
        return sendError(res, error, 'Could not clear the goal.');
    }
});

// ---------- Alerts ----------

router.get('/alerts', (req, res) => {
    try {
        const context = buildPortfolioContext(db);
        const rows = db.prepare('SELECT * FROM portfolio_alerts ORDER BY id DESC').all();
        const stockStatement = db.prepare('SELECT * FROM stocks WHERE id = ?');

        const alerts = rows.map((row) => {
            const stock = row.stock_id ? stockStatement.get(row.stock_id) : null;
            const meta = ALERT_TYPES[row.type];
            const evaluation = evaluateAlert(row, context, stock);
            return {
                id: row.id,
                type: row.type,
                label: meta ? meta.label : row.type,
                unit: meta ? meta.unit : '',
                threshold: row.threshold,
                stockId: row.stock_id,
                symbol: stock ? stock.symbol : null,
                exchange: stock ? stock.exchange : null,
                active: Boolean(row.active),
                status: evaluation.status,
                message: evaluation.message,
            };
        });

        return res.json({
            alerts,
            monitoring: {
                live: false,
                note: 'Live price monitoring is not active because no market-data provider is connected. Alerts are checked against your manual prices when you open this tab or press Refresh. Nothing is sent to you.',
            },
            types: Object.entries(ALERT_TYPES).map(([type, meta]) => ({
                type,
                label: meta.label,
                unit: meta.unit,
                needsStock: meta.needsStock,
                unavailable: meta.unavailable ?? null,
            })),
        });
    } catch (error) {
        return sendError(res, error, 'Could not load alerts.');
    }
});

router.post('/alerts', (req, res) => {
    try {
        const body = req.body ?? {};
        const type = cleanText(body.type)?.toUpperCase();
        if (!type || !Object.hasOwn(ALERT_TYPES, type)) {
            throw new ValidationError('Choose a valid alert type.');
        }
        const meta = ALERT_TYPES[type];

        const threshold = Number(body.threshold);
        if (body.threshold === null || body.threshold === '' || !Number.isFinite(threshold) || threshold <= 0) {
            throw new ValidationError('Threshold must be a number greater than 0.');
        }
        if (meta.unit === '%' && threshold > 100) {
            throw new ValidationError('A percentage threshold must be 100 or less.');
        }

        let stockId = null;
        if (meta.needsStock) {
            stockId = Number(body.stock_id);
            if (!Number.isInteger(stockId) || stockId <= 0 || !db.prepare('SELECT id FROM stocks WHERE id = ?').get(stockId)) {
                throw new ValidationError('Choose a stock you have recorded.');
            }
        }

        const result = db
            .prepare('INSERT INTO portfolio_alerts (type, threshold, stock_id) VALUES (?, ?, ?)')
            .run(type, threshold, stockId);
        return res.status(201).json({ message: 'Alert saved.', id: Number(result.lastInsertRowid) });
    } catch (error) {
        return sendError(res, error, 'Could not save the alert.');
    }
});

router.patch('/alerts/:id', (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) throw new ValidationError('Alert id must be a positive whole number.');
        const body = req.body ?? {};
        if (typeof body.active !== 'boolean') throw new ValidationError('Send active as true or false.');

        const result = db.prepare('UPDATE portfolio_alerts SET active = ? WHERE id = ?').run(body.active ? 1 : 0, id);
        if (result.changes === 0) return res.status(404).json({ error: 'Alert not found.' });
        return res.json({ message: body.active ? 'Alert resumed.' : 'Alert paused.', id, active: body.active });
    } catch (error) {
        return sendError(res, error, 'Could not update the alert.');
    }
});

router.delete('/alerts/:id', (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) throw new ValidationError('Alert id must be a positive whole number.');
        const result = db.prepare('DELETE FROM portfolio_alerts WHERE id = ?').run(id);
        if (result.changes === 0) return res.status(404).json({ error: 'Alert not found.' });
        return res.json({ message: 'Alert deleted.', id });
    } catch (error) {
        return sendError(res, error, 'Could not delete the alert.');
    }
});

export default router;