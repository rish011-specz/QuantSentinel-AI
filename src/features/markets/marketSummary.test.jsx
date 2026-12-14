import { describe, expect, it } from 'vitest';
import { summarizeBreadth } from './marketSummary.js';

describe('market breadth summary', () => {
    it('counts advancing, declining, unchanged, and unavailable screener rows', () => {
        expect(summarizeBreadth([
            { metrics: { changePercent: 1.25 } },
            { metrics: { changePercent: -0.5 } },
            { metrics: { changePercent: 0 } },
            { metrics: { changePercent: null } },
        ])).toEqual({ advancing: 1, declining: 1, unchanged: 1, unavailable: 1 });
    });

    it('returns zero counts when no scan results are available', () => {
        expect(summarizeBreadth()).toEqual({ advancing: 0, declining: 0, unchanged: 0, unavailable: 0 });
    });
});
