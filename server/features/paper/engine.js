// server/features/paper/engine.js
// Pure maths for the PRACTICE account. All money here is simulated. Prices are real end-of-day closes.

import { calculatePosition } from '../../services/portfolioCalculator.js';

export const CHARGE_RATE = 0.001; // demo assumption: 0.1% of the order value
export const DEFAULT_LIMITS = { maxStockPercent: 25, riskPerTradePercent: 2, minCashPercent: 10 };

export const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

const inr = (value) =>
    `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function orderCharges(value) {
    return round2(value * CHARGE_RATE);
}

// orders: [{ id, symbol, side, quantity, price, charges, priceDate }]
export function buildPositions(orders) {
    const bySymbol = new Map();
    for (const order of orders) {
        if (!bySymbol.has(order.symbol)) bySymbol.set(order.symbol, []);
        bySymbol.get(order.symbol).push({
            id: order.id,
            type: order.side,
            quantity: order.quantity,
            price: order.price,
            fees: order.charges,
            trade_date: order.priceDate,
        });
    }

    const positions = [];
    let realizedPnl = 0;
    for (const [symbol, transactions] of bySymbol) {
        const position = calculatePosition(transactions);
        realizedPnl += position.realizedPnl;
        if (position.quantity > 0) {
            positions.push({ symbol, quantity: position.quantity, avgPrice: position.avgPrice, totalCost: position.totalCost });
        }
    }
    positions.sort((a, b) => a.symbol.localeCompare(b.symbol));
    return { positions, realizedPnl: round2(realizedPnl) };
}

// closes: { SYMBOL: closePrice }. A holding without a price is reported, never guessed.
export function valueHoldings(positions, closes) {
    let holdingsValue = 0;
    let unpriced = 0;
    const rows = positions.map((position) => {
        const close = closes[position.symbol];
        if (close === undefined || close === null) {
            unpriced += 1;
            return { ...position, close: null, value: null, pnl: null, returnPercent: null };
        }
        const value = round2(position.quantity * close);
        const pnl = round2(value - position.totalCost);
        holdingsValue += value;
        return {
            ...position,
            close,
            value,
            pnl,
            returnPercent: position.totalCost > 0 ? round2((pnl / position.totalCost) * 100) : null,
        };
    });
    return { rows, holdingsValue: round2(holdingsValue), unpriced };
}

// Checks an order BEFORE it is placed. "blocked" stops the order; "warnings" and "info" only advise.
export function checkOrder({
    symbol,
    side,
    quantity,
    price,
    brokerCash,
    positions,
    closes,
    limits = {},
    stopPrice = null,
    unpriced = [],
}) {
    const lim = { ...DEFAULT_LIMITS, ...limits };
    const blocked = [];
    const warnings = [];
    const info = [];

    const requested = Number(quantity);
    const validQuantity = Number.isInteger(requested) && requested > 0;
    if (!validQuantity) blocked.push('Quantity must be a whole number of shares, 1 or more.');
    const q = validQuantity ? requested : 0;

    const value = round2(q * price);
    const charges = orderCharges(value);
    const total = side === 'BUY' ? round2(value + charges) : round2(value - charges);

    const held = positions.find((position) => position.symbol === symbol);
    const heldQuantity = held ? held.quantity : 0;

    if (side === 'SELL' && validQuantity && q > heldQuantity) {
        blocked.push(`You hold only ${heldQuantity} share(s) of ${symbol}, so you cannot sell ${q}.`);
    }
    if (side === 'BUY' && validQuantity && total > brokerCash) {
        blocked.push(
            `Not enough funds: this order needs ${inr(total)} but your practice broker wallet has ${inr(brokerCash)}. You are short by ${inr(round2(total - brokerCash))}.`
        );
    }

    const stop = stopPrice === null || stopPrice === undefined || stopPrice === '' ? null : Number(stopPrice);
    if (side === 'BUY' && stop !== null && !(stop > 0 && stop < price)) {
        blocked.push('The stop-loss must be above 0 and below the buy price.');
    }

    // The practice account after the order.
    const cashAfter = round2(side === 'BUY' ? brokerCash - total : brokerCash + total);
    let holdingsAfter = 0;
    for (const position of positions) {
        const close = position.symbol === symbol ? price : closes[position.symbol];
        if (close === undefined || close === null) continue;
        let quantityAfter = position.quantity;
        if (position.symbol === symbol) quantityAfter += side === 'BUY' ? q : -q;
        holdingsAfter += quantityAfter * close;
    }
    if (!held && side === 'BUY') holdingsAfter += q * price;

    const accountAfter = round2(cashAfter + holdingsAfter);
    const thisPositionAfter = (heldQuantity + (side === 'BUY' ? q : -q)) * price;
    const positionPercent = accountAfter > 0 ? round2((thisPositionAfter / accountAfter) * 100) : null;
    const cashPercent = accountAfter > 0 ? round2((cashAfter / accountAfter) * 100) : null;

    if (unpriced.length > 0) {
        info.push(`No price was available for ${unpriced.join(', ')}, so the percentages below may be a little off.`);
    }

    if (validQuantity && side === 'BUY') {
        if (positionPercent !== null && positionPercent > lim.maxStockPercent) {
            warnings.push(
                `After this order, ${symbol} would be ${positionPercent}% of your practice account, above your limit of ${lim.maxStockPercent}% for one stock.`
            );
        }
        if (cashPercent !== null && cashPercent < lim.minCashPercent) {
            warnings.push(
                `This would leave only ${cashPercent}% of your account in cash. Many people keep about ${lim.minCashPercent}% or more as a buffer for surprises.`
            );
        }
        if (stop !== null && stop > 0 && stop < price && accountAfter > 0) {
            const maxLoss = round2(q * (price - stop) + charges);
            const lossPercent = round2((maxLoss / accountAfter) * 100);
            info.push(
                `If the price falls to your stop-loss of ${inr(stop)}, you would lose about ${inr(maxLoss)} (${lossPercent}% of your account).`
            );
            if (lossPercent > lim.riskPerTradePercent) {
                warnings.push(
                    `Your stop-loss risk is ${lossPercent}% of the account, above ${lim.riskPerTradePercent}%, a ceiling many traders use per trade.`
                );
            }
        } else if (stop === null) {
            info.push('You did not set a stop-loss, so there is no exit plan made in advance for this trade.');
        }
        info.push(`If the price falls 10%, the shares in this order would lose about ${inr(round2(value * 0.1))}.`);
    }

    if (validQuantity && side === 'SELL' && held && q <= heldQuantity) {
        const estimated = round2((price - held.avgPrice) * q - charges);
        info.push(
            `Estimated ${estimated >= 0 ? 'profit' : 'loss'} on this sale: ${inr(Math.abs(estimated))} (your average buying price is ${inr(held.avgPrice)}).`
        );
        if (heldQuantity - q === 0) info.push('This sells your whole position.');
    }

    return {
        symbol,
        side,
        quantity: q,
        price,
        value,
        charges,
        total,
        blocked,
        warnings,
        info,
        canPlace: blocked.length === 0,
        after: { cash: cashAfter, accountValue: accountAfter, positionPercent, cashPercent },
    };
}