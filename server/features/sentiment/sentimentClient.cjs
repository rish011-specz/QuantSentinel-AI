'use strict';

const { getMlServiceUrl } = require('../../config/mlService.cjs');

class MlServiceError extends Error {
    constructor(code, message) {
        super(message);
        this.name = 'MlServiceError';
        this.code = code;
    }
}

async function requestJson(path, { mlUrl = getMlServiceUrl(), timeoutMs = 180000, signal } = {}) {
    if (signal?.aborted) throw new MlServiceError('ML_CLIENT_ABORTED', 'The request was cancelled.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abortFromCaller = () => controller.abort();
    signal?.addEventListener('abort', abortFromCaller, { once: true });

    try {
        const response = await fetch(`${mlUrl}${path}`, { signal: controller.signal });
        const text = await response.text();
        let body = null;
        if (text) {
            try {
                body = JSON.parse(text);
            } catch {
                throw new MlServiceError('ML_INVALID_RESPONSE', 'The ML service returned invalid JSON.');
            }
        }

        if (!response.ok) {
            const detail = body?.detail ?? body?.error;
            const message = typeof detail === 'string'
                ? detail.slice(0, 500)
                : `The ML service returned HTTP ${response.status}.`;
            throw new MlServiceError('ML_UPSTREAM_ERROR', message);
        }
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            throw new MlServiceError('ML_INVALID_RESPONSE', 'The ML service returned an empty or invalid response.');
        }
        return body;
    } catch (error) {
        if (error instanceof MlServiceError) throw error;
        if (signal?.aborted) throw new MlServiceError('ML_CLIENT_ABORTED', 'The request was cancelled.');
        if (controller.signal.aborted || error?.name === 'AbortError') {
            throw new MlServiceError('ML_TIMEOUT', 'The ML service request timed out.');
        }
        throw new MlServiceError('ML_UNAVAILABLE', 'The ML service is unavailable.');
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abortFromCaller);
    }
}

async function getSentiment(company, limit = 10, options = {}) {
    const params = new URLSearchParams({
        company,
        must: options.must || '',
        limit: String(limit),
    });
    return requestJson(`/sentiment?${params.toString()}`, options);
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getMlServiceHealth({ mlUrl = getMlServiceUrl(), timeoutMs = 1500 } = {}) {
    let lastError;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
            const health = await requestJson('/health', { mlUrl, timeoutMs });
            if (health.status !== 'ok') {
                throw new MlServiceError('ML_INTERNAL_ERROR', 'The ML service health check reported an unhealthy state.');
            }
            return health;
        } catch (error) {
            lastError = error;
            if (attempt === 0 && ['ML_TIMEOUT', 'ML_UNAVAILABLE'].includes(error?.code)) {
                await delay(200);
                continue;
            }
            throw error;
        }
    }
    throw lastError;
}

module.exports = { getMlServiceHealth, getSentiment, MlServiceError };
