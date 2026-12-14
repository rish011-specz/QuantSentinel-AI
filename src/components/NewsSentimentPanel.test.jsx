import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NewsSentimentPanel from './NewsSentimentPanel.jsx';

describe('NewsSentimentPanel', () => {
    it('renders the dashboard summary and article using shared sentiment labels', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue({
            ok: true,
            json: async () => ({
                company: 'Tata Consultancy Services',
                available: true,
                headlines: 1,
                model: 'ProsusAI/finbert',
                news_source: 'Google News RSS',
                fetched_at: '2026-12-12T19:57:35.923633+00:00',
                score: 0.62,
                label: 'Positive',
                counts: { positive: 1, negative: 0, neutral: 0 },
                items: [{
                    headline: 'TCS reports quarterly results',
                    label: 'positive',
                    score: 0.62,
                    positive: 0.82,
                    negative: 0.11,
                    neutral: 0.07,
                    source: 'Business Desk',
                    published: '2026-12-12T17:00:00Z',
                    link: 'https://example.test/tcs-results',
                }],
            }),
        });

        render(<NewsSentimentPanel />);

        expect(await screen.findByRole('link', { name: 'TCS reports quarterly results' })).toBeInTheDocument();
        expect(screen.getByText(/1 positive.*0 negative.*0 neutral of 1 headlines/)).toBeInTheDocument();
    });
});
