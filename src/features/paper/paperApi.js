// src/features/paper/paperApi.js
import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/paper`;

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

const post = (body) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
});

export const getAccount = () => request('/account');
export const getOrders = () => request('/orders');
export const setupAccount = (startingBank) => request('/setup', post({ startingBank }));
export const transferMoney = (direction, amount) => request('/transfer', post({ direction, amount }));
export const previewOrder = (payload) => request('/preview', post(payload));
export const placeOrder = (payload) => request('/order', post(payload));
export const reviewOrder = (payload) => request('/review', post(payload));