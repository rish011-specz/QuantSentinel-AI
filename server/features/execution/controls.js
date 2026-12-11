// server/features/execution/controls.js
// Pre-trade controls for the practice execution gate. Pure functions: no database, no network, no clock.
//
// These controls are MODELLED on the categories of pre-trade risk control that regulated brokers run
// (order validation, fat-finger limits, exposure limits, daily limits, a kill switch, an audit trail).
// They are an educational model. They are NOT a certified SEBI compliance engine, and no real order is ever sent.

export const DEFAULT_EXEC_SETTINGS = Object.freeze({
    killSwitch: false,
    maxQuantity: 5000, // fat-finger: shares in one order
    maxOrderValue: 200000, // fat-finger: rupees in one order
    maxPositionPercent: 25, // hard cap: one stock as % of the practice account after a BUY
    minCashPercent: 10, // hard floor: cash as % of the practice account after a BUY
    riskPerTradePercent: 2, // hard cap: loss at the stop-loss as % of the account
    maxOrdersPerDay: 20,
    maxDailyTurnover: 1000000, // rupees bought + sold in one day
    stalePriceMaxDays: 5, // reject if the end-of-day price is older than this many calendar days
    requireStopLossOnBuy: true,
    requireGuardrailForBuy: true, // a BUY needs the Risk Guardrail to approve (R = 1)
    confirmTtlMinutes: 10, // a proposed order expires if nobody confirms it in time
    duplicateWindowSeconds: 60,
});

// [min, max] allowed when a setting is changed through the API.
export const SETTING_BOUNDS = Object.freeze({
    maxQuantity: [1, 10000000],
    maxOrderValue: [100, 100000000],
    maxPositionPercent: [1, 100],
    minCashPercent: [0, 100],
    riskPerTradePercent: [0.1, 100],
    maxOrdersPerDay: [1, 1000],
    maxDailyTurnover: [100, 1000000000],
    stalePriceMaxDays: [1, 30],
    confirmTtlMinutes: [1, 120],
    duplicateWindowSeconds: [0, 3600],
});
export const BOOLEAN_SETTINGS = Object.freeze(['killSwitch', 'requireStopLossOnBuy', 'requireGuardrailForBuy']);

const inr = (value) =>
    `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export function daysBetween(fromIso, toIso) {
    const a = Date.parse(`${fromIso}T00:00:00Z`);
    const b = Date.parse(`${toIso}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((b - a) / 86400000);
}

const pass = (code, label, detail) => ({ code, label, status: 'PASS', detail });
const fail = (code, label, detail) => ({ code, label, status: 'FAIL', detail });

/**
 * ctx = {
 *   order:   { symbol, side, quantity, stopPrice },
 *   preview: result of checkOrder() from paper/engine.js (value, charges, blocked, after ...),
 *   price:   { close, date },
 *   today:   'YYYY-MM-DD' (IST),
 *   settings,
 *   stats:   { ordersToday, turnoverToday },
 *   guardrail: { available, approved, riskStatus, verdict, reasons } | null,
 *   duplicateRecent: boolean,
 * }
 * Returns { passed, checks } where checks is a list of PASS/FAIL results with a plain reason each.
 */
export function evaluateControls(ctx) {
    const { order, preview, price, today, settings, stats, guardrail, duplicateRecent } = ctx;
    const s = { ...DEFAULT_EXEC_SETTINGS, ...settings };
    const isBuy = order.side === 'BUY';
    const checks = [];

    // 1. Kill switch
    checks.push(
        s.killSwitch
            ? fail('KILL_SWITCH', 'Kill switch', 'Trading is halted by the kill switch. No new orders are accepted.')
            : pass('KILL_SWITCH', 'Kill switch', 'Trading is not halted.')
    );

    // 2. Basic order validity: shares held, funds, stop-loss shape (from the practice engine)
    checks.push(
        preview.blocked.length > 0
            ? fail('ORDER_VALID', 'Order is valid', preview.blocked.join(' '))
            : pass('ORDER_VALID', 'Order is valid', 'Quantity, funds and holdings are in order.')
    );

    // 3. Fat-finger limits
    checks.push(
        order.quantity > s.maxQuantity
            ? fail('MAX_QUANTITY', 'Maximum quantity per order', `${order.quantity} shares is above the limit of ${s.maxQuantity}.`)
            : pass('MAX_QUANTITY', 'Maximum quantity per order', `${order.quantity} shares is within the limit of ${s.maxQuantity}.`)
    );
    checks.push(
        preview.value > s.maxOrderValue
            ? fail('MAX_ORDER_VALUE', 'Maximum value per order', `Order value ${inr(preview.value)} is above the limit of ${inr(s.maxOrderValue)}.`)
            : pass('MAX_ORDER_VALUE', 'Maximum value per order', `Order value ${inr(preview.value)} is within the limit of ${inr(s.maxOrderValue)}.`)
    );

    // 4. Price freshness (this app only has end-of-day prices, so a very old price must not be traded on)
    const age = daysBetween(price.date, today);
    if (age === null) {
        checks.push(fail('PRICE_FRESH', 'Price is recent', 'The price date could not be read, so the order is refused.'));
    } else if (age > s.stalePriceMaxDays) {
        checks.push(fail('PRICE_FRESH', 'Price is recent', `The latest price is from ${price.date}, ${age} days old, above the limit of ${s.stalePriceMaxDays} days.`));
    } else {
        checks.push(pass('PRICE_FRESH', 'Price is recent', `Latest end-of-day price is from ${price.date} (${age} day(s) old).`));
    }

    // 5. Daily limits
    checks.push(
        stats.ordersToday + 1 > s.maxOrdersPerDay
            ? fail('DAILY_ORDER_COUNT', 'Orders per day', `${stats.ordersToday} order(s) already executed today; the limit is ${s.maxOrdersPerDay}.`)
            : pass('DAILY_ORDER_COUNT', 'Orders per day', `${stats.ordersToday} of ${s.maxOrdersPerDay} orders used today.`)
    );
    const turnoverAfter = round2(stats.turnoverToday + preview.value);
    checks.push(
        turnoverAfter > s.maxDailyTurnover
            ? fail('DAILY_TURNOVER', 'Turnover per day', `Today's turnover would reach ${inr(turnoverAfter)}, above the limit of ${inr(s.maxDailyTurnover)}.`)
            : pass('DAILY_TURNOVER', 'Turnover per day', `Today's turnover would be ${inr(turnoverAfter)} of ${inr(s.maxDailyTurnover)}.`)
    );

    // 6. Duplicate order guard
    checks.push(
        duplicateRecent
            ? fail('DUPLICATE', 'Duplicate order', `An identical order was proposed in the last ${s.duplicateWindowSeconds} seconds.`)
            : pass('DUPLICATE', 'Duplicate order', 'No identical order in the recent window.')
    );

    // 7. Exposure and risk controls apply to BUY orders. A SELL reduces exposure, so it is never blocked by these.
    if (isBuy) {
        const posPct = preview.after.positionPercent;
        checks.push(
            posPct !== null && posPct > s.maxPositionPercent
                ? fail('POSITION_LIMIT', 'Single-stock limit', `${order.symbol} would be ${posPct}% of the account, above the hard limit of ${s.maxPositionPercent}%.`)
                : pass('POSITION_LIMIT', 'Single-stock limit', `${order.symbol} would be ${posPct}% of the account (limit ${s.maxPositionPercent}%).`)
        );

        const cashPct = preview.after.cashPercent;
        checks.push(
            cashPct !== null && cashPct < s.minCashPercent
                ? fail('CASH_BUFFER', 'Cash buffer', `Only ${cashPct}% of the account would stay in cash, below the floor of ${s.minCashPercent}%.`)
                : pass('CASH_BUFFER', 'Cash buffer', `${cashPct}% of the account would stay in cash (floor ${s.minCashPercent}%).`)
        );

        const hasStop = order.stopPrice !== null && order.stopPrice !== undefined && Number.isFinite(Number(order.stopPrice));
        if (s.requireStopLossOnBuy && !hasStop) {
            checks.push(fail('STOP_LOSS_REQUIRED', 'Stop-loss set', 'A BUY order needs a stop-loss price.'));
            checks.push(fail('TRADE_RISK', 'Loss at stop-loss', 'Cannot be measured without a stop-loss.'));
        } else {
            checks.push(pass('STOP_LOSS_REQUIRED', 'Stop-loss set', hasStop ? `Stop-loss at ${inr(order.stopPrice)}.` : 'Not required by current settings.'));
            if (hasStop && preview.after.accountValue > 0) {
                const maxLoss = round2(order.quantity * (price.close - Number(order.stopPrice)) + preview.charges);
                const lossPct = round2((maxLoss / preview.after.accountValue) * 100);
                checks.push(
                    lossPct > s.riskPerTradePercent
                        ? fail('TRADE_RISK', 'Loss at stop-loss', `Loss at the stop-loss would be about ${inr(maxLoss)} (${lossPct}% of the account), above the limit of ${s.riskPerTradePercent}%.`)
                        : pass('TRADE_RISK', 'Loss at stop-loss', `Loss at the stop-loss would be about ${inr(maxLoss)} (${lossPct}% of the account, limit ${s.riskPerTradePercent}%).`)
                );
            } else {
                checks.push(pass('TRADE_RISK', 'Loss at stop-loss', 'No stop-loss to measure.'));
            }
        }

        if (!s.requireGuardrailForBuy) {
            checks.push(pass('RISK_GUARDRAIL', 'Risk Guardrail (R = 1)', 'Not required by current settings.'));
        } else if (!guardrail || guardrail.available === false) {
            checks.push(fail('RISK_GUARDRAIL', 'Risk Guardrail (R = 1)', 'The Risk Guardrail could not be reached, so the BUY is refused (fail-closed).'));
        } else if (guardrail.approved !== true) {
            const why = Array.isArray(guardrail.reasons) && guardrail.reasons.length ? ` ${guardrail.reasons.join('; ')}.` : '';
            checks.push(fail('RISK_GUARDRAIL', 'Risk Guardrail (R = 1)', `The Risk Guardrail vetoed this stock (R = 0).${why}`));
        } else {
            checks.push(pass('RISK_GUARDRAIL', 'Risk Guardrail (R = 1)', 'The Risk Guardrail approved this stock (R = 1).'));
        }
    } else {
        for (const [code, label] of [
            ['POSITION_LIMIT', 'Single-stock limit'],
            ['CASH_BUFFER', 'Cash buffer'],
            ['STOP_LOSS_REQUIRED', 'Stop-loss set'],
            ['TRADE_RISK', 'Loss at stop-loss'],
            ['RISK_GUARDRAIL', 'Risk Guardrail (R = 1)'],
        ]) {
            checks.push(pass(code, label, 'Not applicable: a SELL reduces exposure.'));
        }
    }

    return { passed: checks.every((check) => check.status === 'PASS'), checks };
}

export function validateSettingsPatch(patch) {
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
        return { error: 'Send an object of settings to change.' };
    }
    const clean = {};
    for (const [key, value] of Object.entries(patch)) {
        if (BOOLEAN_SETTINGS.includes(key)) {
            if (typeof value !== 'boolean') return { error: `${key} must be true or false.` };
            clean[key] = value;
        } else if (Object.hasOwn(SETTING_BOUNDS, key)) {
            const n = Number(value);
            const [min, max] = SETTING_BOUNDS[key];
            if (!Number.isFinite(n) || n < min || n > max) return { error: `${key} must be a number between ${min} and ${max}.` };
            clean[key] = n;
        } else {
            return { error: `Unknown setting: ${key}.` };
        }
    }
    if (Object.keys(clean).length === 0) return { error: 'No settings were given.' };
    return { clean };
}
