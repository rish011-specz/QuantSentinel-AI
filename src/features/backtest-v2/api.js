// src/features/backtest-v2/api.js
// Loads the generated Backtest V2 results from the Express server (GET /api/backtest-v2).
// Set VITE_API_BASE only if your API is on a different origin than the Vite dev server.
import { validateShape } from './derive.js';
import { API_URL } from '../../services/config';

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE)
    || API_URL;

export async function fetchBacktestV2(signal) {
    const timeoutController = new AbortController();
    const upstreamSignal = signal;
    let timeoutId = null;
    if (upstreamSignal) {
        if (upstreamSignal.aborted) timeoutController.abort();
        else upstreamSignal.addEventListener('abort', () => timeoutController.abort(), { once: true });
    }
    timeoutId = setTimeout(() => timeoutController.abort(), 20_000);

    let res;
    try {
        res = await fetch(`${BASE}/api/backtest-v2-results`, {
            signal: timeoutController.signal,
            headers: { Accept: 'application/json' },
        });
    } catch (error) {
        if (upstreamSignal?.aborted) throw error;
        if (timeoutController.signal.aborted) throw new Error('Backtest V2 request timed out.');
        throw new Error('Cannot reach the backend. Make sure it is running (npm run server).');
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok) {
        const err = new Error((body && body.error) || `Request failed (HTTP ${res.status})`);
        err.hint = body && body.hint; err.status = res.status;
        throw err;
    }
    return validateShape(body);
}
