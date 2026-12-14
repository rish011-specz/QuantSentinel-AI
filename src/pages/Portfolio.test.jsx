import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Portfolio from './Portfolio.jsx';
import { fetchHoldings } from '../services/portfolioApi';

vi.mock('../services/portfolioApi', () => ({ fetchHoldings: vi.fn() }));
vi.mock('../features/marketdata/useAnalytics', () => ({
    default: () => ({ loading: false, error: null, data: null }),
}));
vi.mock('../components/portfolio/AllocationPanel', () => ({ default: () => <div /> }));
vi.mock('../components/portfolio/PerformancePanel', () => ({ default: () => <div /> }));
vi.mock('../components/portfolio/RiskPanel', () => ({ default: () => <div /> }));
vi.mock('../components/portfolio/GoalsPanel', () => ({ default: () => <div /> }));
vi.mock('../components/portfolio/AlertsPanel', () => ({ default: () => <div /> }));
vi.mock('../components/portfolio/TransactionHistory', () => ({ default: () => <div /> }));
vi.mock('../features/marketdata/PortfolioValuePanel', () => ({ default: () => <div /> }));

const holdingsResponse = {
    summary: { holdingsCount: 2, totalRealizedPnl: 0 },
    holdings: [
        {
            stockId: 1,
            symbol: 'TCS',
            exchange: 'NSE',
            companyName: 'Tata Consultancy Services',
            sector: 'IT',
            quantity: 2,
            avgPrice: 100,
            investedValue: 200,
            realizedPnl: 0,
            currentPrice: 110,
            priceSource: 'EOD',
            priceUpdatedAt: '2026-03-10T10:00:00Z',
            currentValue: 220,
            unrealizedPnl: 20,
            returnPercent: 10,
        },
        {
            stockId: 2,
            symbol: 'HDFCBANK',
            exchange: 'NSE',
            companyName: 'HDFC Bank',
            sector: 'Banking',
            quantity: 1,
            avgPrice: 50,
            investedValue: 50,
            realizedPnl: 0,
            currentPrice: null,
            priceSource: null,
            priceUpdatedAt: null,
            currentValue: null,
            unrealizedPnl: null,
            returnPercent: null,
        },
    ],
};

describe('Portfolio overview', () => {
    beforeEach(() => {
        fetchHoldings.mockResolvedValue(holdingsResponse);
    });

    it('filters holdings by company search without changing source data', async () => {
        render(<Portfolio />);
        expect(await screen.findByText('Tata Consultancy Services')).toBeInTheDocument();
        expect(screen.getByText('HDFC Bank')).toBeInTheDocument();

        fireEvent.change(screen.getByRole('textbox', { name: 'Search holdings' }), {
            target: { value: 'TCS' },
        });
        expect(screen.getByText('Tata Consultancy Services')).toBeInTheDocument();
        expect(screen.queryByText('HDFC Bank')).not.toBeInTheDocument();

        fireEvent.change(screen.getByRole('textbox', { name: 'Search holdings' }), {
            target: { value: '' },
        });
        expect(screen.getByText('HDFC Bank')).toBeInTheDocument();
        expect(screen.getByText('Tata Consultancy Services')).toBeInTheDocument();
    });

    it('sorts holdings and opens API-backed holding details', async () => {
        render(<Portfolio />);
        await screen.findByText('Tata Consultancy Services');

        fireEvent.click(screen.getAllByText('Quantity')[0]);
        await waitFor(() => {
            const table = screen.getByRole('table');
            const rows = within(table).getAllByRole('row');
            expect(rows[1]).toHaveTextContent('HDFCBANK');
        });

        fireEvent.click(screen.getByRole('button', { name: 'View details for TCS' }));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('Tata Consultancy Services (TCS)')).toBeInTheDocument();
        expect(screen.getByText('EOD')).toBeInTheDocument();
    });

    it('labels current value as a priced-holdings subtotal when prices are incomplete', async () => {
        render(<Portfolio />);
        expect(await screen.findByText('Priced Holdings Value')).toBeInTheDocument();
        expect(screen.getByText('Excludes 1 unpriced holding')).toBeInTheDocument();
    });
});
