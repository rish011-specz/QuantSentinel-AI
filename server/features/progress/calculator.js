// server/features/progress/calculator.js
// Computes verified project progress percentages and test rollups deterministically
// from structured evidence in PROJECT_PROGRESS.json. Never invents or hardcodes totals.

export const ALLOWED_STATUSES = [
    'Not Started',
    'In Progress',
    'Implemented',
    'Testing Required',
    'Testing Failed',
    'Verified Complete',
    'Blocked',
];

const round1 = (v) => Math.round((v + Number.EPSILON) * 10) / 10;

export function scoreModuleGates(gates = {}) {
    const keys = ['implemented', 'automatedTested', 'buildAndApiVerified', 'browserVerified'];
    const met = keys.filter((k) => Boolean(gates[k])).length;
    return { met, total: keys.length, pct: Math.round((met / keys.length) * 100) };
}

export function scoreFrontendModuleGates(gates = {}) {
    const keys = ['implemented', 'noMockOrStaleCopy', 'buildAndApiVerified', 'browserVerified'];
    const met = keys.filter((k) => Boolean(gates[k])).length;
    return { met, total: keys.length, pct: Math.round((met / keys.length) * 100) };
}

export function computeTestRollup(testing = {}) {
    const suites = Array.isArray(testing.suites) ? testing.suites : [];
    const totals = suites.reduce(
        (acc, s) => {
            acc.total += Number(s.total) || 0;
            acc.passed += Number(s.passed) || 0;
            acc.failed += Number(s.failed) || 0;
            acc.skipped += Number(s.skipped) || 0;
            return acc;
        },
        { suites: suites.length, total: 0, passed: 0, failed: 0, skipped: 0 }
    );
    totals.failedSuites = suites.filter((s) => (Number(s.failed) || 0) > 0);
    totals.skippedSuites = suites.filter((s) => (Number(s.skipped) || 0) > 0);
    totals.passRatePct = totals.total > 0 ? round1((totals.passed / totals.total) * 100) : 0;
    return totals;
}

export function computeProgressSummary(data) {
    const modules = Array.isArray(data?.modules) ? data.modules : [];
    const technical = Array.isArray(data?.technical) ? data.technical : [];
    const integrationFlows = Array.isArray(data?.integrationFlows) ? data.integrationFlows : [];
    const documentationItems = Array.isArray(data?.documentationItems) ? data.documentationItems : [];
    const synopsisObjectives = Array.isArray(data?.synopsisObjectives) ? data.synopsisObjectives : [];

    // 1. Module rollups (using transparent 4-gate rubric per module)
    const enrichedModules = modules.map((m) => {
        const modScore = scoreModuleGates(m.gates);
        const feScore = scoreFrontendModuleGates(m.frontendGates ?? m.gates);
        return {
            ...m,
            completionPct: modScore.pct,
            gatesMet: modScore.met,
            gatesTotal: modScore.total,
            frontendPct: feScore.pct,
        };
    });

    const moduleStatusCounts = ALLOWED_STATUSES.reduce((acc, st) => {
        acc[st] = enrichedModules.filter((m) => m.status === st).length;
        return acc;
    }, {});

    // Category 1: Frontend completion = average across all UI modules on the 4 frontend verification gates
    const frontendPct = enrichedModules.length
        ? round1(enrichedModules.reduce((s, m) => s + m.frontendPct, 0) / enrichedModules.length)
        : 0;

    // Category 2: Backend completion = average pct across backend & storage technical components
    const backendItems = technical.filter((t) => t.category === 'backend');
    const backendPct = backendItems.length
        ? round1(backendItems.reduce((s, t) => s + (Number(t.completionPct) || 0), 0) / backendItems.length)
        : 0;

    // Category 3: AI/ML completion = average pct across AI/ML/Agentic technical components
    const aiItems = technical.filter((t) => t.category === 'ai_ml');
    const aiMlPct = aiItems.length
        ? round1(aiItems.reduce((s, t) => s + (Number(t.completionPct) || 0), 0) / aiItems.length)
        : 0;

    // Category 4: Integration completion = average pct across the 10 E2E platform flows
    const integrationPct = integrationFlows.length
        ? round1(integrationFlows.reduce((s, f) => s + (Number(f.completionPct) || 0), 0) / integrationFlows.length)
        : 0;

    // Category 5: Testing completion across 4 verification pillars:
    // Automated Unit/API suites pass (25%), Live HTTP E2E verified (25%), Production Build passes (25%), Browser UI verified (25%)
    const testRollup = computeTestRollup(data?.testing);
    const unitGate = testRollup.total > 0 && testRollup.failed === 0 ? 100 : testRollup.passRatePct;
    const apiGate = data?.testing?.apiIntegration?.status === 'Verified Complete' ? 100 : 0;
    const buildGate = data?.testing?.productionBuild?.status === 'Verified Complete' ? 100 : 0;
    const browserGate = data?.testing?.browserVerification?.status === 'Verified Complete' ? 100 : 0;
    const testingPct = round1((unitGate + apiGate + buildGate + browserGate) / 4);

    // Category 6: Documentation completion across tracked academic/technical docs
    const documentationPct = documentationItems.length
        ? round1(documentationItems.reduce((s, d) => s + (Number(d.completionPct) || 0), 0) / documentationItems.length)
        : 0;

    const overallPct = round1(
        (frontendPct + backendPct + aiMlPct + integrationPct + testingPct + documentationPct) / 6
    );

    // Synopsis attainment counts only verified objectives; partial percentages do not contribute.
    const synopsisVerified = synopsisObjectives.filter((o) => o.status === 'Verified Complete').length;
    const synopsisRemaining = synopsisObjectives.length - synopsisVerified;
    const synopsisStrictPct = synopsisObjectives.length
        ? round1((synopsisVerified / synopsisObjectives.length) * 100)
        : 0;

    return {
        overallPct,
        categories: {
            frontendPct,
            backendPct,
            aiMlPct,
            integrationPct,
            testingPct,
            documentationPct,
        },
        synopsis: {
            total: synopsisObjectives.length,
            completed: synopsisVerified,
            verified: synopsisVerified,
            inProgress: synopsisObjectives.filter((o) => o.status === 'In Progress').length,
            notStarted: synopsisObjectives.filter((o) => o.status === 'Not Started').length,
            remaining: synopsisRemaining,
            strictPct: synopsisStrictPct,
        },
        moduleStatusCounts,
        modules: enrichedModules,
        testingTotals: testRollup,
        testingGates: { unitGate, apiGate, buildGate, browserGate },
    };
}
