// src/services/portfolioApi.js
// Talks to the Portfolio backend (server/routes).

import { API_URL } from './config';

const API_BASE = `${API_URL}/api/portfolio`;

async function request(path, options) {
    let response;
    try {
        response = await fetch(`${API_BASE}${path}`, options);
    } catch {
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

function jsonOptions(method, body) {
    return {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    };
}

export function fetchHoldings() {
    return request('/holdings');
}

export function fetchTransactions() {
    return request('/transactions');
}

export function fetchPerformance(range) {
    return request(`/performance?range=${encodeURIComponent(range)}`);
}

export function createTransaction(payload) {
    return request('/transactions', jsonOptions('POST', payload));
}

export function updateStockPrice(stockId, price) {
    return request(`/stocks/${stockId}/price`, jsonOptions('PATCH', { price }));
}

export function updateStock(stockId, payload) {
    return request(`/stocks/${stockId}`, jsonOptions('PATCH', payload));
}

export function deleteStock(stockId, confirmSymbol) {
    return request(`/stocks/${stockId}`, jsonOptions('DELETE', { confirm_symbol: confirmSymbol }));
}

export function fetchGoal() {
    return request('/goals');
}

export function saveGoal(payload) {
    return request('/goals', jsonOptions('PUT', payload));
}

export function deleteGoal() {
    return request('/goals', { method: 'DELETE' });
}

export function fetchAlerts() {
    return request('/alerts');
}

export function createAlert(payload) {
    return request('/alerts', jsonOptions('POST', payload));
}

export function setAlertActive(id, active) {
    return request(`/alerts/${id}`, jsonOptions('PATCH', { active }));
}

export function deleteAlert(id) {
    return request(`/alerts/${id}`, { method: 'DELETE' });
}