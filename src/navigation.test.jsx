import { describe, expect, it } from 'vitest';
import { APP_ROUTE_KEYS, createNavigationHash, readNavigationHash } from './navigation';

describe('navigation hash routing', () => {
    it('round-trips every existing application route', () => {
        for (const routeKey of APP_ROUTE_KEYS) {
            expect(readNavigationHash(createNavigationHash(routeKey))).toEqual({
                routeKey,
                focusKey: null,
                symbol: null,
                lesson: null,
            });
        }
    });

    it('treats Watchlist as a dedicated route', () => {
        expect(readNavigationHash('#watchlist')).toEqual({
            routeKey: 'watchlist',
            focusKey: null,
            symbol: null,
            lesson: null,
        });
    });

    it('keeps News Sentiment dedicated and upgrades its legacy dashboard anchor', () => {
        expect(readNavigationHash('#news-sentiment')).toEqual({
            routeKey: 'news-sentiment',
            focusKey: null,
            symbol: null,
            lesson: null,
        });
        expect(readNavigationHash('#dashboard/news-sentiment')).toEqual({
            routeKey: 'news-sentiment',
            focusKey: null,
            symbol: null,
            lesson: null,
        });
    });

    it('supports direct hashes for Quanty and the Trading Academy', () => {
        for (const routeKey of ['assistant', 'trading-academy']) {
            expect(readNavigationHash(`#${routeKey}`).routeKey).toBe(routeKey);
        }
    });

    it('keeps the Watchlist shortcut on the existing dashboard route', () => {
        expect(readNavigationHash(createNavigationHash('dashboard', 'watchlist'))).toEqual({
            routeKey: 'dashboard',
            focusKey: 'watchlist',
            symbol: null,
            lesson: null,
        });
    });

    it('falls back safely for unknown routes and ignores non-dashboard anchors', () => {
        expect(readNavigationHash('#unknown')).toEqual({
            routeKey: 'dashboard',
            focusKey: null,
            symbol: null,
            lesson: null,
        });
        expect(readNavigationHash('#settings/watchlist')).toEqual({
            routeKey: 'settings',
            focusKey: null,
            symbol: null,
            lesson: null,
        });
    });

    it('supports direct stock terminal links and refresh parsing', () => {
        const hash = createNavigationHash('stock-terminal', null, 'tcs');

        expect(hash).toBe('#stock-terminal/TCS');
        expect(readNavigationHash(hash)).toEqual({
            routeKey: 'stock-terminal',
            focusKey: null,
            symbol: 'TCS',
            lesson: null,
        });
    });

    it('preserves the selected symbol when opening consensus', () => {
        expect(readNavigationHash(createNavigationHash('consensus', null, 'INFY'))).toEqual({
            routeKey: 'consensus',
            focusKey: null,
            symbol: 'INFY',
            lesson: null,
        });
    });

    it('opens the correct Trading Academy lesson', () => {
        const hash = createNavigationHash('trading-academy', null, null, 'candlesticks');
        expect(hash).toBe('#trading-academy/candlesticks');
        expect(readNavigationHash(hash)).toEqual({
            routeKey: 'trading-academy',
            focusKey: null,
            symbol: null,
            lesson: 'candlesticks',
        });
    });

    it('does not interpret the existing dashboard section link as a stock symbol', () => {
        expect(readNavigationHash('#dashboard/watchlist')).toEqual({
            routeKey: 'dashboard',
            focusKey: 'watchlist',
            symbol: null,
            lesson: null,
        });
    });
});
