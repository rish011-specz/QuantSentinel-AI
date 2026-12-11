// src/features/backtest-v2/api.js
// Loads the generated Backtest V2 results from the Express server (GET /api/backtest-v2).
// Set VITE_API_BASE only if your API is on a different origin than the Vite dev server.
import { validateShape } from './derive.js';

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE) || '';

export async function fetchBacktestV2(signal) {
    const res = await fetch(`${BASE}/api/backtest-v2-results`, { signal, headers: { Accept: 'application/json' } });
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok) {
        const err = new Error((body && body.error) || `Request failed (HTTP ${res.status})`);
        err.hint = body && body.hint; err.status = res.status;
        throw err;
    }
    return validateShape(body);
}
