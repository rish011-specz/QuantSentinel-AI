import { Router } from 'express';
import * as upstox from '../providers/upstox.js';
import { getOverview } from '../services/marketOverview.js';
import { UNIVERSE_SYMBOLS } from '../config/market.js';

const router = Router();

function publicMessage(err) {
    switch (err.code) {
        case 'NOT_CONFIGURED':
            return 'Market data is not configured. Add UPSTOX_ANALYTICS_TOKEN to server/.env and restart the server.';
        case 'AUTH':
            return 'Upstox rejected the token. It may be wrong, revoked or expired. Generate a new Analytics Token.';
        case 'RATE_LIMIT':
            return 'Upstox rate limit reached. Please try again in a minute.';
        case 'NETWORK':
            return 'The server could not reach Upstox. Check the internet connection.';
        default:
            return 'Could not load market data from Upstox.';
    }
}

function sendError(res, err) {
    res.status(err.httpStatus || 500).json({
        error: publicMessage(err),
        code: err.code || 'INTERNAL',
        detail: err.message,
    });
}

router.get('/overview', async (req, res) => {
    try {
        res.json(await getOverview(upstox));
    } catch (err) {
        console.error('Market overview error:', err.message);
        sendError(res, err);
    }
});

router.get('/status', async (req, res) => {
    try {
        res.json(await upstox.getMarketStatus('NSE'));
    } catch (err) {
        console.error('Market status error:', err.message);
        sendError(res, err);
    }
});

// Shows which tracked symbols Upstox could and could not find.
router.get('/universe', async (req, res) => {
    try {
        const found = await upstox.resolveEquityKeys(UNIVERSE_SYMBOLS);
        res.json({
            requested: UNIVERSE_SYMBOLS.length,
            resolved: Object.keys(found).length,
            unresolved: UNIVERSE_SYMBOLS.filter((s) => !found[s]),
        });
    } catch (err) {
        console.error('Market universe error:', err.message);
        sendError(res, err);
    }
});

export default router;