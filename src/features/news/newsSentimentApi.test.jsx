import { describe, expect, it } from 'vitest';
import { normalizeSentimentResponse } from './newsSentimentApi.js';

describe('news sentiment API normalization', () => {
    it('preserves actual FinBERT outputs without calling the net score confidence or inventing a summary', () => {
        const analysis = normalizeSentimentResponse({
            company: 'Tata Consultancy Services',
            available: true,
            headlines: 1,
            model: 'ProsusAI/finbert',
            news_source: 'Google News RSS',
            fetched_at: '2026-12-12T19:57:35.923633+00:00',
            score: 0.08,
            label: 'Neutral',
            counts: { positive: 0, negative: 0, neutral: 1 },
            items: [{
                headline: 'TCS company headline',
                label: 'neutral',
                score: 0.08,
                positive: 0.3,
                negative: 0.22,
                neutral: 0.48,
                source: 'News source',
                published: '2026-12-12T18:00:00Z',
                link: 'https://example.test/news',
            }],
        });

        expect(analysis.headlineCount).toBe(1);
        expect(analysis.overallScore).toBe(0.08);
        expect(analysis.items[0]).toMatchObject({
            title: 'TCS company headline',
            label: 'neutral',
            score: 0.08,
            confidence: null,
            summary: null,
            probabilities: { positive: 0.3, negative: 0.22, neutral: 0.48 },
        });
    });

    it('keeps unavailable results and their zero counts distinct from missing data', () => {
        const analysis = normalizeSentimentResponse({
            company: 'Infosys',
            available: false,
            headlines: 0,
            label: 'Unavailable',
            score: null,
            counts: { positive: 0, negative: 0, neutral: 0 },
            items: [],
        });

        expect(analysis.available).toBe(false);
        expect(analysis.headlineCount).toBe(0);
        expect(analysis.overallScore).toBeNull();
        expect(analysis.counts).toEqual({ positive: 0, negative: 0, neutral: 0 });
    });
});
