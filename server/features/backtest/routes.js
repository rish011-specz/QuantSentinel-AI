import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESULTS_FILE = path.resolve(__dirname, '../../../backtest-results.json');

export function createBacktestRouter() {
    const router = express.Router();

    router.get('/results', (req, res) => {
        try {
            if (!fs.existsSync(RESULTS_FILE)) {
                return res.status(404).json({
                    error: 'No backtest results yet. Run: node server/features/backtest/run.js',
                });
            }
            const raw = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8'));
            const results = (raw.results || []).map(({ tradeList, equityCurve, ...summary }) => summary);
            res.json({ ...raw, results });
        } catch (error) {
            res.status(500).json({ error: 'Could not read backtest results.', detail: error.message });
        }
    });

    return router;
}