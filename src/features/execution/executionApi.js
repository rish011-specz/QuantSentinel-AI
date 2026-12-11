// src/features/execution/executionApi.js
import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/execution`;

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
    if (!response.ok) {
        // A refused order (422) still carries the stored proposal and its checks, so keep the body on the error.
        const error = new Error(data?.error || `Request failed (status ${response.status}).`);
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data;
}

const send = (method, body) => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});

export const getStatus = () => request('/status');
export const getProposals = () => request('/proposals?limit=50');
export const getAudit = () => request('/audit?limit=100');
export const verifyAudit = () => request('/audit/verify');
export const proposeOrder = (payload) => request('/propose', send('POST', payload));
export const confirmOrder = (id, confirmedBy) => request(`/proposals/${id}/confirm`, send('POST', { confirmedBy }));
export const cancelOrder = (id, cancelledBy) => request(`/proposals/${id}/cancel`, send('POST', { cancelledBy }));
export const setKillSwitch = (halted, by, reason) => request('/kill-switch', send('POST', { halted, by, reason }));
export const saveSettings = (settings, by) => request('/settings', send('PUT', { settings, by }));
