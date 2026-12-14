// server/features/progress/routes.js
// Read-only routes serving PROJECT_PROGRESS.json (live computed rollups) and allowlisted tracker docs.

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeProgressSummary } from './calculator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, '../../..');
const DEFAULT_FILE = path.join(DEFAULT_ROOT, 'PROJECT_PROGRESS.json');

export const ALLOWED_DOC_PATHS = new Set([
    'PROJECT_PROGRESS.json',
    'README.md',
    'docs/PROJECT_STATUS.md',
    'docs/PROJECT_CHANGELOG.md',
    'docs/PROJECT_ROADMAP.md',
    'docs/SYNOPSIS_OBJECTIVE_AUDIT.md',
    'docs/ACADEMIC_SUBMISSION_TRACKER.md',
    'paper/QuantSentinel-AI_IEEE_Paper.tex',
    'reports/QUANTSENTINEL_IMPLEMENTATION_REPORT.md',
    'reports/QUANTSENTINEL_SUBMISSION_READINESS.md',
    'reports/PHASE_14_TRADING_PLATFORM_INTEGRATION_REPORT.md',
    'reports/PHASE_14_1_BILINGUAL_USER_GUIDE_REPORT.md',
    'reports/PHASE_15_BASELINE_AUDIT.md',
    'reports/PHASE_15_FINAL_VERIFICATION_REPORT.md',
    'reports/IEEE_PAPER_FINAL_AUDIT.md',
    'reports/FINAL_PROJECT_STATUS.md',
    'reports/PHASE_15_1_INTEGRATION_GAP_REPORT.md',
    'reports/PHASE_15_1_INTEGRATION_COMPLETION_REPORT.md',
    'reports/PHASE_15_2_FRONTEND_COMPLETION_AUDIT.md',
    'reports/PHASE_15_2_FRONTEND_COMPLETION_REPORT.md',
    'reports/PHASE_15_4_DOCUMENTATION_COMPLETION_REPORT.md',
]);

export function createProgressRouter({ filePath = DEFAULT_FILE, rootDir = DEFAULT_ROOT } = {}) {
    const router = express.Router();

    router.get('/', (req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            if (!fs.existsSync(filePath)) {
                return res.status(404).json({ error: 'PROJECT_PROGRESS.json was not found.' });
            }
            const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            const computed = computeProgressSummary(raw);
            res.json({
                ...raw,
                computed,
                fetchedAt: new Date().toISOString(),
            });
        } catch (error) {
            res.status(500).json({ error: 'Could not read project progress data.', detail: error.message });
        }
    });

    router.get('/doc', (req, res) => {
        res.set('Cache-Control', 'no-store');
        const requested = String(req.query.path || '').replace(/\\/g, '/').trim();
        if (!ALLOWED_DOC_PATHS.has(requested)) {
            return res.status(403).json({
                error: 'Requested path is outside the allowlisted repository documentation.',
            });
        }
        const resolvedRoot = path.resolve(rootDir);
        const target = path.resolve(resolvedRoot, requested);
        if (!target.startsWith(resolvedRoot + path.sep) && target !== resolvedRoot) {
            return res.status(403).json({ error: 'Invalid documentation path.' });
        }
        if (!fs.existsSync(target)) {
            return res.status(404).json({ error: `Document not found: ${requested}` });
        }
        try {
            const stat = fs.statSync(target);
            const content = fs.readFileSync(target, 'utf8');
            res.json({
                path: requested,
                sizeBytes: stat.size,
                modifiedAt: stat.mtime.toISOString(),
                content,
            });
        } catch (error) {
            res.status(500).json({ error: 'Could not read document.', detail: error.message });
        }
    });

    return router;
}
