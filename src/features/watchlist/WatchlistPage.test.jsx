import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WatchlistPage from './WatchlistPage';
import { readWatchlists, WATCHLIST_STORAGE_KEY, WATCHLISTS_STORAGE_KEY } from './watchlistStorage';

vi.mock('../marketdata/dataApi', () => ({
    fetchStock: vi.fn(),
}));

vi.mock('recharts', () => ({
    Area: () => null,
    AreaChart: ({ children }) => <div>{children}</div>,
    ResponsiveContainer: ({ children }) => <div>{children}</div>,
}));

import { fetchStock } from '../marketdata/dataApi';

const stock = {
    symbol: 'TCS',
    name: 'Tata Consultancy Services',
    stats: {
        asOf: '2025-01-03',
        lastClose: 4100,
        change: 25,
        changePercent: 0.61,
        avgVolume20: 100000,
        high52: 4300,
        low52: 3500,
        returns: { '1M': 2.5, '3M': 4.1 },
    },
    candles: [
        { date: '2025-01-02', close: 4075 },
        { date: '2025-01-03', close: 4100 },
    ],
    source: 'Upstox daily candles (end of day, not live)',
};

describe('WatchlistPage', () => {
    beforeEach(() => {
        localStorage.clear();
        fetchStock.mockReset();
        fetchStock.mockResolvedValue(stock);
    });

    it('validates symbols through market data and persists membership locally', async () => {
        render(<WatchlistPage />);

        fireEvent.change(screen.getByRole('textbox', { name: 'NSE stock symbol' }), {
            target: { value: 'tcs' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Add to watchlist/ }));

        expect(await screen.findByRole('row', { name: /TCS · NSE/ })).toBeInTheDocument();
        expect(fetchStock).toHaveBeenCalledWith('TCS', '3M');
        expect(readWatchlists()).toEqual({
            lists: [{ id: 'main', name: 'Main', symbols: ['TCS'] }],
            activeId: 'main',
        });
        expect(localStorage.getItem(WATCHLISTS_STORAGE_KEY)).not.toBeNull();
    });

    it('removes membership without calling portfolio APIs', async () => {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(['TCS']));
        render(<WatchlistPage />);
        expect(await screen.findByRole('row', { name: /TCS · NSE/ })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Remove TCS' }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove', exact: true }));

        await waitFor(() => {
            expect(readWatchlists().lists[0].symbols).toEqual([]);
        });
    });

    it('creates a second named list and adds a symbol to that active list', async () => {
        render(<WatchlistPage />);

        fireEvent.change(screen.getByRole('textbox', { name: 'New watchlist name' }), {
            target: { value: 'Technology' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Create list' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'NSE stock symbol' }), {
            target: { value: 'INFY' },
        });
        fireEvent.click(screen.getByRole('button', { name: /Add to watchlist/ }));

        await waitFor(() => {
            const state = readWatchlists();
            expect(state.lists).toHaveLength(2);
            expect(state.lists.find((list) => list.name === 'Technology')?.symbols).toEqual(['INFY']);
            expect(state.activeId).toBe(state.lists.find((list) => list.name === 'Technology')?.id);
        });
    });
});
