// server/services/portfolioContext.js
// Builds a factual summary of the portfolio for Quanty, goals and alerts.
// Uses only recorded transactions and manually entered prices. Nothing is invented.

import { calculatePosition, calculateUnrealized } from './portfolioCalculator.js';

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function inr(value) {
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function signedInr(value) {
    return value > 0 ? `+${inr(value)}` : inr(value);
}

function weights(items, valueOf, labelOf, total) {
    const map = new Map();
    for (const item of items) {
        const label = labelOf(item);
        map.set(label, (map.get(label) ?? 0) + valueOf(item));
    }
    return [...map.entries()]
        .map(([name, value]) => ({ name, percent: round2((value / total) * 100) }))
        .sort((a, b) => b.percent - a.percent);
}

export function buildPortfolioContext(db) {
    const stocks = db.prepare('SELECT * FROM stocks ORDER BY symbol').all();
    const txStatement = db.prepare(
        'SELECT id, type, quantity, price, fees, trade_date FROM transactions WHERE stock_id = ?'
    );

    const holdings = [];
    let realizedPnl = 0;
    let transactionCount = 0;

    for (const stock of stocks) {
        const transactions = txStatement.all(stock.id);
        transactionCount += transactions.length;
        const position = calculatePosition(transactions);
        realizedPnl += position.realizedPnl;
        if (position.quantity <= 0) continue; // fully sold: counted in realized P&L only

        const unrealized = calculateUnrealized(position, stock.current_price);
        holdings.push({
            symbol: stock.symbol,
            exchange: stock.exchange,
            companyName: stock.company_name,
            sector: stock.sector || 'Unclassified',
            quantity: position.quantity,
            avgPrice: position.avgPrice,
            investedValue: position.totalCost,
            currentPrice: stock.current_price,
            priceSource: stock.price_source,
            priceUpdatedAt: stock.price_updated_at,
            currentValue: unrealized ? unrealized.currentValue : null,
            unrealizedPnl: unrealized ? unrealized.unrealizedPnl : null,
            returnPercent: unrealized ? unrealized.returnPercent : null,
        });
    }

    const priced = holdings.filter((holding) => holding.currentValue !== null);
    const pricedInvested = priced.reduce((sum, holding) => sum + holding.investedValue, 0);
    const pricedUnrealized = priced.reduce((sum, holding) => sum + holding.unrealizedPnl, 0);
    const allPriced = holdings.length > 0 && priced.length === holdings.length;

    const valueOf = (holding) => (allPriced ? holding.currentValue : holding.investedValue);
    const total = holdings.reduce((sum, holding) => sum + valueOf(holding), 0);

    let highestProfit = null;
    let biggestLoss = null;
    for (const holding of priced) {
        if (holding.unrealizedPnl > 0 && (!highestProfit || holding.unrealizedPnl > highestProfit.unrealizedPnl)) {
            highestProfit = holding;
        }
        if (holding.unrealizedPnl < 0 && (!biggestLoss || holding.unrealizedPnl < biggestLoss.unrealizedPnl)) {
            biggestLoss = holding;
        }
    }

    return {
        asOf: new Date().toISOString(),
        hasHoldings: holdings.length > 0,
        transactionCount,
        totals: {
            holdingsCount: holdings.length,
            investedValue: round2(holdings.reduce((sum, holding) => sum + holding.investedValue, 0)),
            currentValue: priced.length > 0 ? round2(priced.reduce((sum, holding) => sum + holding.currentValue, 0)) : null,
            unrealizedPnl: priced.length > 0 ? round2(pricedUnrealized) : null,
            unrealizedPercent: priced.length > 0 && pricedInvested > 0 ? round2((pricedUnrealized / pricedInvested) * 100) : null,
            realizedPnl: round2(realizedPnl),
            pricedCount: priced.length,
            unpricedCount: holdings.length - priced.length,
            allPriced,
        },
        allocation:
            total > 0
                ? {
                    basis: allPriced ? 'current value' : 'invested cost',
                    byStock: weights(holdings, valueOf, (holding) => `${holding.symbol} (${holding.exchange})`, total),
                    bySector: weights(holdings, valueOf, (holding) => holding.sector, total),
                }
                : null,
        highestProfit,
        biggestLoss,
        holdings,
    };
}

export function formatPortfolioContext(context) {
    const lines = [];
    lines.push("USER'S PORTFOLIO DATA (recorded by the user in QuantSentinel-AI)");
    lines.push(`Data read at: ${context.asOf}`);

    if (!context.hasHoldings && context.transactionCount === 0) {
        lines.push('The portfolio is empty. The user has not recorded any investments yet.');
    } else {
        const t = context.totals;
        lines.push('');
        lines.push('TOTALS');
        lines.push(`- Number of current holdings: ${t.holdingsCount}`);
        lines.push(`- Total invested (cost of shares currently held): ${inr(t.investedValue)}`);
        lines.push(
            t.currentValue === null
                ? '- Current value: UNKNOWN (no holding has a current price)'
                : `- Current value${t.allPriced ? '' : ` (only the ${t.pricedCount} holding(s) that have a price)`}: ${inr(t.currentValue)}`
        );
        lines.push(
            t.unrealizedPnl === null
                ? '- Unrealized P&L: UNKNOWN (no current prices)'
                : `- Unrealized P&L${t.allPriced ? '' : ' (priced holdings only)'}: ${signedInr(t.unrealizedPnl)}${t.unrealizedPercent === null ? '' : ` (${t.unrealizedPercent}%)`}`
        );
        lines.push(`- Realized P&L (profit or loss from completed sales, after charges): ${signedInr(t.realizedPnl)}`);
        if (t.unpricedCount > 0) {
            lines.push(`- ${t.unpricedCount} holding(s) have no current price, so their value and P&L are unknown.`);
        }

        lines.push('');
        lines.push('HOLDINGS (cost basis is weighted-average cost, buying charges included)');
        for (const h of context.holdings) {
            let line = `- ${h.symbol} (${h.exchange}) ${h.companyName}: ${h.quantity} shares, average buy price ${inr(h.avgPrice)}, invested ${inr(h.investedValue)}, sector ${h.sector}.`;
            if (h.currentPrice === null) {
                line += ' No current price entered, so current value and unrealized P&L are unknown.';
            } else {
                line += ` Current price ${inr(h.currentPrice)} (${h.priceSource}, entered ${h.priceUpdatedAt}). Current value ${inr(h.currentValue)}, unrealized P&L ${signedInr(h.unrealizedPnl)} (${h.returnPercent}%).`;
            }
            lines.push(line);
        }

        if (context.allocation) {
            lines.push('');
            lines.push(`ALLOCATION (percent of portfolio by ${context.allocation.basis})`);
            lines.push(`- By stock: ${context.allocation.byStock.map((s) => `${s.name} ${s.percent}%`).join(', ')}`);
            lines.push(`- By sector: ${context.allocation.bySector.map((s) => `${s.name} ${s.percent}%`).join(', ')}`);
        }

        lines.push('');
        lines.push('BEST AND WORST (unrealized P&L, only holdings that have a price)');
        lines.push(
            context.highestProfit
                ? `- Highest profit: ${context.highestProfit.symbol} ${signedInr(context.highestProfit.unrealizedPnl)}`
                : '- Highest profit: none (no priced holding is in profit)'
        );
        lines.push(
            context.biggestLoss
                ? `- Biggest loss: ${context.biggestLoss.symbol} ${signedInr(context.biggestLoss.unrealizedPnl)}`
                : '- Biggest loss: none (no priced holding is at a loss)'
        );
    }

    lines.push('');
    lines.push('DATA LIMITATIONS (always respect these)');
    lines.push('- Prices are typed in by the user (manual) and may be out of date. They are not live market prices.');
    lines.push('- NOT AVAILABLE: price history, daily or recent performance, volatility, drawdown, Sharpe ratio, beta, and NIFTY 50 data. Do not state or estimate any of these. If asked to compare with NIFTY 50 or explain recent performance, say this data is not available in the app.');
    lines.push('- Cash balance and available cash are not tracked.');
    lines.push('- Never invent prices, returns or financial events. Never guarantee returns.');
    lines.push('- Everything you say is educational information, not investment advice.');

    return lines.join('\n');
}