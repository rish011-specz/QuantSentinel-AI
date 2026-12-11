// server/features/backtest/v2/dashboardRoutes.js
// Read-only API for the Backtest V2 dashboard (mount at /api/backtest-v2).
//   GET /   -> the generated results as JSON
//             prefers backtest-v2-dashboard.json (curves + trades), falls back to backtest-v2.json (metrics only)
// It only READS files. It never writes, never runs a backtest.

import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';

export function createBacktestV2Router({ dir = process.cwd() } = {}) {
    const router = Router();
    const cache = new Map(); // file -> { mtimeMs, body }

    function readJson(file) {
        const full = path.join(dir, file);
        if (!fs.existsSync(full)) return null;
        const { mtimeMs } = fs.statSync(full);
        const hit = cache.get(file);
        if (hit && hit.mtimeMs === mtimeMs) return hit.body;
        const body = fs.readFileSync(full, 'utf8');
        JSON.parse(body); // refuse to serve a corrupt file
        cache.set(file, { mtimeMs, body });
        return body;
    }

    router.get('/', (req, res) => {
        try {
            let body = readJson('backtest-v2-dashboard.json'), source = 'dashboard';
            if (!body) { body = readJson('backtest-v2.json'); source = 'metrics-only'; }
            if (!body) {
                return res.status(404).json({
                    error: 'No Backtest V2 results found.',
                    hint: 'Run: node server/features/backtest/v2/run.js  then  node server/features/backtest/v2/export-dashboard.js',
                });
            }
            res.set('Content-Type', 'application/json; charset=utf-8').set('X-Backtest-Source', source).set('Cache-Control', 'no-cache');
            return res.send(body);
        } catch (err) {
            console.error('Backtest V2 API error:', err);
            return res.status(500).json({ error: 'Could not read the Backtest V2 results.', detail: err.message });
        }
    });

    return router;
}
