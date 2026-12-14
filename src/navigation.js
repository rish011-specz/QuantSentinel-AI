export const APP_ROUTE_KEYS = Object.freeze([
    'dashboard',
    'stock-terminal',
    'assistant',
    'markets',
    'portfolio',
    'paper',
    'real-broker',
    'execution',
    'ai-signals',
    'consensus',
    'review',
    'news-sentiment',
    'analytics',
    'backtest',
    'backtest-v2',
    'prediction',
    'risk',
    'screener',
    'global',
    'watchlist',
    'alerts',
    'guide',
    'trading-academy',
    'caution',
    'profile',
    'progress',
    'settings',
]);

export const NAVIGATION_ACTION_KEYS = Object.freeze([]);

const routeKeys = new Set(APP_ROUTE_KEYS);
const focusKeys = new Set(['watchlist']);
const symbolRouteKeys = new Set(['stock-terminal', 'consensus', 'news-sentiment']);
const lessonRouteKeys = new Set(['trading-academy']);
const lessonKeys = new Set([
    'market-basics',
    'company-basics',
    'price-movement',
    'candlesticks',
    'patterns',
    'charts',
    'indicators',
    'fundamental-analysis',
    'orders',
    'risk',
    'indian-market',
    'paper-trading',
]);

export function readNavigationHash(hash, fallback = 'dashboard') {
    const [route, focus] = String(hash || '').replace(/^#/, '').split('/');
    if (route === 'dashboard' && focus === 'news-sentiment') {
        return { routeKey: 'news-sentiment', focusKey: null, symbol: null, lesson: null };
    }
    const routeKey = routeKeys.has(route) ? route : routeKeys.has(fallback) ? fallback : 'dashboard';
    const focusKey = routeKey === 'dashboard' && focusKeys.has(focus) ? focus : null;
    const symbol = symbolRouteKeys.has(routeKey) && /^[A-Z0-9&-]{1,20}$/i.test(focus || '')
        ? focus.toUpperCase()
        : null;
    const lesson = lessonRouteKeys.has(routeKey) && lessonKeys.has(focus || '')
        ? focus
        : null;
    return { routeKey, focusKey, symbol, lesson };
}

export function createNavigationHash(routeKey, focusKey = null, symbol = null, lesson = null) {
    const route = routeKeys.has(routeKey) ? routeKey : 'dashboard';
    const focus = route === 'dashboard' && focusKeys.has(focusKey)
        ? `/${focusKey}`
        : symbolRouteKeys.has(route) && /^[A-Z0-9&-]{1,20}$/i.test(String(symbol || ''))
            ? `/${String(symbol).toUpperCase()}`
            : lessonRouteKeys.has(route) && lessonKeys.has(String(lesson || ''))
                ? `/${lesson}`
            : '';
    return `#${route}${focus}`;
}
