// server/routes/performance.js
// GET /api/portfolio/performance?range=ALL   (1D, 1W, 1M, 3M, 6M, 1Y or ALL)
// Read-only. Built from your transactions only; no prices are invented.

import { Router } from 'express';
import db from '../db/database.js';
import { buildPerformance, RANGES } from '../services/performanceCalculator.js';

const router = Router();

function localToday() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
}

router.get('/', (req, res) => {
    try {
        const range = String(req.query.range ?? 'ALL').toUpperCase();
        if (!RANGES.includes(range)) {
            return res.status(400).json({ error: `Range must be one of: ${RANGES.join(', ')}.` });
        }

        const transactions = db
            .prepare(
                'SELECT id, stock_id, type, quantity, price, fees, trade_date FROM transactions ORDER BY trade_date, id'
            )
            .all();

        return res.json(buildPerformance(transactions, range, localToday()));
    } catch (error) {
        console.error('Could not build performance data.', error);
        return res.status(500).json({ error: 'Could not build performance data.' });
    }
});

export default router;