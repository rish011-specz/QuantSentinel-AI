import express from 'express';
import mlServiceConfig from '../../config/mlService.cjs';
import sentimentClient from './sentimentClient.cjs';

const { getMlServiceUrl } = mlServiceConfig;
const { getMlServiceHealth, getSentiment, MlServiceError } = sentimentClient;

function errorStatus(error) {
    if (error?.code === 'ML_TIMEOUT') return 504;
    if (error?.code === 'ML_UNAVAILABLE') return 503;
    return 502;
}

export function createMlServiceRouter({
    mlUrl = getMlServiceUrl(),
    getHealth = getMlServiceHealth,
    getCompanySentiment = getSentiment,
    sentimentTimeoutMs = 180000,
} = {}) {
    const router = express.Router();

    router.get('/health', async (req, res) => {
        try {
            const health = await getHealth({ mlUrl });
            res.json({ status: 'ok', state: 'connected', service: 'ml', ml: health });
        } catch (error) {
            if (res.destroyed) return;
            const status = errorStatus(error);
            res.status(status).json({
                status: 'error',
                state: error?.code === 'ML_TIMEOUT' ? 'timeout' : error?.code === 'ML_UNAVAILABLE' ? 'unavailable' : 'error',
                service: 'ml',
                code: error?.code || 'ML_INTERNAL_ERROR',
                error: error?.message || 'The ML service returned an unexpected error.',
            });
        }
    });

    router.get('/sentiment', async (req, res) => {
        const company = typeof req.query.company === 'string' ? req.query.company.trim() : '';
        const must = typeof req.query.must === 'string' ? req.query.must.trim() : '';
        const rawLimit = req.query.limit === undefined ? '10' : req.query.limit;
        const limit = typeof rawLimit === 'string' && /^\d+$/.test(rawLimit) ? Number(rawLimit) : NaN;

        if (company.length < 2 || company.length > 120) {
            return res.status(400).json({ code: 'INVALID_COMPANY', error: 'company must contain between 2 and 120 characters.' });
        }
        if (must.length > 200) {
            return res.status(400).json({ code: 'INVALID_KEYWORDS', error: 'must cannot exceed 200 characters.' });
        }
        if (!Number.isInteger(limit) || limit < 1 || limit > 25) {
            return res.status(400).json({ code: 'INVALID_LIMIT', error: 'limit must be an integer between 1 and 25.' });
        }

        const controller = new AbortController();
        const abortRequest = () => controller.abort();
        req.once('aborted', abortRequest);
        res.once('close', () => {
            if (!res.writableEnded) controller.abort();
        });

        try {
            const result = await getCompanySentiment(company, limit, {
                mlUrl,
                must,
                timeoutMs: sentimentTimeoutMs,
                signal: controller.signal,
            });
            if (!res.destroyed) res.json(result);
        } catch (error) {
            if (res.destroyed || error?.code === 'ML_CLIENT_ABORTED') return;
            const status = errorStatus(error);
            res.status(status).json({
                code: error?.code || 'ML_INTERNAL_ERROR',
                error: error?.message || 'The ML service returned an unexpected error.',
            });
        } finally {
            req.off('aborted', abortRequest);
        }
    });

    return router;
}

export { MlServiceError };
