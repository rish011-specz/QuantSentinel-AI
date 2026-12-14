import assert from 'node:assert/strict';
import express from 'express';
import { createRealBrokerRouter } from './routes.js';
import { createUpstoxReadOnlyClient, UpstoxReadOnlyError } from './upstoxReadOnly.js';

const profileResponse = {
    status: 'success',
    data: {
        broker: 'UPSTOX',
        user_name: 'Test Account',
        user_id: 'AB123456',
        user_type: 'individual',
        is_active: true,
        exchanges: ['NSE'],
        products: ['D'],
        email: 'should-not-be-returned@example.invalid',
    },
};

function response(body, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    };
}

{
    let calls = 0;
    const client = createUpstoxReadOnlyClient({
        env: { UPSTOX_BROKER_READONLY_ENABLED: 'false', UPSTOX_ANALYTICS_TOKEN: 'not-used' },
        fetchImpl: async () => { calls += 1; return response(profileResponse); },
    });
    assert.equal(client.isConfigured(), false);
    await assert.rejects(client.getProfile(), (error) => error.code === 'DISCONNECTED');
    assert.equal(calls, 0);
    console.log('PASS: disabled or missing broker opt-in makes no upstream request');
}

{
    const requests = [];
    const env = { UPSTOX_BROKER_READONLY_ENABLED: 'true', UPSTOX_ANALYTICS_TOKEN: 'unit-test-token' };
    const client = createUpstoxReadOnlyClient({
        env,
        fetchImpl: async (url, options) => {
            requests.push({ url: new URL(url), options });
            if (new URL(url).pathname === '/v2/user/profile') return response(profileResponse);
            if (new URL(url).pathname === '/v2/market-quote/quotes') {
                return response({ status: 'success', data: { 'NSE_EQ:TCS': { symbol: 'TCS', instrument_token: 'NSE_EQ|INE467B01029', last_price: 10 } } });
            }
            return response({ status: 'success', data: [] });
        },
    });
    assert.equal(client.isConfigured(), true);
    await client.getProfile();
    await client.getHoldings();
    await client.getPositions();
    await client.getFunds();
    await client.getOrders();
    await client.getQuotes(['NSE_EQ|INE467B01029']);
    assert.equal(requests.length, 6);
    assert.ok(requests.every(({ options }) => options.method === 'GET'));
    assert.ok(requests.every(({ url }) => url.hostname === 'api.upstox.com' && url.pathname.startsWith('/v2/')));
    assert.ok(requests.every(({ url }) => !/\/order\/(?:place|modify|cancel|replace)(?:\/|$)/i.test(url.pathname)));
    assert.ok(requests.every(({ options }) => options.headers.Authorization === 'Bearer unit-test-token'));
    assert.ok(requests.some(({ url }) => url.pathname === '/v2/user/get-funds-and-margin' && url.searchParams.get('segment') === 'SEC'));
    assert.ok(requests.some(({ url }) => url.pathname === '/v2/market-quote/quotes'));
    console.log('PASS: permitted profile, portfolio, funds, current-day orders, and quote reads use GET only');
}

for (const [status, code] of [[401, 'EXPIRED'], [403, 'ACCESS_DENIED'], [429, 'RATE_LIMIT']]) {
    const client = createUpstoxReadOnlyClient({
        env: { UPSTOX_BROKER_READONLY_ENABLED: 'true', UPSTOX_ANALYTICS_TOKEN: 'test-token' },
        fetchImpl: async () => response({ status: 'error' }, status),
    });
    await assert.rejects(client.getProfile(), (error) => error instanceof UpstoxReadOnlyError && error.code === code);
}
console.log('PASS: expired, denied/static-IP, and rate-limited token responses are distinguished');

{
    let requestCount = 0;
    const client = createUpstoxReadOnlyClient({
        env: { UPSTOX_BROKER_READONLY_ENABLED: 'true', UPSTOX_ANALYTICS_TOKEN: 'test-token' },
        fetchImpl: async () => { requestCount += 1; throw new Error('network detail must not escape'); },
    });
    await assert.rejects(client.getProfile(), (error) => error.code === 'NETWORK' && !error.message.includes('network detail'));
    assert.equal(requestCount, 1);
    console.log('PASS: network failures surface without leaking request details');
}

const fakeClient = {
    isConfigured: () => true,
    async getProfile() { return profileResponse.data; },
    async getHoldings() {
        return [{ trading_symbol: 'TCS', exchange: 'NSE', quantity: 2, average_price: 100, last_price: 110, pnl: 20, instrument_token: 'NSE_EQ|INE467B01029' }];
    },
    async getPositions() { return []; },
    async getFunds() { return { equity: { available_margin: 5000, used_margin: 100 } }; },
    async getOrders() {
        return [{ order_id: 'ORDER-1', trading_symbol: 'TCS', transaction_type: 'BUY', quantity: 2, filled_quantity: 2, status: 'complete', status_message_raw: 'must not be returned' }];
    },
    async getQuotes() { return { 'NSE_EQ:TCS': { symbol: 'TCS', instrument_token: 'NSE_EQ|INE467B01029', last_price: 110 } }; },
};

{
    const app = express();
    app.use('/api/real-broker', createRealBrokerRouter({ client: fakeClient, now: () => Date.parse('2026-12-13T12:00:00Z') }));
    const server = await new Promise((resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    const base = `http://127.0.0.1:${server.address().port}/api/real-broker`;
    const headers = { Origin: 'http://localhost:5173' };
    try {
        const blocked = await fetch(`${base}/status`);
        assert.equal(blocked.status, 403);
        const externalOrigin = await fetch(`${base}/status`, { headers: { Origin: 'https://attacker.example' } });
        assert.equal(externalOrigin.status, 403);

        const status = await fetch(`${base}/status`, { headers });
        assert.equal((await status.json()).status, 'not_checked');
        const checked = await fetch(`${base}/check`, { headers });
        const checkedData = await checked.json();
        assert.equal(checkedData.status, 'connected');
        assert.equal(checkedData.profile.accountId, '****3456');
        assert.equal(JSON.stringify(checkedData).includes('should-not-be-returned@example.invalid'), false);

        const syncedResponse = await fetch(`${base}/sync`, { headers });
        const synced = await syncedResponse.json();
        assert.equal(synced.status, 'connected');
        assert.equal(synced.datasets.holdings.data[0].symbol, 'TCS');
        assert.equal(synced.datasets.funds.data.availableMargin, 5000);
        assert.equal(synced.datasets.orders.data[0].orderId, 'ORDER-1');
        assert.equal(JSON.stringify(synced).includes('status_message_raw'), false);
        assert.equal(synced.lastSyncedAt, '2026-12-13T12:00:00.000Z');
        const cacheControl = syncedResponse.headers.get('cache-control');
        assert.equal(cacheControl, 'no-store');
        console.log('PASS: local-only routes sanitize account data and synchronize datasets without persistence');
    } finally {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
}

{
    const partialClient = {
        ...fakeClient,
        async getHoldings() { throw new UpstoxReadOnlyError('ACCESS_DENIED', 'provider detail must not be surfaced'); },
    };
    const app = express();
    app.use('/api/real-broker', createRealBrokerRouter({ client: partialClient }));
    const server = await new Promise((resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
        const result = await fetch(`http://127.0.0.1:${server.address().port}/api/real-broker/sync`, {
            headers: { Origin: 'http://localhost:5173' },
        });
        const body = await result.json();
        assert.equal(body.status, 'connected');
        assert.equal(body.datasets.holdings.status, 'error');
        assert.match(body.datasets.holdings.message, /static-IP allowlisting/i);
        assert.equal(body.datasets.positions.status, 'empty');
        assert.equal(body.datasets.funds.status, 'available');
        console.log('PASS: partial API permission failures do not hide successful datasets or leak provider detail');
    } finally {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
}

{
    const app = express();
    const expiredClient = {
        ...fakeClient,
        async getProfile() { throw new UpstoxReadOnlyError('EXPIRED', 'token must not be surfaced'); },
    };
    app.use('/api/real-broker', createRealBrokerRouter({ client: expiredClient }));
    const server = await new Promise((resolve) => {
        const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
        const result = await fetch(`http://127.0.0.1:${server.address().port}/api/real-broker/check`, {
            headers: { Origin: 'http://localhost:5173' },
        });
        const body = await result.json();
        assert.equal(body.status, 'expired');
        assert.equal(body.message.includes('token must not be surfaced'), false);
        console.log('PASS: token expiry is reported without exposing provider error details');
    } finally {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
}

console.log('All read-only broker tests passed. No live broker API was called.');
