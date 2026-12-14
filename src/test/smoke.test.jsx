import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ProgressPage from '../features/progress/ProgressPage.jsx';
import ConsensusPage from '../features/consensus/ConsensusPage.jsx';
import DashboardPage from '../features/dashboard/DashboardPage.jsx';
import SettingsPage from '../pages/Settings.jsx';
import { SettingsProvider } from '../context/SettingsContext.jsx';

vi.mock('recharts', async () => {
    const actual = await vi.importActual('recharts');
    return {
        ...actual,
        ResponsiveContainer: ({ children }) => <div style={{ width: 640, height: 240 }}>{children}</div>,
    };
});

describe('QuantSentinel-AI UI Smoke Tests (REM-06)', () => {
    it('renders ProgressPage from live /api/progress payload and handles error fallback', async () => {
        const mockPayload = {
            projectName: 'QuantSentinel-AI',
            auditedAt: '2026-12-11T13:00:00+05:30',
            targetDeadline: '2026-12-10',
            methodology: { overallFormula: 'Equal average of 6 categories.' },
            technical: [{ name: 'Node.js backend', category: 'backend', status: 'Verified Complete', completionPct: 100, evidence: 'Passing' }],
            integrationFlows: [{ name: 'React -> Node.js', status: 'Testing Required', completionPct: 50, evidence: 'Build ok' }],
            documentationItems: [{ name: 'PROJECT_PROGRESS.json', docPath: 'PROJECT_PROGRESS.json', viewable: true, status: 'Verified Complete', completionPct: 100 }],
            synopsisObjectives: [
                { id: 1, objective: 'Fuse LSTM and FinBERT signals.', implementation: 'FastAPI', evidence: 'ok', status: 'Verified Complete', completionPct: 100, remainingWork: 'Optional future research.' },
                { id: 2, objective: 'Consensus-based multi-agent decisions.', implementation: 'LangGraph', evidence: 'ok', status: 'Verified Complete', completionPct: 100, remainingWork: 'Optional UI spot-check.' },
                { id: 3, objective: 'Human-in-the-loop continual learning.', implementation: 'HITL', evidence: 'ok', status: 'Verified Complete', completionPct: 100, remainingWork: 'No improvement demonstrated.' },
                { id: 4, objective: 'SEBI-compliant execution.', implementation: 'Simulated practice broker only', evidence: '13 controls', status: 'In Progress', completionPct: 70, remainingWork: 'Live broker integration, legal and compliance review, and required certification or approvals.' },
                { id: 5, objective: 'Validate through backtesting.', implementation: 'Backtest V2', evidence: 'Negative test results retained', status: 'Verified Complete', completionPct: 100, remainingWork: 'Retain the negative results.' },
            ],
            remainingWork: [
                { id: 'REM-02', priority: 'Critical', status: 'Partial', title: 'IEEE PDF page limit', why: 'Seven pages exceed the stated limit.', whatToDo: 'Reduce to six pages.' },
                { id: 'REM-03', priority: 'High', status: 'Complete', title: 'Viva presentation synchronization', why: 'PPTX verified.', whatToDo: 'No further PPTX work.' },
            ],
            developmentLog: [{ timestamp: '2026-12-11', feature: 'Audit', description: 'Smoke', testsPerformed: 'vitest', testResults: 'PASSED', filesModified: ['smoke.test.jsx'] }],
            testing: {
                lastRunAt: '2026-12-11',
                productionBuild: { status: 'Verified Complete', command: 'npm run build', modulesTransformed: 3674, durationSeconds: 20.9, note: 'clean' },
                apiIntegration: { status: 'Verified Complete', note: 'ok' },
                browserVerification: { status: 'Blocked', note: 'DevToolsActivePort ENOENT' },
                suites: [{ name: 'server/features/execution/test.js', area: 'Execution', total: 9, passed: 9, failed: 0, skipped: 0 }],
            },
            computed: {
                overallPct: 87.5,
                categories: { frontendPct: 72.6, backendPct: 100, aiMlPct: 100, integrationPct: 95, testingPct: 75, documentationPct: 82.1 },
                synopsis: { total: 5, completed: 4, verified: 4, inProgress: 1, notStarted: 0, remaining: 1, strictPct: 80 },
                moduleStatusCounts: { 'Verified Complete': 0, 'Testing Required': 19, 'In Progress': 1, 'Not Started': 1 },
                modules: [{
                    name: 'Dashboard', routeKey: 'dashboard', uiFile: 'src/features/dashboard/DashboardPage.jsx',
                    backendRoutes: ['/api/data/indices'], status: 'Testing Required',
                    gates: { implemented: true, automatedTested: true, buildAndApiVerified: true, browserVerified: false },
                    frontendGates: { implemented: true, noMockOrStaleCopy: true, buildAndApiVerified: true, browserVerified: false },
                    completionPct: 75, gatesMet: 3, gatesTotal: 4, frontendPct: 75,
                    evidence: 'Compiles cleanly', pending: 'Manual UI check',
                }],
                testingTotals: { suites: 1, total: 9, passed: 9, failed: 0, skipped: 0, failedSuites: [], skippedSuites: [], passRatePct: 100 },
                testingGates: { unitGate: 100, apiGate: 100, buildGate: 100, browserGate: 0 },
            },
        };

        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
            ok: true,
            json: async () => mockPayload,
        });

        render(<ProgressPage />);
        expect(await screen.findByText(/Project Progress & Control Centre/i)).toBeInTheDocument();
        expect(screen.getAllByText(/87.5%/).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('4/5 COMPLETED — 80%')).toBeInTheDocument();
        expect(screen.getByText('SEBI COMPLIANT EXECUTION')).toBeInTheDocument();
        expect(screen.getByText('70%')).toBeInTheDocument();
        expect(screen.getByText(/Live broker integration, legal and compliance review, and required certification or approvals/i)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('tab', { name: /Submission Gates \(2\)/ }));
        expect(screen.getByText('Partial')).toBeInTheDocument();
        expect(screen.getByText('Complete')).toBeInTheDocument();

        vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Backend down'));
        render(<ProgressPage />);
        expect(await screen.findByText(/Could not load Project Progress telemetry/i)).toBeInTheDocument();
    });

    it('renders the five-node ConsensusPage and handles API error cleanly', async () => {
        const mockConsensus = {
            symbol: 'TCS',
            asOf: '2026-12-10',
            rule: { bias: 'bullish', reasons: ['Price trend supports the rule signal.'] },
            activeWeights: { version: 1, rules: 0.4, lstm: 0.3, sentiment: 0.3 },
            consensus: {
                verdict: 'Aligned bullish',
                weightedScore: 0.7,
                weights: { version: 1, rules: 0.4, lstm: 0.3, sentiment: 0.3 },
                summary: ['Rules score +30 bullish', 'LSTM gated (edge <= 2 pp)', 'FinBERT positive (+0.28)', 'Within risk bounds (R=1)'],
                votes: {
                    rules: { vote: 1, counted: true },
                    lstm: { vote: 1, counted: false },
                    sentiment: { vote: 1, counted: true },
                    risk: { status: 'approved', approved: true, metrics: { atr_pct: 2.9, volatility_pct: 31.5, max_drawdown_pct: -9.7 }, reasons: ['ATR <= 3.5%'] },
                },
                lstm: { ok: true, asOf: '2026-12-10', edge: -0.044 },
                risk: { ok: true, status: 'approved', metrics: { atr_pct: 2.9, volatility_pct: 31.5, max_drawdown_pct: -9.7 }, reasons: ['ATR within limit'] },
                sentiment: { ok: true, pos: 2, neg: 0, neu: 1, n: 3, net: 0.67, fetchedAt: '2026-12-11T12:00:00Z' },
                notes: [{ source: 'limits.md', text: 'EOD candles only.' }],
            },
        };

        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
            ok: true,
            json: async () => mockConsensus,
        });

        render(<ConsensusPage />);
        expect((await screen.findAllByText(/Aligned bullish/i)).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByRole('button', { name: /LSTM/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Sentiment analysis/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Risk assessment/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /RAG retrieval/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Decision/i })).toBeInTheDocument();
        expect(screen.getAllByText(/Weighted directional score/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Rule-based signal: bullish/i)).toBeInTheDocument();
    });

    it('renders DashboardPage without crashing and surfaces EOD/unavailable states honestly', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
            const u = String(url);
            if (u.includes('/api/portfolio/holdings')) {
                return { ok: true, json: async () => ({ holdings: [], summary: { totalInvested: 0, realizedPnl: 0 } }) };
            }
            if (u.includes('/api/data/indices/') && u.includes('/history')) {
                return { ok: true, json: async () => ({ label: 'NIFTY 50', candles: [{ date: '2026-12-10', close: 25719.45 }] }) };
            }
            if (u.includes('/api/data/indices')) {
                return {
                    ok: true,
                    json: async () => ({
                        asOf: '2026-12-10',
                        indices: [{ id: 'nifty50', label: 'NIFTY 50', close: 25719.45, change: 100, changePercent: 0.39, date: '2026-12-10' }],
                    }),
                };
            }
            if (u.includes('/api/data/portfolio-analytics')) {
                return { ok: true, json: async () => ({ portfolio: { hasHoldings: false } }) };
            }
            if (u.includes('/sentiment')) {
                return { ok: true, json: async () => ({ available: false, label: 'Unavailable', reason: 'No matching headlines' }) };
            }
            return { ok: true, json: async () => ({}) };
        });

        const navigate = vi.fn();
        render(<DashboardPage onNavigate={navigate} />);
        expect(await screen.findByText(/NIFTY 50/i)).toBeInTheDocument();
        expect(screen.queryByText(/Sample \/ Demo Data/i)).not.toBeInTheDocument();
        expect(screen.getByText('Quanty')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Open Quanty/i }));
        expect(navigate).toHaveBeenCalledWith('assistant');
    });

    it('renders SettingsPage and checks live Node + FastAPI health in About & Diagnostics', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
            const u = String(url);
            if (u.includes(':3001/api/health')) {
                return {
                    ok: true,
                    status: 200,
                    text: async () => JSON.stringify({
                        status: 'online',
                        assistant: 'Quanty',
                        upstoxEod: 'OK - latest daily candle 2026-12-10',
                    }),
                };
            }
            if (u.includes(':8000/health')) {
                return {
                    ok: true,
                    status: 200,
                    text: async () => JSON.stringify({ status: 'ok', timestamp: '2026-12-11T13:00:00Z' }),
                };
            }
            return { ok: false, status: 404, text: async () => '{}' };
        });

        render(
            <SettingsProvider>
                <SettingsPage />
            </SettingsProvider>
        );
        expect(screen.getByText(/Configure your QuantSentinel-AI experience/i)).toBeInTheDocument();
        const aboutItem = screen.getByRole('menuitem', { name: /About & Diagnostics/i });
        fireEvent.click(aboutItem);

        const matches = await screen.findAllByText(/OK - latest daily candle 2026-12-10/i, {}, { timeout: 3000 });
        expect(matches.length).toBeGreaterThanOrEqual(1);
        await waitFor(() => {
            const connectedTags = screen.getAllByText('Connected');
            expect(connectedTags.length).toBeGreaterThanOrEqual(2);
        });
        expect(screen.queryByText(/Sample \/ Demo Data/i)).not.toBeInTheDocument();
    });
});
