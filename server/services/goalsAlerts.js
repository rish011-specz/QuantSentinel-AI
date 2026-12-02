// server/services/goalsAlerts.js
// Pure logic for portfolio goals (progress + a hypothetical what-if timeline) and alert checks.
// Uses only recorded data and manual prices. Nothing here is invented.

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function inr(value) {
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

export const MAX_PROJECTION_MONTHS = 600;

const NEEDS_HISTORY = 'Needs daily or historical price data, which this app does not have yet.';

export const ALERT_TYPES = {
    PORTFOLIO_VALUE_BELOW: { label: 'Portfolio value falls below', unit: '₹', needsStock: false },
    PORTFOLIO_VALUE_ABOVE: { label: 'Portfolio value rises above', unit: '₹', needsStock: false },
    STOCK_PRICE_BELOW: { label: 'Stock price falls below', unit: '₹', needsStock: true },
    STOCK_PRICE_ABOVE: { label: 'Stock price rises above', unit: '₹', needsStock: true },
    STOCK_CONCENTRATION: { label: 'Largest stock exceeds', unit: '%', needsStock: false },
    SECTOR_CONCENTRATION: { label: 'Largest sector exceeds', unit: '%', needsStock: false },
    DAILY_LOSS_LIMIT: { label: 'Daily loss exceeds', unit: '₹', needsStock: false, unavailable: NEEDS_HISTORY },
    PERCENT_MOVEMENT: { label: 'Stock moves by more than', unit: '%', needsStock: true, unavailable: NEEDS_HISTORY },
    PORTFOLIO_DRAWDOWN: { label: 'Portfolio drawdown exceeds', unit: '%', needsStock: false, unavailable: NEEDS_HISTORY },
};

// What-if only: grows startValue monthly at the assumed return and adds the monthly contribution.
export function projectMonthsToTarget({ startValue, targetValue, annualReturnPercent, monthlyContribution }) {
    if (startValue >= targetValue) return { reached: true, months: 0 };
    const monthlyRate = annualReturnPercent / 100 / 12;
    let value = startValue;
    for (let month = 1; month <= MAX_PROJECTION_MONTHS; month += 1) {
        value = value * (1 + monthlyRate) + monthlyContribution;
        if (value >= targetValue) return { reached: true, months: month };
    }
    return { reached: false, months: null };
}

// goal: { targetValue, targetInvested, expectedAnnualReturn, monthlyContribution } (null when not set)
// totals: the "totals" object from buildPortfolioContext
export function calculateGoalProgress(goal, totals) {
    const progress = { value: null, invested: null, projection: null };

    if (goal.targetValue !== null) {
        const knownValue = totals.holdingsCount === 0 ? 0 : totals.allPriced ? totals.currentValue : null;
        if (knownValue !== null) {
            progress.value = {
                available: true,
                current: knownValue,
                target: goal.targetValue,
                percent: round2((knownValue / goal.targetValue) * 100),
                remaining: round2(Math.max(goal.targetValue - knownValue, 0)),
            };
        } else {
            progress.value = {
                available: false,
                reason:
                    'Your portfolio value is not known because some holdings have no current price. Use Update price on the Overview tab.',
            };
        }
    }

    if (goal.targetInvested !== null) {
        const current = totals.investedValue;
        progress.invested = {
            available: true,
            current,
            target: goal.targetInvested,
            percent: round2((current / goal.targetInvested) * 100),
            remaining: round2(Math.max(goal.targetInvested - current, 0)),
        };
    }

    if (goal.targetValue !== null && goal.expectedAnnualReturn !== null) {
        if (progress.value.available) {
            const monthlyContribution = goal.monthlyContribution ?? 0;
            progress.projection = {
                available: true,
                hypothetical: true,
                ...projectMonthsToTarget({
                    startValue: progress.value.current,
                    targetValue: goal.targetValue,
                    annualReturnPercent: goal.expectedAnnualReturn,
                    monthlyContribution,
                }),
                assumptions: { annualReturnPercent: goal.expectedAnnualReturn, monthlyContribution },
            };
        } else {
            progress.projection = { available: false, reason: progress.value.reason };
        }
    }

    return progress;
}

// alert: { type, threshold, active }, context: from buildPortfolioContext, stock: stocks row or null
export function evaluateAlert(alert, context, stock) {
    const meta = ALERT_TYPES[alert.type];
    if (!meta) return { status: 'unavailable', message: 'Unknown alert type.' };
    if (!alert.active) return { status: 'paused', message: 'This alert is paused.' };
    if (meta.unavailable) return { status: 'unavailable', message: meta.unavailable };

    const unavailable = (message) => ({ status: 'unavailable', message });
    const outcome = (hit, message) => ({ status: hit ? 'triggered' : 'ok', message });
    const { totals, allocation } = context;

    if (alert.type === 'PORTFOLIO_VALUE_BELOW' || alert.type === 'PORTFOLIO_VALUE_ABOVE') {
        if (!totals.allPriced) {
            return unavailable('Portfolio value is not known: you have no holdings, or some holdings have no current price.');
        }
        const value = totals.currentValue;
        const hit = alert.type === 'PORTFOLIO_VALUE_BELOW' ? value < alert.threshold : value > alert.threshold;
        return outcome(hit, `Portfolio value is ${inr(value)} (from manual prices).`);
    }

    if (alert.type === 'STOCK_PRICE_BELOW' || alert.type === 'STOCK_PRICE_ABOVE') {
        if (!stock) return unavailable('This stock is no longer in your portfolio records.');
        if (stock.current_price === null || stock.current_price === undefined) {
            return unavailable(`No current price has been entered for ${stock.symbol}.`);
        }
        const price = stock.current_price;
        const hit = alert.type === 'STOCK_PRICE_BELOW' ? price < alert.threshold : price > alert.threshold;
        return outcome(
            hit,
            `${stock.symbol} was last priced at ${inr(price)} (manual, entered ${stock.price_updated_at ?? 'at an unknown time'}).`
        );
    }

    if (alert.type === 'STOCK_CONCENTRATION') {
        if (!allocation) return unavailable('You have no holdings to measure.');
        const top = allocation.byStock[0];
        return outcome(
            top.percent > alert.threshold,
            `Your largest stock is ${top.name} at ${top.percent}% of your portfolio (by ${allocation.basis}).`
        );
    }

    if (alert.type === 'SECTOR_CONCENTRATION') {
        if (!allocation) return unavailable('You have no holdings to measure.');
        const sectors = allocation.bySector.filter((sector) => sector.name !== 'Unclassified');
        if (sectors.length === 0) return unavailable('No sectors have been entered. Use Edit on a holding to add one.');
        const top = sectors[0];
        return outcome(
            top.percent > alert.threshold,
            `Your largest sector is ${top.name} at ${top.percent}% of your portfolio (by ${allocation.basis}).`
        );
    }

    return unavailable('This alert type cannot be checked.');
}