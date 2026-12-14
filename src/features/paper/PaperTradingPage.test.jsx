import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PaperTradingPage from './PaperTradingPage.jsx';
import { getAccount, getOrders, placeOrder, previewOrder } from './paperApi';

vi.mock('./paperApi', () => ({
    getAccount: vi.fn(),
    getOrders: vi.fn(),
    placeOrder: vi.fn(),
    previewOrder: vi.fn(),
    reviewOrder: vi.fn(),
    setupAccount: vi.fn(),
    transferMoney: vi.fn(),
}));

const accountResponse = {
    setup: true,
    account: { bankBalance: 1000, brokerCash: 500, startingTotal: 1500 },
    holdings: [
        {
            symbol: 'TCS',
            exchange: 'NSE',
            quantity: 2,
            avgPrice: 100,
            close: 110,
            priceDate: '2026-03-10',
            value: 220,
            pnl: 20,
            returnPercent: 10,
        },
    ],
    totals: {
        holdingsValue: 220,
        unpricedCount: 0,
        totalValue: 1720,
        pnl: 20,
        pnlPercent: 1.18,
        realizedPnl: 0,
    },
};

const orderResponse = {
    orders: [
        {
            id: 1,
            symbol: 'TCS',
            exchange: 'NSE',
            side: 'BUY',
            quantity: 2,
            price: 100,
            charges: 0.2,
            priceDate: '2026-03-10',
            createdAt: '2026-03-11T10:00:00Z',
        },
        {
            id: 2,
            symbol: 'INFY',
            exchange: 'NSE',
            side: 'SELL',
            quantity: 1,
            price: 90,
            charges: 0.09,
            priceDate: '2026-03-09',
            createdAt: '2026-03-10T10:00:00Z',
        },
    ],
};

describe('PaperTradingPage', () => {
    beforeEach(() => {
        getAccount.mockResolvedValue(accountResponse);
        getOrders.mockResolvedValue(orderResponse);
        previewOrder.mockReset();
        placeOrder.mockReset();
    });

    it('shows API-backed account, position and execution summaries plus unsupported pending state', async () => {
        render(<PaperTradingPage />);
        expect(await screen.findByRole('heading', { name: 'Paper Trading' })).toBeInTheDocument();
        expect(screen.getByText('Available funds')).toBeInTheDocument();
        expect(screen.getByText('Position cost basis')).toBeInTheDocument();
        expect(screen.getAllByText('Open positions')).toHaveLength(2);
        expect(screen.getByText('Pending orders are not supported')).toBeInTheDocument();
        expect(screen.getByText(/API returns at most the latest 100 orders/)).toBeInTheDocument();
    });

    it('filters transaction history by symbol', async () => {
        render(<PaperTradingPage />);
        await screen.findByText('Transaction history');

        fireEvent.change(screen.getByRole('textbox', { name: 'Search transaction history' }), {
            target: { value: 'INFY' },
        });

        const tables = screen.getAllByRole('table');
        const historyRows = within(tables[tables.length - 1]).getAllByRole('row');
        expect(historyRows.some((row) => row.textContent.includes('INFY'))).toBe(true);
        expect(historyRows.some((row) => row.textContent.includes('TCS'))).toBe(false);
    });

    it('previews a typed NSE symbol without placing or persisting an order', async () => {
        previewOrder.mockResolvedValue({
            preview: {
                symbol: 'INFY',
                name: 'Infosys',
                price: 100,
                priceDate: '2026-03-10',
                side: 'BUY',
                value: 100,
                charges: 0.1,
                total: 100.1,
                canPlace: true,
                after: { cash: 399.9, positionPercent: 20 },
                blocked: [],
                warnings: [],
                info: [],
            },
        });
        render(<PaperTradingPage />);

        const symbolInput = await screen.findByPlaceholderText('Search saved symbols or enter an NSE symbol');
        fireEvent.change(symbolInput, {
            target: { value: 'INFY' },
        });
        fireEvent.change(screen.getByPlaceholderText('Quantity (whole shares)'), {
            target: { value: '1' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Check order' }));

        await waitFor(() => {
            expect(previewOrder).toHaveBeenCalledWith(
                expect.objectContaining({ symbol: 'INFY', side: 'BUY', quantity: 1 }),
            );
        });
        expect(await screen.findByText(/EOD 10 Mar 2026/)).toBeInTheDocument();
        expect(placeOrder).not.toHaveBeenCalled();
    });

    it('sends a confirmed practice order through the existing API flow', async () => {
        previewOrder.mockResolvedValue({
            preview: {
                symbol: 'TCS',
                name: 'Tata Consultancy Services',
                price: 100,
                priceDate: '2026-03-10',
                side: 'BUY',
                value: 100,
                charges: 0.1,
                total: 100.1,
                canPlace: true,
                after: { cash: 399.9, positionPercent: 20 },
                blocked: [],
                warnings: [],
                info: [],
            },
        });
        placeOrder.mockResolvedValue({ message: 'Practice order placed.' });
        render(<PaperTradingPage />);

        fireEvent.change(await screen.findByPlaceholderText('Search saved symbols or enter an NSE symbol'), {
            target: { value: 'TCS' },
        });
        fireEvent.change(screen.getByPlaceholderText('Quantity (whole shares)'), {
            target: { value: '1' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Check order' }));
        await screen.findByText(/EOD 10 Mar 2026/);

        fireEvent.click(screen.getByRole('button', { name: 'Place practice order' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Place order' }));
        await waitFor(() => {
            expect(placeOrder).toHaveBeenCalledWith(
                expect.objectContaining({ symbol: 'TCS', side: 'BUY', quantity: 1 }),
            );
        });
    });
});
