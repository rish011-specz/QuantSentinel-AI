// The only place where the frontend talks to the backend.
// Change VITE_API_URL in a .env file in the project root if the backend moves.
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
    constructor(message, { status = 0, detail = null, code = null } = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.detail = detail;
        this.code = code;
    }
}

async function request(path, { signal } = {}) {
    let res;
    try {
        res = await fetch(`${BASE_URL}${path}`, { signal });
    } catch (err) {
        if (err.name === 'AbortError') throw err;
        throw new ApiError(`Cannot reach the backend at ${BASE_URL}. Is the server running?`, { code: 'NETWORK' });
    }

    let body = null;
    try {
        body = await res.json();
    } catch {
        // response was not JSON
    }

    if (!res.ok) {
        throw new ApiError(body?.error || `Request failed (HTTP ${res.status})`, {
            status: res.status,
            detail: body?.detail ?? null,
            code: body?.code ?? null,
        });
    }
    return body;
}

export const getMarketOverview = (options) => request('/api/market/overview', options);