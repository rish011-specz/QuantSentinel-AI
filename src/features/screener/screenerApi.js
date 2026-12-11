// src/features/screener/screenerApi.js
import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/screener`;

async function request(path, options) {
    let response;
    try {
        response = await fetch(`${BASE}${path}`, options);
    } catch {
        throw new Error('Cannot reach the backend. Make sure it is running (npm run server).');
    }
    let data = null;
    try {
        data = await response.json();
    } catch {
        data = null;
    }
    if (!response.ok) throw new Error(data?.error || `Request failed (status ${response.status}).`);
    return data;
}

export function fetchScreener() {
    return request('');
}

export function startScreener(force = false) {
    return request(`/start${force ? '?force=true' : ''}`, { method: 'POST' });
}