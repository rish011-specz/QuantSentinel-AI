import { API_URL } from '../../services/config';

const BASE = `${API_URL}/api/real-broker`;

async function request(path) {
    let response;
    try {
        response = await fetch(`${BASE}${path}`, { headers: { Accept: 'application/json' } });
    } catch {
        throw new Error('Cannot reach the backend. Make sure it is running (npm run server).');
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error('The backend returned an unreadable broker response.');
    }
    if (!response.ok) throw new Error(data?.error || `Request failed (status ${response.status}).`);
    return data;
}

export const getConnectionStatus = () => request('/status');
export const checkBrokerConnection = () => request('/check');
export const syncBrokerAccount = () => request('/sync');
