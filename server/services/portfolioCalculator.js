// server/services/portfolioCalculator.js
// Weighted-average cost basis calculations for ONE stock.
//
// Rules:
//  - BUY:  total cost += quantity * price + fees   (buy fees become part of your cost)
//  - Average price = total cost / shares held
//  - SELL: cost of shares sold = average price * quantity sold
//          realized P&L += (quantity * price - fees) - cost of shares sold
//          the average price of the remaining shares does not change
//  - Selling more shares than currently held is an error.
//  - Transactions are processed in date order (trade_date as YYYY-MM-DD), then by id.

const EPSILON = 1e-9;

function roundTo(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round((value + Number.EPSILON) * factor) / factor;
}

function sortTransactions(transactions) {
    return [...transactions].sort((a, b) => {
        if (a.trade_date < b.trade_date) return -1;
        if (a.trade_date > b.trade_date) return 1;
        return (a.id ?? 0) - (b.id ?? 0);
    });
}

function validateTransaction(tx) {
    if (tx.type !== 'BUY' && tx.type !== 'SELL') {
        throw new Error(`Invalid transaction type: ${tx.type}. Use BUY or SELL.`);
    }
    if (!Number.isFinite(tx.quantity) || tx.quantity <= 0) {
        throw new Error('Quantity must be a number greater than 0.');
    }
    if (!Number.isFinite(tx.price) || tx.price < 0) {
        throw new Error('Price must be a number that is 0 or more.');
    }
    const fees = tx.fees ?? 0;
    if (!Number.isFinite(fees) || fees < 0) {
        throw new Error('Fees must be a number that is 0 or more.');
    }
    if (typeof tx.trade_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tx.trade_date)) {
        throw new Error('Trade date must be in the format YYYY-MM-DD.');
    }
}

// Returns { quantity, totalCost, avgPrice, realizedPnl } for one stock.
export function calculatePosition(transactions) {
    let quantity = 0;
    let totalCost = 0;
    let realizedPnl = 0;

    for (const tx of sortTransactions(transactions)) {
        validateTransaction(tx);
        const fees = tx.fees ?? 0;

        if (tx.type === 'BUY') {
            totalCost += tx.quantity * tx.price + fees;
            quantity += tx.quantity;
        } else {
            if (tx.quantity > quantity + EPSILON) {
                throw new Error(
                    `Cannot sell ${tx.quantity} shares on ${tx.trade_date}: only ${roundTo(quantity, 6)} held at that date.`
                );
            }
            const averagePrice = totalCost / quantity;
            const costOfSharesSold = averagePrice * tx.quantity;
            const proceeds = tx.quantity * tx.price - fees;

            realizedPnl += proceeds - costOfSharesSold;
            totalCost -= costOfSharesSold;
            quantity -= tx.quantity;

            if (quantity < EPSILON) {
                quantity = 0;
                totalCost = 0;
            }
        }
    }

    return {
        quantity: roundTo(quantity, 6),
        totalCost: roundTo(totalCost, 2),
        avgPrice: quantity > 0 ? roundTo(totalCost / quantity, 4) : 0,
        realizedPnl: roundTo(realizedPnl, 2),
    };
}

// Returns { currentValue, unrealizedPnl, returnPercent }, or null if no valid current price is known.
export function calculateUnrealized(position, currentPrice) {
    if (!Number.isFinite(currentPrice) || currentPrice < 0) {
        return null;
    }
    const currentValue = position.quantity * currentPrice;
    const unrealizedPnl = currentValue - position.totalCost;
    return {
        currentValue: roundTo(currentValue, 2),
        unrealizedPnl: roundTo(unrealizedPnl, 2),
        returnPercent: position.totalCost > 0 ? roundTo((unrealizedPnl / position.totalCost) * 100, 2) : null,
    };
}