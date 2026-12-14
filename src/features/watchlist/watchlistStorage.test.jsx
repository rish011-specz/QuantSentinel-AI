import { beforeEach, describe, expect, it } from 'vitest';
import {
    normalizeWatchlistSymbol,
    readWatchlist,
    readWatchlists,
    WATCHLIST_STORAGE_KEY,
    WATCHLISTS_STORAGE_KEY,
    writeWatchlist,
    writeWatchlists,
} from './watchlistStorage';

describe('browser-local watchlist storage', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('normalizes and deduplicates symbols when saving', () => {
        writeWatchlist([' tcs ', 'INFY', 'TCS']);

        expect(readWatchlist()).toEqual(['TCS', 'INFY']);
    });

    it('rejects invalid symbols and malformed saved data', () => {
        expect(() => normalizeWatchlistSymbol('NSE:TCS')).toThrow('valid NSE symbol');
        localStorage.setItem(WATCHLIST_STORAGE_KEY, '{bad json');

        expect(() => readWatchlist()).toThrow('Saved watchlist data is invalid');
    });

    it('migrates the existing single list into a browser-local list without losing symbols', () => {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(['TCS', 'INFY']));

        expect(readWatchlists()).toEqual({
            lists: [{ id: 'main', name: 'Main', symbols: ['TCS', 'INFY'] }],
            activeId: 'main',
        });
    });

    it('stores multiple lists and reads the active list through the legacy helper', () => {
        writeWatchlists({
            lists: [
                { id: 'main', name: 'Main', symbols: ['TCS'] },
                { id: 'long-term', name: 'Long Term', symbols: ['INFY', 'INFY'] },
            ],
            activeId: 'long-term',
        });

        expect(readWatchlists()).toEqual({
            lists: [
                { id: 'main', name: 'Main', symbols: ['TCS'] },
                { id: 'long-term', name: 'Long Term', symbols: ['INFY'] },
            ],
            activeId: 'long-term',
        });
        expect(readWatchlist()).toEqual(['INFY']);
        expect(localStorage.getItem(WATCHLISTS_STORAGE_KEY)).not.toBeNull();
    });

    it('rejects malformed or empty named-list data', () => {
        expect(() => writeWatchlists({ lists: [], activeId: null })).toThrow('At least one watchlist');
        localStorage.setItem(WATCHLISTS_STORAGE_KEY, JSON.stringify({ lists: [], activeId: null }));

        expect(() => readWatchlists()).toThrow('At least one list is required');
    });
});
