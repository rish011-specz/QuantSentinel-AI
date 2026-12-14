import { Router } from 'express';
import { createUpstoxReadOnlyClient } from './upstoxReadOnly.js';

const DEFAULT_ORIGINS = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:5176',
    'http://127.0.0.1:5176',
];

const errorMessages = {
    DISCONNECTED: 'Read-only broker access is disabled or not configured on the server.',
    EXPIRED: 'The Upstox Analytics Token is expired or revoked. Generate a replacement token.',
    ACCESS_DENIED: 'Upstox denied this account-data request. Verify the app permissions and required static-IP allowlisting.',
    RATE_LIMIT: 'Upstox rate limit reached. Try again later.',
    NETWORK: 'Could not reach Upstox. Check the server connection and try again.',
    NOT_ALLOWED: 'This Upstox endpoint is not enabled for read-only access.',
    UPSTREAM: 'Upstox could not provide this data right now.',
};

function safeMessage(error) {
    return errorMessages[error?.code] || errorMessages.UPSTREAM;
}

function statusFromError(error) {
    if (error?.code === 'EXPIRED') return 'expired';
    if (error?.code === 'DISCONNECTED') return 'disconnected';
    return 'error';
}

function isLoopback(address) {
    return address === '127.0.0.1' ||
        address === '::1' ||
        address === '::ffff:127.0.0.1';
}

function allowedOrigins() {
    const configured = process.env.REAL_BROKER_ALLOWED_ORIGINS;
    return new Set(
        (configured ? configured.split(',') : DEFAULT_ORIGINS)
            .map((origin) => origin.trim())
            .filter(Boolean)
    );
}

function requireLocalUi(req, res, next) {
    const origin = req.get('origin');
    if (!isLoopback(req.socket?.remoteAddress) || !origin || !allowedOrigins().has(origin)) {
        return res.status(403).json({ error: 'Real broker data is available only to the configured local application.' });
    }
    res.set('Cache-Control', 'no-store');
    return next();
}

function numberOrNull(value) {
    if (value === null || value === undefined || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function textOrNull(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function maskAccountId(value) {
    const id = textOrNull(value);
    return id ? `${'*'.repeat(Math.max(0, id.length - 4))}${id.slice(-4)}` : null;
}

function arrayData(value) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    return [];
}

function normalizeProfile(profile) {
    return {
        broker: textOrNull(profile?.broker) || 'UPSTOX',
        userName: textOrNull(profile?.user_name),
        accountId: maskAccountId(profile?.user_id),
        userType: textOrNull(profile?.user_type),
        active: typeof profile?.is_active === 'boolean' ? profile.is_active : null,
        exchanges: Array.isArray(profile?.exchanges) ? profile.exchanges.filter((value) => typeof value === 'string') : [],
        products: Array.isArray(profile?.products) ? profile.products.filter((value) => typeof value === 'string') : [],
    };
}

function normalizeHolding(row) {
    return {
        symbol: textOrNull(row?.trading_symbol || row?.tradingsymbol),
        companyName: textOrNull(row?.company_name),
        exchange: textOrNull(row?.exchange),
        quantity: numberOrNull(row?.quantity),
        averagePrice: numberOrNull(row?.average_price),
        lastPrice: numberOrNull(row?.last_price),
        pnl: numberOrNull(row?.pnl),
        dayChangePct: numberOrNull(row?.day_change_percentage),
        instrumentKey: textOrNull(row?.instrument_token),
    };
}

function normalizePosition(row) {
    return {
        symbol: textOrNull(row?.trading_symbol || row?.tradingsymbol),
        exchange: textOrNull(row?.exchange),
        product: textOrNull(row?.product),
        quantity: numberOrNull(row?.quantity),
        averagePrice: numberOrNull(row?.average_price ?? row?.buy_price),
        lastPrice: numberOrNull(row?.last_price),
        unrealisedPnl: numberOrNull(row?.unrealised),
        realisedPnl: numberOrNull(row?.realised),
        instrumentKey: textOrNull(row?.instrument_token),
    };
}

function normalizeFunds(value) {
    const equity = value?.equity ?? value ?? {};
    const commodity = value?.commodity ?? {};
    return {
        availableMargin: numberOrNull(equity.available_margin),
        usedMargin: numberOrNull(equity.used_margin),
        payinAmount: numberOrNull(equity.payin_amount),
        notionalCash: numberOrNull(equity.notional_cash),
        spanMargin: numberOrNull(equity.span_margin),
        exposureMargin: numberOrNull(equity.exposure_margin),
        commodityAvailableMargin: numberOrNull(commodity.available_margin),
    };
}

function normalizeOrder(row) {
    return {
        orderId: textOrNull(row?.order_id),
        symbol: textOrNull(row?.trading_symbol || row?.tradingsymbol),
        exchange: textOrNull(row?.exchange),
        side: textOrNull(row?.transaction_type),
        quantity: numberOrNull(row?.quantity),
        filledQuantity: numberOrNull(row?.filled_quantity),
        averagePrice: numberOrNull(row?.average_price),
        status: textOrNull(row?.status),
        orderType: textOrNull(row?.order_type),
        placedAt: textOrNull(row?.order_timestamp),
    };
}

function normalizeQuoteRows(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    return Object.entries(value).map(([key, quote]) => ({
        symbol: textOrNull(quote?.symbol),
        instrumentKey: textOrNull(quote?.instrument_token),
        exchangeKey: key,
        lastPrice: numberOrNull(quote?.last_price),
        open: numberOrNull(quote?.ohlc?.open),
        high: numberOrNull(quote?.ohlc?.high),
        low: numberOrNull(quote?.ohlc?.low),
        previousClose: numberOrNull(quote?.ohlc?.close),
        change: numberOrNull(quote?.net_change),
        volume: numberOrNull(quote?.volume),
        asOf: textOrNull(quote?.timestamp || quote?.last_trade_time),
    }));
}

function dataset(data) {
    return { status: Array.isArray(data) && data.length === 0 ? 'empty' : 'available', data };
}

function failedDataset(error) {
    return {
        status: 'error',
        code: error?.code || 'UPSTREAM',
        message: safeMessage(error),
    };
}

export function createRealBrokerRouter({
    client = createUpstoxReadOnlyClient(),
    now = () => Date.now(),
} = {}) {
    const router = Router();
    let connection = null;
    let lastCheckedAt = null;
    let lastSyncedAt = null;

    router.use(requireLocalUi);

    router.get('/status', (req, res) => {
        if (!client.isConfigured()) {
            connection = { status: 'disconnected', code: 'DISCONNECTED', message: errorMessages.DISCONNECTED };
        } else if (!connection) {
            connection = { status: 'not_checked', code: null, message: 'Configured but not yet verified.' };
        }
        return res.json({ ...connection, lastCheckedAt, lastSyncedAt });
    });

    router.get('/check', async (req, res) => {
        if (!client.isConfigured()) {
            connection = { status: 'disconnected', code: 'DISCONNECTED', message: errorMessages.DISCONNECTED };
            return res.json({ ...connection, lastCheckedAt, lastSyncedAt });
        }

        try {
            const profile = await client.getProfile();
            lastCheckedAt = new Date(now()).toISOString();
            connection = { status: 'connected', code: null, message: null };
            return res.json({
                ...connection,
                profile: normalizeProfile(profile),
                lastCheckedAt,
                lastSyncedAt,
            });
        } catch (error) {
            lastCheckedAt = new Date(now()).toISOString();
            connection = {
                status: statusFromError(error),
                code: error?.code || 'UPSTREAM',
                message: safeMessage(error),
            };
            return res.json({ ...connection, lastCheckedAt, lastSyncedAt });
        }
    });

    router.get('/sync', async (req, res) => {
        if (!client.isConfigured()) {
            connection = { status: 'disconnected', code: 'DISCONNECTED', message: errorMessages.DISCONNECTED };
            return res.json({ ...connection, lastCheckedAt, lastSyncedAt, datasets: null });
        }

        let profile;
        try {
            profile = await client.getProfile();
        } catch (error) {
            lastCheckedAt = new Date(now()).toISOString();
            connection = {
                status: statusFromError(error),
                code: error?.code || 'UPSTREAM',
                message: safeMessage(error),
            };
            return res.json({ ...connection, lastCheckedAt, lastSyncedAt, datasets: null });
        }

        lastCheckedAt = new Date(now()).toISOString();
        const [holdingsResult, positionsResult, fundsResult, ordersResult] = await Promise.allSettled([
            client.getHoldings(),
            client.getPositions(),
            client.getFunds(),
            client.getOrders(),
        ]);

        const holdingsRaw = holdingsResult.status === 'fulfilled' ? arrayData(holdingsResult.value) : [];
        const positionsRaw = positionsResult.status === 'fulfilled' ? arrayData(positionsResult.value) : [];
        const instrumentKeys = [...new Set([
            ...holdingsRaw.map((row) => row?.instrument_token),
            ...positionsRaw.map((row) => row?.instrument_token),
        ].filter((key) => typeof key === 'string'))];

        let quotesResult;
        try {
            quotesResult = { status: 'fulfilled', value: await client.getQuotes(instrumentKeys) };
        } catch (error) {
            quotesResult = { status: 'rejected', reason: error };
        }

        const marketData = quotesResult.status === 'fulfilled'
            ? dataset(normalizeQuoteRows(quotesResult.value))
            : failedDataset(quotesResult.reason);
        marketData.omittedInstrumentCount = Math.max(0, instrumentKeys.length - 500);

        const results = [holdingsResult, positionsResult, fundsResult, ordersResult, quotesResult];
        const expired = results.some((result) =>
            result.status === 'rejected' && result.reason?.code === 'EXPIRED'
        );
        connection = expired
            ? { status: 'expired', code: 'EXPIRED', message: errorMessages.EXPIRED }
            : { status: 'connected', code: null, message: null };
        lastSyncedAt = new Date(now()).toISOString();

        return res.json({
            ...connection,
            profile: normalizeProfile(profile),
            lastCheckedAt,
            lastSyncedAt,
            datasets: {
                holdings: holdingsResult.status === 'fulfilled'
                    ? dataset(holdingsRaw.map(normalizeHolding))
                    : failedDataset(holdingsResult.reason),
                positions: positionsResult.status === 'fulfilled'
                    ? dataset(positionsRaw.map(normalizePosition))
                    : failedDataset(positionsResult.reason),
                funds: fundsResult.status === 'fulfilled'
                    ? dataset(normalizeFunds(fundsResult.value))
                    : failedDataset(fundsResult.reason),
                orders: ordersResult.status === 'fulfilled'
                    ? dataset(arrayData(ordersResult.value).map(normalizeOrder))
                    : failedDataset(ordersResult.reason),
                marketData,
            },
        });
    });

    return router;
}
