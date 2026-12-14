import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FeedbackPage from './FeedbackPage.jsx';

const aggregateStats = {
    total: 20,
    validated: 18,
    pending: 0,
    rejected: 2,
    uncertain: 2,
    eligibleForLearning: 11,
    minRequiredForLearning: 10,
};

function feedbackPayload(records = sampleRecords) {
    return {
        feedback: records,
        summary: [
            { bias: 'bearish', verdict: 'agree', n: 1 },
            { bias: 'bearish', verdict: 'disagree', n: 1 },
            { bias: 'bullish', verdict: 'agree', n: 8 },
            { bias: 'bullish', verdict: 'disagree', n: 7 },
            { bias: 'bullish', verdict: 'uncertain', n: 1 },
            { bias: 'neutral', verdict: 'disagree', n: 1 },
            { bias: 'neutral', verdict: 'uncertain', n: 1 },
        ],
        stats: aggregateStats,
    };
}

const sampleRecords = [
    {
        id: 1,
        symbol: 'TCS',
        bias: 'bullish',
        verdict: 'agree',
        note: 'Signal aligned with the reviewed evidence.',
        signalId: 'signal-1',
        signalAsOf: '2026-12-10',
        source: 'consensus',
        agentVotes: { rules: 1, lstm: 1, sentiment: 0 },
        validationStatus: 'validated',
        validationNote: null,
        validatedAt: '2026-12-11 10:00:00',
        created_at: '2026-12-10 09:00:00',
    },
    {
        id: 2,
        symbol: 'INFY',
        bias: 'bearish',
        verdict: 'disagree',
        note: '',
        signalId: null,
        signalAsOf: null,
        source: 'feedback_page',
        agentVotes: null,
        validationStatus: 'pending',
        validationNote: null,
        validatedAt: null,
        created_at: '2026-12-12 11:00:00',
    },
    {
        id: 3,
        symbol: 'RELIANCE',
        bias: 'neutral',
        verdict: 'uncertain',
        note: null,
        signalId: null,
        signalAsOf: null,
        source: 'manual',
        agentVotes: null,
        validationStatus: 'rejected',
        validationNote: 'Insufficient evidence.',
        validatedAt: '2026-12-12 12:00:00',
        created_at: '2026-12-12 11:30:00',
    },
];

const learningPayload = {
    stats: aggregateStats,
    activeWeights: {
        version: 1,
        rules: 0.4,
        lstm: 0.3,
        sentiment: 0.3,
        source: 'baseline',
        reason: 'Default initial baseline configuration',
        createdAt: '2026-12-01 09:00:00',
    },
    weightVersions: [{
        version: 1,
        rules: 0.4,
        lstm: 0.3,
        sentiment: 0.3,
        source: 'baseline',
        reason: 'Default initial baseline configuration',
        isActive: true,
        createdAt: '2026-12-01 09:00:00',
    }],
    learningRuns: [{
        id: 25,
        engineVersion: 'hitl-learner-v1.0',
        previousVersion: 1,
        previousWeights: { rules: 0.4, lstm: 0.3, sentiment: 0.3 },
        proposedWeights: { rules: 0.41, lstm: 0.29, sentiment: 0.3 },
        appliedWeights: { rules: 0.4, lstm: 0.3, sentiment: 0.3 },
        appliedVersion: null,
        totalFeedbackCount: 20,
        validatedFeedbackCount: 11,
        calibrationCount: 6,
        evalCount: 5,
        evalPeriodStart: '2026-11-01',
        evalPeriodEnd: '2026-12-10',
        baselineAccuracy: 0.7,
        adaptedAccuracy: 0.7,
        baselineConsistency: 0.8,
        adaptedConsistency: 0.8,
        validationResult: 'REJECTED_NO_IMPROVEMENT',
        applied: false,
        reason: 'Holdout did not strictly improve without regressing.',
        limitations: 'Uses validated historical human labels only.',
        createdAt: '2026-12-10 19:54:23',
    }],
    auditLog: [{
        id: 30,
        action: 'LEARN_RUN',
        actor: 'reviewer',
        detail: { runId: 25, validationResult: 'REJECTED_NO_IMPROVEMENT' },
        createdAt: '2026-12-10 19:54:23',
    }],
};

function response(body, ok = true) {
    return { ok, json: async () => body };
}

function mockInitialLoad(records = sampleRecords) {
    return vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(response(feedbackPayload(records)))
        .mockResolvedValueOnce(response(learningPayload));
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('FeedbackPage', () => {
    it('shows aggregate feedback metrics and the latest actual learning outcome', async () => {
        mockInitialLoad();

        render(<FeedbackPage />);

        expect(await screen.findByRole('heading', { name: 'Feedback & Continual Learning' })).toBeInTheDocument();
        expect(within(screen.getByText('Feedback submissions').closest('.qs-feedback-stat')).getByText('20')).toBeInTheDocument();
        expect(within(screen.getByText('Positive feedback').closest('.qs-feedback-stat')).getByText('9')).toBeInTheDocument();
        expect(within(screen.getByText('Negative feedback').closest('.qs-feedback-stat')).getByText('9')).toBeInTheDocument();
        expect(screen.getByText('11 / 10')).toBeInTheDocument();
        expect(screen.getByText('No holdout improvement; weights unchanged')).toBeInTheDocument();
        expect(screen.getByText(/Feedback collection is not model retraining/i)).toBeInTheDocument();
    });

    it('searches and expands feedback, then sends the existing validation action', async () => {
        const updatedRecords = sampleRecords.map((record) => record.id === 2
            ? { ...record, validationStatus: 'validated', validatedAt: '2026-12-13 09:00:00' }
            : record);
        const fetchMock = mockInitialLoad()
            .mockResolvedValueOnce(response({ ok: true, record: updatedRecords[1], stats: aggregateStats }))
            .mockResolvedValueOnce(response(feedbackPayload(updatedRecords)))
            .mockResolvedValueOnce(response(learningPayload));

        render(<FeedbackPage />);
        const search = await screen.findByRole('textbox', { name: 'Search reviews' });
        fireEvent.change(search, { target: { value: 'INFY' } });

        expect(await screen.findByText('INFY')).toBeInTheDocument();
        expect(screen.queryByText('RELIANCE')).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Expand review 2' }));
        expect(await screen.findByText('No reviewer note recorded.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Validate feedback 2' }));

        await waitFor(() => {
            expect(fetchMock).toHaveBeenCalledWith(
                expect.stringContaining('/api/feedback/2/validate'),
                expect.objectContaining({
                    method: 'PATCH',
                    body: JSON.stringify({ validationStatus: 'validated' }),
                }),
            );
        });
        expect(await screen.findByText('Not eligible')).toBeInTheDocument();
        expect(screen.getAllByText('Validated').length).toBeGreaterThan(0);
    });

    it('shows real chronological sample counts and does not imply a rejected run changed weights', async () => {
        mockInitialLoad();

        render(<FeedbackPage />);
        fireEvent.click(await screen.findByRole('tab', { name: 'Continual Learning' }));

        expect(await screen.findByText('6 training / 5 holdout')).toBeInTheDocument();
        expect(screen.getAllByText('REJECTED_NO_IMPROVEMENT').length).toBeGreaterThan(0);
        expect(screen.getAllByText('Unchanged at v1').length).toBeGreaterThan(0);
        expect(screen.getByText(/A rejected or dry run records an evaluation, not a model update/i)).toBeInTheDocument();
    });

    it('shows an API error instead of presenting missing metrics as zero', async () => {
        vi.spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(response({ error: 'Feedback API unavailable.' }, false))
            .mockResolvedValueOnce(response(learningPayload));

        render(<FeedbackPage />);

        expect(await screen.findByText('Could not load feedback and learning telemetry')).toBeInTheDocument();
        expect(screen.getByText('Feedback API unavailable.')).toBeInTheDocument();
        expect(screen.queryByText('Feedback submissions')).not.toBeInTheDocument();
    });
});
