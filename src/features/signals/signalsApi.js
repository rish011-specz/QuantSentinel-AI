// src/features/signals/signalsApi.js
// Frontend API for the AI Signals feature.
import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/signals`;

async function request(url, opts = {}) {
    const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...opts,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
}

/** Current scan status + results so far */
export function fetchScanStatus() {
    return request(`${BASE}/scan`);
}

/** Start a market scan. force=true overrides cache. */
export function startScan(force = false) {
    return request(`${BASE}/scan/start${force ? '?force=true' : ''}`, { method: 'POST' });
}

/** Full signal detail for one stock */
export function fetchStockSignal(symbol) {
    return request(`${BASE}/stock/${encodeURIComponent(symbol)}`);
}

/** AI explanation for a stock signal */
export function requestExplanation(symbol) {
    return request(`${BASE}/explain`, {
        method: 'POST',
        body: JSON.stringify({ symbol }),
    });
}
