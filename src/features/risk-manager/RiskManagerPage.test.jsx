import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RiskManagerPage from './RiskManagerPage.jsx';

vi.mock('recharts', async () => {
    const actual = await vi.importActual('recharts');
    return {
        ...actual,
        ResponsiveContainer: ({ children }) => <div style={{ width: 640, height: 240 }}>{children}</div>,
    };
});

const holdings = [
    { id: 1, symbol: 'TCS', exchange: 'NSE', sector: 'IT', currentValue: 600, investedValue: 500 },
    { id: 2, symbol: 'INFY', exchange: 'NSE', sector: 'IT', currentValue: 400, investedValue: 350 },
];

function installApiResponses(analytics) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        const path = String(url);
        if (path.endsWith('/api/portfolio/holdings')) {
            return { ok: true, json: async () => ({ holdings }) };
        }
        if (path.endsWith('/api/data/portfolio-analytics')) {
            return { ok: true, json: async () => analytics };
        }
        return { ok: false, status: 404, json: async () => ({ error: 'Unexpected request' }) };
    });
}

describe('RiskManagerPage', () => {
    it('shows current exposure but keeps unavailable historical risk explicit', async () => {
        const fetchMock = installApiResponses({
            hasData: true,
            source: 'Upstox daily candles (end of day, not live)',
            series: { available: false, reason: 'One holding has no price history.' },
            lastSession: null,
            risk: { available: false, reason: 'One holding has no price history.' },
        });

        render(<RiskManagerPage />);

        expect(await screen.findByText('Portfolio exposure by holding')).toBeInTheDocument();
        expect(screen.getAllByText('TCS').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('INFY').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('60.00%').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('2 limits exceeded')).toBeInTheDocument();
        expect(screen.getByText('Stock-level risk contribution is unavailable')).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledTimes(2);

        fireEvent.click(screen.getByRole('tab', { name: 'Drawdown' }));
        expect(await screen.findByText('The drawdown chart is not available yet')).toBeInTheDocument();
        expect(screen.getAllByText('One holding has no price history.').length).toBeGreaterThanOrEqual(1);
    });

    it('shows API-provided risk contribution and historical drawdown when available', async () => {
        installApiResponses({
            hasData: true,
            source: 'Upstox daily candles (end of day, not live)',
            asOf: '2026-12-10',
            series: {
                available: true,
                points: [
                    { date: '2026-12-09', cumReturn: 0 },
                    { date: '2026-12-10', cumReturn: -0.02 },
                ],
            },
            lastSession: { date: '2026-12-10', pnl: -10, pnlPercent: -1 },
            risk: {
                available: true,
                volatility: { available: true, annualPercent: 21.4, observations: 30 },
                maxDrawdown: { available: true, percent: -12.5, peakDate: '2026-12-01', troughDate: '2026-12-10' },
                sharpe: { available: true, value: 0.9, assumedRiskFreePercent: 6 },
                beta: { available: true, value: 1.1, observations: 30 },
                contributions: {
                    available: true,
                    observations: 30,
                    items: [
                        { id: 1, symbol: 'TCS', percent: 72.4 },
                        { id: 2, symbol: 'INFY', percent: 27.6 },
                    ],
                },
            },
        });

        render(<RiskManagerPage />);

        expect(await screen.findByText('+72.40%')).toBeInTheDocument();
        expect(screen.getByText('+27.60%')).toBeInTheDocument();
        expect(screen.getAllByText('21.4%').length).toBeGreaterThanOrEqual(1);

        fireEvent.click(screen.getByRole('tab', { name: 'Drawdown' }));
        expect(await screen.findByText("Drawdown: fall from your portfolio's previous peak")).toBeInTheDocument();
    });
});
