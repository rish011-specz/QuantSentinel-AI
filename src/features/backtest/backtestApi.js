// src/features/backtest/backtestApi.js
import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/backtest-v2`;

async function request(path) {
    let response;
    try {
        response = await fetch(`${BASE}${path}`);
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
        const message = data?.error || `Request failed (status ${response.status}).`;
        throw new Error(data?.detail ? `${message} ${data.detail}` : message);
    }
    return data;
}

export const fetchBacktest = () => request('');

export const fetchSeries = (strategy, period, symbol) =>
    request(`/series/${encodeURIComponent(strategy)}/${encodeURIComponent(period)}/${encodeURIComponent(symbol)}`);