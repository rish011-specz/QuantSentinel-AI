// src/features/profile/profileApi.js
import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/assistant`;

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

const json = (method, body) => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});

export const fetchProfile = () => request('/profile');
export const saveProfile = (payload) => request('/profile', json('PUT', payload));
export const deleteProfile = () => request('/profile', { method: 'DELETE' });
export const fetchHistory = () => request('/history');
export const clearHistory = () => request('/history', { method: 'DELETE' });