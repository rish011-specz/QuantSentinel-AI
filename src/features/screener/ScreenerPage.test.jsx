import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ScreenerPage from './ScreenerPage.jsx';
import { fetchScreener, startScreener } from './screenerApi.js';

vi.mock('./screenerApi.js', () => ({
    fetchScreener: vi.fn(),
    startScreener: vi.fn(),
}));

const scanPayload = {
    status: 'done',
    total: 2,
    done: 2,
    failed: [],
    startedAt: '2026-12-11T09:00:00.000Z',
    finishedAt: '2026-12-11T09:01:00.000Z',
    results: [
        {
            symbol: 'TCS',
            name: 'Tata Consultancy Services',
            metrics: {
                asOf: '2026-12-10',
                lastClose: 3900,
                changePercent: 1.5,
                ret1M: 4,
                ret3M: 8,
                ret6M: 12,
                ret1Y: 20,
                high52: 4000,
                low52: 3000,
                fromHighPercent: -2.5,
                aboveSma50: true,
                aboveSma200: true,
                rsi14: 60,
                avgVolume20: 1000,
                volumeRatio: 1.2,
                candles: 260,
                fullYear: true,
            },
        },
        {
            symbol: 'INFY',
            name: 'Infosys Limited',
            metrics: {
                asOf: '2026-12-11',
                lastClose: 1800,
                changePercent: -0.5,
                ret1M: -2,
                ret3M: -4,
                ret6M: 3,
                ret1Y: 5,
                high52: 2100,
                low52: 1500,
                fromHighPercent: -14.3,
                aboveSma50: false,
                aboveSma200: true,
                rsi14: 42,
                avgVolume20: 2500,
                volumeRatio: 0.8,
                candles: 260,
                fullYear: true,
            },
        },
    ],
    source: 'Upstox daily candles (end of day, not live)',
};

describe('ScreenerPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        fetchScreener.mockResolvedValue(scanPayload);
        startScreener.mockResolvedValue({ started: true, total: 2 });
    });

    it('shows latest scan data, filters by company and price, and opens actual scan details', async () => {
        render(<ScreenerPage />);

        expect((await screen.findAllByText('Tata Consultancy Services')).length).toBeGreaterThan(0);
        expect(screen.getByText('Upstox daily candles (end of day, not live)')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Symbol or company'), { target: { value: 'infosys' } });
        await waitFor(() => {
            expect(screen.getByRole('row', { name: /INFY/ })).toBeInTheDocument();
            expect(screen.queryByRole('row', { name: /TCS/ })).not.toBeInTheDocument();
        });

        fireEvent.change(screen.getByRole('spinbutton', { name: 'Minimum close price' }), { target: { value: '2000' } });
        await waitFor(() => expect(screen.getByText('No stocks match the current filters. Adjust or reset filters.')).toBeInTheDocument());

        fireEvent.click(screen.getByRole('button', { name: 'Reset screener filters' }));
        const row = await screen.findByRole('row', { name: /TCS/ });
        fireEvent.click(within(row).getByRole('button', { name: 'View details for TCS' }));

        expect(await screen.findByRole('dialog')).toHaveTextContent('Tata Consultancy Services');
        expect(screen.getByText('Available period high')).toBeInTheDocument();
    });

    it('sorts result columns and refreshes or starts the existing scan', async () => {
        render(<ScreenerPage />);

        await screen.findByRole('row', { name: /TCS/ });
        fireEvent.click(screen.getByRole('columnheader', { name: 'Close' }));
        await waitFor(() => {
            const rows = screen.getAllByRole('row').filter((row) => row.querySelector('td'));
            expect(rows[0]).toHaveTextContent('INFY');
        });

        fireEvent.click(screen.getByRole('button', { name: 'Refresh screener results' }));
        await waitFor(() => expect(fetchScreener).toHaveBeenCalledTimes(2));

        fireEvent.click(screen.getByRole('button', { name: 'Rescan market' }));
        await waitFor(() => expect(startScreener).toHaveBeenCalledWith(true));
        expect(fetchScreener).toHaveBeenCalledTimes(3);
    });
});
