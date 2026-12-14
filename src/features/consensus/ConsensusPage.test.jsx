import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConsensusPage from './ConsensusPage.jsx';

function consensusPayload(symbol = 'TCS') {
    return {
        symbol,
        asOf: '2026-12-10',
        rule: { bias: 'bullish', reasons: ['Rule signal available.'] },
        activeWeights: { version: 1, rules: 0.4, lstm: 0.3, sentiment: 0.3 },
        consensus: {
            verdict: 'Aligned bullish',
            weightedScore: 0.7,
            weights: { version: 1, rules: 0.4, lstm: 0.3, sentiment: 0.3 },
            summary: ['Rules and sentiment agree.'],
            votes: {
                rules: { vote: 1, counted: true },
                lstm: { vote: 1, counted: false },
                sentiment: { vote: 1, counted: true },
                risk: { status: 'approved', approved: true },
            },
            lstm: { ok: true, probUp: 0.62, edge: 0.03, asOf: '2026-12-10' },
            sentiment: { ok: true, pos: 2, neg: 0, neu: 1, n: 3, net: 0.67, fetchedAt: '2026-12-11T12:00:00Z' },
            risk: { ok: true, status: 'approved', metrics: { atr_pct: 2.9, volatility_pct: 31.5, max_drawdown_pct: -9.7 }, reasons: [] },
            notes: [{ source: 'limits.md', text: 'EOD candles only.' }],
        },
    };
}

function responseFor(symbol) {
    return {
        ok: true,
        json: async () => consensusPayload(symbol),
    };
}

describe('ConsensusPage', () => {
    it('shows all five nodes and expands real agent output without labeling score as confidence', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(responseFor('TCS'));

        render(<ConsensusPage />);
        expect(await screen.findByText('Five-node pipeline')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /LSTM/i })).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByRole('button', { name: /Sentiment analysis/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Risk assessment/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /RAG retrieval/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Decision/i })).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getAllByText(/Weighted directional score/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Not a confidence percentage/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /LSTM/i }));
        expect(await screen.findByText(/Model probability of an up day/i)).toBeInTheDocument();
        expect(screen.getByText('62.0%')).toBeInTheDocument();
    });

    it('requests a fresh snapshot after stock selection and refresh', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(responseFor('TCS'))
            .mockResolvedValueOnce(responseFor('INFY'))
            .mockResolvedValueOnce(responseFor('INFY'));

        render(<ConsensusPage />);
        await screen.findByRole('button', { name: /Refresh consensus/i });

        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Select consensus stock' }));
        fireEvent.click(await screen.findByText('INFY · Infosys'));

        await waitFor(() => {
            expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('/api/consensus/INFY'));
        });

        fireEvent.click(screen.getByRole('button', { name: /Refresh consensus/i }));
        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(3);
            expect(fetchMock).toHaveBeenLastCalledWith(expect.stringContaining('/api/consensus/INFY'));
        });
    });
});
