const API_BASE = 'https://api.upstox.com/v2';
const REQUEST_TIMEOUT_MS = 10000;
const MAX_INSTRUMENT_KEYS = 500;

const ENDPOINTS = Object.freeze({
    profile: '/user/profile',
    holdings: '/portfolio/long-term-holdings',
    positions: '/portfolio/short-term-positions',
    funds: '/user/get-funds-and-margin',
    orders: '/order/retrieve-all',
    quotes: '/market-quote/quotes',
});

export class UpstoxReadOnlyError extends Error {
    constructor(code, message) {
        super(message);
        this.name = 'UpstoxReadOnlyError';
        this.code = code;
    }
}

function responseError(status) {
    if (status === 401) return new UpstoxReadOnlyError('EXPIRED', 'The Upstox Analytics Token is expired or revoked.');
    if (status === 403) return new UpstoxReadOnlyError('ACCESS_DENIED', 'Upstox denied this account-data request. Check API access and static-IP allowlisting.');
    if (status === 429) return new UpstoxReadOnlyError('RATE_LIMIT', 'Upstox rate limit reached. Try again later.');
    return new UpstoxReadOnlyError('UPSTREAM', 'Upstox could not provide this data right now.');
}

export function createUpstoxReadOnlyClient({
    env = process.env,
    fetchImpl = globalThis.fetch,
    timeoutMs = REQUEST_TIMEOUT_MS,
} = {}) {
    const isConfigured = () =>
        env.UPSTOX_BROKER_READONLY_ENABLED === 'true' &&
        typeof env.UPSTOX_ANALYTICS_TOKEN === 'string' &&
        env.UPSTOX_ANALYTICS_TOKEN.trim().length > 0;

    async function get(endpoint, query = {}) {
        if (!Object.values(ENDPOINTS).includes(endpoint)) {
            throw new UpstoxReadOnlyError('NOT_ALLOWED', 'This Upstox endpoint is not enabled for read-only access.');
        }
        if (!isConfigured()) {
            throw new UpstoxReadOnlyError('DISCONNECTED', 'Read-only broker access is not configured on the server.');
        }

        const url = new URL(`${API_BASE}${endpoint}`);
        for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

        let response;
        try {
            response = await fetchImpl(url.toString(), {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${env.UPSTOX_ANALYTICS_TOKEN.trim()}`,
                },
                signal: AbortSignal.timeout(timeoutMs),
            });
        } catch {
            throw new UpstoxReadOnlyError('NETWORK', 'Could not reach Upstox. Check the server connection and try again.');
        }

        let body;
        try {
            body = await response.json();
        } catch {
            throw new UpstoxReadOnlyError('UPSTREAM', 'Upstox returned an unreadable response.');
        }

        if (!response.ok || body?.status === 'error') throw responseError(response.status);
        return body?.data ?? body;
    }

    return Object.freeze({
        isConfigured,
        getProfile: () => get(ENDPOINTS.profile),
        getHoldings: () => get(ENDPOINTS.holdings),
        getPositions: () => get(ENDPOINTS.positions),
        getFunds: () => get(ENDPOINTS.funds, { segment: 'SEC' }),
        getOrders: () => get(ENDPOINTS.orders),
        getQuotes(instrumentKeys) {
            if (!Array.isArray(instrumentKeys)) {
                throw new UpstoxReadOnlyError('INVALID_REQUEST', 'Instrument keys must be a list.');
            }
            const keys = [...new Set(instrumentKeys)]
                .filter((key) => typeof key === 'string' && /^[A-Z0-9_]+\|[A-Z0-9.-]+$/i.test(key))
                .slice(0, MAX_INSTRUMENT_KEYS);
            if (keys.length === 0) return Promise.resolve({});
            return get(ENDPOINTS.quotes, { instrument_key: keys.join(',') });
        },
    });
}

export const MAX_READONLY_QUOTE_INSTRUMENTS = MAX_INSTRUMENT_KEYS;
