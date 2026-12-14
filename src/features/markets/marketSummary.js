export function summarizeBreadth(results = []) {
    const summary = { advancing: 0, declining: 0, unchanged: 0, unavailable: 0 };

    for (const result of results) {
        const change = result?.metrics?.changePercent;
        if (typeof change !== 'number' || !Number.isFinite(change)) {
            summary.unavailable += 1;
        } else if (change > 0) {
            summary.advancing += 1;
        } else if (change < 0) {
            summary.declining += 1;
        } else {
            summary.unchanged += 1;
        }
    }

    return summary;
}
