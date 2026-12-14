import assert from 'node:assert/strict';
import express from 'express';
import { createMlServiceRouter } from './routes.js';
import sentimentClient from './sentimentClient.cjs';

const { MlServiceError } = sentimentClient;

async function withServer(router, run) {
    const app = express();
    app.use('/api/ml', router);
    const server = await new Promise((resolve) => {
        const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    try {
        await run(`http://127.0.0.1:${server.address().port}/api/ml`);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
        });
    }
}

async function readJson(response) {
    return { status: response.status, body: await response.json() };
}

const sentimentResult = {
    company: 'Reliance Industries',
    available: false,
    headlines: 0,
    label: 'Unavailable',
    score: null,
    counts: { positive: 0, negative: 0, neutral: 0 },
    items: [],
};

async function testSentimentProxyAndEmptyFeed() {
    let call;
    const router = createMlServiceRouter({
        getCompanySentiment: async (company, limit, options) => {
            call = { company, limit, must: options.must, mlUrl: options.mlUrl };
            return sentimentResult;
        },
        getHealth: async () => ({ status: 'ok' }),
    });

    await withServer(router, async (base) => {
        const response = await fetch(`${base}/sentiment?company=Reliance%20Industries&must=reliance&limit=5`);
        const result = await readJson(response);
        assert.equal(result.status, 200);
        assert.deepEqual(result.body, sentimentResult);
        assert.deepEqual(call, {
            company: 'Reliance Industries',
            limit: 5,
            must: 'reliance',
            mlUrl: 'http://127.0.0.1:8000',
        });

        const invalid = await fetch(`${base}/sentiment?company=R&limit=30`);
        assert.equal(invalid.status, 400);
        assert.equal((await invalid.json()).code, 'INVALID_COMPANY');
    });
    console.log('PASS: Node sentiment route forwards validated queries and preserves genuine empty-feed responses');
}

async function testHealthAndFailureStates() {
    await withServer(createMlServiceRouter({
        getHealth: async () => ({ status: 'ok' }),
        getCompanySentiment: async () => sentimentResult,
    }), async (base) => {
        const response = await fetch(`${base}/health`);
        const result = await readJson(response);
        assert.equal(result.status, 200);
        assert.equal(result.body.state, 'connected');
        assert.equal(result.body.ml.status, 'ok');
    });

    const unavailable = new MlServiceError('ML_UNAVAILABLE', 'The ML service is unavailable.');
    await withServer(createMlServiceRouter({
        getHealth: async () => { throw unavailable; },
        getCompanySentiment: async () => { throw unavailable; },
    }), async (base) => {
        const health = await fetch(`${base}/health`);
        assert.equal(health.status, 503);
        assert.equal((await health.json()).state, 'unavailable');

        const sentiment = await fetch(`${base}/sentiment?company=Infosys`);
        assert.equal(sentiment.status, 503);
        assert.equal((await sentiment.json()).code, 'ML_UNAVAILABLE');
    });

    const timeout = new MlServiceError('ML_TIMEOUT', 'The ML service request timed out.');
    await withServer(createMlServiceRouter({
        getHealth: async () => { throw timeout; },
        getCompanySentiment: async () => { throw timeout; },
    }), async (base) => {
        const response = await fetch(`${base}/sentiment?company=Infosys`);
        assert.equal(response.status, 504);
        assert.equal((await response.json()).code, 'ML_TIMEOUT');
    });

    const internalError = new MlServiceError('ML_UPSTREAM_ERROR', 'The news feed returned an upstream error.');
    await withServer(createMlServiceRouter({
        getHealth: async () => { throw internalError; },
        getCompanySentiment: async () => { throw internalError; },
    }), async (base) => {
        const response = await fetch(`${base}/sentiment?company=Infosys`);
        assert.equal(response.status, 502);
        assert.equal((await response.json()).code, 'ML_UPSTREAM_ERROR');
    });
    console.log('PASS: health, unavailable, timeout, and upstream-error responses remain distinguishable');
}

await testSentimentProxyAndEmptyFeed();
await testHealthAndFailureStates();
console.log('All ML proxy route tests passed.');
