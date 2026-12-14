import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NewsSentimentPage from './NewsSentimentPage.jsx';

function sentimentPayload(company, headlines) {
    const counts = { positive: 0, negative: 0, neutral: 0 };
    headlines.forEach((item) => { counts[item.label] += 1; });
    return {
        company,
        available: headlines.length > 0,
        headlines: headlines.length,
        model: 'ProsusAI/finbert',
        news_source: 'Google News RSS',
        fetched_at: '2026-12-12T19:57:35.923633+00:00',
        score: headlines.length
            ? headlines.reduce((sum, item) => sum + item.score, 0) / headlines.length
            : null,
        label: 'Neutral',
        counts,
        items: headlines,
        disclaimer: 'For learning only. Not investment advice.',
    };
}

const tcsHeadlines = [
    {
        headline: 'TCS announces quarterly results',
        label: 'positive',
        score: 0.62,
        positive: 0.82,
        negative: 0.11,
        neutral: 0.07,
        source: 'Business Desk',
        published: '2026-12-12T17:00:00Z',
        link: 'https://example.test/tcs-results',
    },
    {
        headline: 'TCS faces a regulatory inquiry',
        label: 'negative',
        score: -0.51,
        positive: 0.12,
        negative: 0.7,
        neutral: 0.18,
        source: 'Market Wire',
        published: '2026-12-11T12:00:00Z',
        link: 'https://example.test/tcs-inquiry',
    },
    {
        headline: 'TCS schedules board meeting',
        label: 'neutral',
        score: 0.02,
        positive: 0.28,
        negative: 0.26,
        neutral: 0.46,
        source: 'Exchange Notice',
        published: '2026-12-10T09:00:00Z',
        link: null,
    },
];

function response(body, ok = true) {
    return { ok, json: async () => body };
}

function mockTcsFeed(headlines = tcsHeadlines) {
    return vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(response(sentimentPayload('Tata Consultancy Services', headlines)));
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('NewsSentimentPage', () => {
    it('renders actual article counts, FinBERT outputs and the service timestamp without fabricating confidence', async () => {
        mockTcsFeed();

        render(<NewsSentimentPage />);

        expect(await screen.findByRole('heading', { name: 'News & Sentiment Analysis' })).toBeInTheDocument();
        expect(within(screen.getByText('News articles').closest('.qs-news-metric')).getByText('3')).toBeInTheDocument();
        expect(within(screen.getByText('Positive sentiment').closest('.qs-news-metric')).getByText('1')).toBeInTheDocument();
        expect(within(screen.getByText('Negative sentiment').closest('.qs-news-metric')).getByText('1')).toBeInTheDocument();
        expect(screen.getByText('Market-wide sentiment')).toBeInTheDocument();
        expect(screen.getByText('Unavailable')).toBeInTheDocument();
        expect(screen.getAllByText('ProsusAI/finbert').length).toBeGreaterThan(0);
        expect(screen.getByText(/Analysis timestamp: 13 Dec 2026/)).toBeInTheDocument();
        expect(screen.getByText('FinBERT net score +0.6200')).toBeInTheDocument();
        expect(screen.queryByText('Confidence 62%')).not.toBeInTheDocument();
        expect(screen.getAllByText('Summary not provided by the news feed.').length).toBeGreaterThan(0);
    });

    it('filters the analyzed news feed by sentiment and headline search', async () => {
        mockTcsFeed();

        render(<NewsSentimentPage />);
        await screen.findByText('TCS announces quarterly results');

        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Filter sentiment' }));
        fireEvent.click(await screen.findByText('Negative', { selector: '.ant-select-item-option-content' }));
        expect(screen.getByText('TCS faces a regulatory inquiry')).toBeInTheDocument();
        expect(screen.queryByText('TCS announces quarterly results')).not.toBeInTheDocument();

        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Filter sentiment' }));
        fireEvent.click(await screen.findByText('All sentiment', { selector: '.ant-select-item-option-content' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Search news' }), { target: { value: 'board meeting' } });
        expect(screen.getByText('TCS schedules board meeting')).toBeInTheDocument();
        expect(screen.queryByText('TCS faces a regulatory inquiry')).not.toBeInTheDocument();
    });

    it('loads a selected company and includes its real result in company comparison', async () => {
        const fetchMock = mockTcsFeed()
            .mockResolvedValueOnce(response(sentimentPayload('Infosys', [{
                headline: 'Infosys reports quarterly earnings',
                label: 'positive',
                score: 0.4,
                positive: 0.6,
                negative: 0.2,
                neutral: 0.2,
                source: 'Business Desk',
                published: '2026-12-12T13:00:00Z',
                link: 'https://example.test/infy-results',
            }])));

        render(<NewsSentimentPage />);
        await screen.findByText('TCS announces quarterly results');
        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Analyze company' }));
        fireEvent.click(await screen.findByText('Infosys (INFY)', { selector: '.ant-select-item-option-content' }));

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledTimes(2);
            expect(fetchMock).toHaveBeenLastCalledWith(
                expect.stringContaining('/api/ml/sentiment?company=Infosys'),
                expect.objectContaining({ signal: expect.any(AbortSignal) }),
            );
        });
        expect(await screen.findByText('Infosys reports quarterly earnings')).toBeInTheDocument();
        expect(screen.getByText('2 company feeds loaded')).toBeInTheDocument();
        expect(screen.getByText('TCS', { selector: '.ant-table-row .ant-tag' })).toBeInTheDocument();
        expect(screen.getByText('INFY', { selector: '.ant-table-row .ant-tag' })).toBeInTheDocument();
    });

    it('shows API errors instead of treating absent news as zero-sentiment data', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(response({ detail: 'News feed unavailable.' }, false));

        render(<NewsSentimentPage />);

        expect(await screen.findByText('News sentiment could not be loaded')).toBeInTheDocument();
        expect(screen.getByText('News feed unavailable.')).toBeInTheDocument();
        expect(within(screen.getByText('News articles').closest('.qs-news-metric')).getByText('—')).toBeInTheDocument();
    });

    it('identifies an unreachable Node backend without mislabeling it as a FastAPI outage', async () => {
        vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

        render(<NewsSentimentPage />);

        expect(await screen.findByText('The Node backend is unreachable. Start the project development stack and retry.')).toBeInTheDocument();
        expect(screen.queryByText(/Start the existing ML service/)).not.toBeInTheDocument();
    });
});
