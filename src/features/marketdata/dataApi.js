// src/features/marketdata/dataApi.js
// Talks to the market data backend (server/features/marketdata/routes.js).

import { API_URL } from '../../services/config';

const API_BASE = `${API_URL}/api/data`;

async function request(path, options) {
    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, options);
    } catch (error) {
        if (options?.signal?.aborted) throw error;
        throw new Error('Cannot reach the backend. Make sure it is running (npm run server).');
    }

    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }

    if (!response.ok) {
        throw new Error(data?.error || `Request failed (status ${response.status}).`);
    }
    return data;
}

export function fetchIndices() {
    return request('/indices');
}

export function fetchIndexHistory(indexId, range) {
    return request(`/history/${encodeURIComponent(indexId)}?range=${encodeURIComponent(range)}`);
}

export function refreshPrices() {
    return request('/refresh-prices', { method: 'POST' });
}

export function fetchPortfolioAnalytics() {
    return request('/portfolio-analytics');
}


export function fetchStock(symbol, range, options = {}) {
    return request(`/stock/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}`, options);
}