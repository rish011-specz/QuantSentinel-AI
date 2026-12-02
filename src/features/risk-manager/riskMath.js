// src/features/risk-manager/riskMath.js
// Pure risk maths for the Risk Manager page. No network calls, no sample data.

const round = (value, decimals) => {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
};

// Starting points only. The user changes them to their own limits.
export const DEFAULT_LIMITS = {
    maxStockPercent: 25,
    maxSectorPercent: 40,
    maxDrawdownPercent: 20,
    maxVolatilityPercent: 30,
};

// Uses current value when EVERY holding has a price, otherwise the invested cost.
export function holdingValues(holdings) {
    const allPriced =
        holdings.length > 0 && holdings.every((h) => h.currentValue !== null && h.currentValue !== undefined);
    return {
        basis: allPriced ? 'current value' : 'invested cost',
        values: holdings.map((h) => ({
            symbol: h.symbol,
            exchange: h.exchange,
            sector: h.sector || 'Unclassified',
            value: allPriced ? h.currentValue : h.investedValue,
        })),
    };
}

// Long (buy) trades only. Ignores brokerage and slippage.
export function positionSize({ capital, riskPercent, entry, stop, target = null }) {
    const errors = [];
    if (!(capital > 0)) errors.push('Capital must be greater than 0.');
    if (!(riskPercent > 0 && riskPercent <= 100)) errors.push('Risk per trade must be above 0 and at most 100%.');
    if (!(entry > 0)) errors.push('Entry price must be greater than 0.');
    if (!(stop > 0)) errors.push('Stop-loss price must be greater than 0.');
    if (entry > 0 && stop > 0 && stop >= entry) errors.push('For a buy, the stop-loss must be below the entry price.');
    if (target !== null && entry > 0 && !(target > entry)) errors.push('The target must be above the entry price.');
    if (errors.length > 0) return { valid: false, errors };

    const riskAmount = (capital * riskPercent) / 100;
    const riskPerShare = entry - stop;
    let quantity = Math.floor(riskAmount / riskPerShare);
    const maxAffordable = Math.floor(capital / entry);
    const limitedByCapital = quantity > maxAffordable;
    if (limitedByCapital) quantity = maxAffordable;

    const positionValue = quantity * entry;
    const maxLoss = quantity * riskPerShare;
    return {
        valid: true,
        quantity,
        positionValue: round(positionValue, 2),
        positionPercent: round((positionValue / capital) * 100, 2),
        maxLoss: round(maxLoss, 2),
        maxLossPercent: round((maxLoss / capital) * 100, 2),
        riskPerShare: round(riskPerShare, 2),
        limitedByCapital,
        rewardRisk: target === null ? null : round((target - entry) / riskPerShare, 2),
        potentialGain: target === null ? null : round(quantity * (target - entry), 2),
    };
}

// points: [{ date, cumReturn }] where cumReturn is a fraction (0.05 means +5% since the start).
export function drawdownSeries(points) {
    let peak = 1;
    return points.map((point) => {
        const equity = 1 + point.cumReturn;
        if (equity > peak) peak = equity;
        return { date: point.date, drawdown: round((equity / peak - 1) * 100, 2) };
    });
}

// values: [{ symbol, value }]. beta: { available, value } or null. Every scenario is hypothetical.
export function stressScenarios({ values, beta }) {
    const total = values.reduce((sum, item) => sum + item.value, 0);
    if (!(total > 0)) return { total: 0, scenarios: [] };

    const scenarios = [];
    const add = (id, kind, label, change) => {
        const rounded = round(change, 2);
        scenarios.push({ id, kind, label, change: rounded, changePercent: round((rounded / total) * 100, 2) });
    };

    for (const shock of [-5, -10, -20, -30]) {
        add(`uniform${shock}`, 'uniform', `Every holding falls ${Math.abs(shock)}%`, (total * shock) / 100);
    }

    const largest = [...values].sort((a, b) => b.value - a.value)[0];
    add('largest', 'largest', `Your largest holding (${largest.symbol}) falls 20%`, (largest.value * -20) / 100);

    if (beta && beta.available) {
        for (const marketShock of [-5, -10, -20]) {
            add(
                `beta${marketShock}`,
                'beta',
                `NIFTY 50 falls ${Math.abs(marketShock)}% (using your beta of ${beta.value})`,
                (total * beta.value * marketShock) / 100
            );
        }
    }
    return { total: round(total, 2), scenarios };
}

// values: [{ symbol, exchange, sector, value }]; risk: the "risk" object from /api/data/portfolio-analytics.
export function checkLimits({ limits, values, risk }) {
    const total = values.reduce((sum, item) => sum + item.value, 0);
    const rows = [];
    const unavailable = (id, label, limit, detail) => ({ id, label, limit, unit: '%', actual: null, status: 'unavailable', detail });
    const result = (id, label, limit, actual, detail) => ({
        id,
        label,
        limit,
        unit: '%',
        actual,
        status: actual > limit ? 'exceeded' : 'ok',
        detail,
    });

    if (total > 0) {
        const top = [...values].sort((a, b) => b.value - a.value)[0];
        rows.push(
            result('stock', 'Largest single stock', limits.maxStockPercent, round((top.value / total) * 100, 2), `${top.symbol} · ${top.exchange}`)
        );

        const sectors = new Map();
        for (const item of values) {
            if (item.sector === 'Unclassified') continue;
            sectors.set(item.sector, (sectors.get(item.sector) ?? 0) + item.value);
        }
        if (sectors.size === 0) {
            rows.push(unavailable('sector', 'Largest sector', limits.maxSectorPercent, 'No sectors entered. Use Edit on a holding to add one.'));
        } else {
            const [name, value] = [...sectors.entries()].sort((a, b) => b[1] - a[1])[0];
            rows.push(result('sector', 'Largest sector', limits.maxSectorPercent, round((value / total) * 100, 2), name));
        }
    } else {
        rows.push(unavailable('stock', 'Largest single stock', limits.maxStockPercent, 'You have no holdings with a value.'));
        rows.push(unavailable('sector', 'Largest sector', limits.maxSectorPercent, 'You have no holdings with a value.'));
    }

    const history = (metric) => (risk && risk.available ? risk[metric] : null);
    const whyNot = (metric) =>
        (risk && risk.available ? history(metric)?.reason : risk?.reason) || 'Needs price history for your holdings.';

    const drawdown = history('maxDrawdown');
    rows.push(
        drawdown && drawdown.available
            ? result('drawdown', 'Worst drawdown', limits.maxDrawdownPercent, round(-drawdown.percent, 2), `${drawdown.peakDate} to ${drawdown.troughDate}`)
            : unavailable('drawdown', 'Worst drawdown', limits.maxDrawdownPercent, whyNot('maxDrawdown'))
    );

    const volatility = history('volatility');
    rows.push(
        volatility && volatility.available
            ? result('volatility', 'Annual volatility', limits.maxVolatilityPercent, volatility.annualPercent, 'Annualised from daily returns')
            : unavailable('volatility', 'Annual volatility', limits.maxVolatilityPercent, whyNot('volatility'))
    );

    return rows;
}