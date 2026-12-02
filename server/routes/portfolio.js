// server/routes/portfolio.js
// Portfolio API: transactions, holdings, manual prices, stock edit and remove.
// All money maths comes from server/services/portfolioCalculator.js (weighted-average cost).

import { Router } from 'express';
import db from '../db/database.js';
import { calculatePosition, calculateUnrealized } from '../services/portfolioCalculator.js';

const router = Router();

class ValidationError extends Error { }

function isValidDate(text) {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const parsed = new Date(`${text}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text;
}

function cleanText(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
}

// NEW
function parseStockId(value) {
    const stockId = Number(value);
    if (!Number.isInteger(stockId) || stockId <= 0) {
        throw new ValidationError('Stock id must be a positive whole number.');
    }
    return stockId;
}

function parseTransactionInput(body) {
    const symbol = cleanText(body.symbol)?.toUpperCase();
    if (!symbol || !/^[A-Z0-9&-]{1,20}$/.test(symbol)) {
        throw new ValidationError('Symbol is required (letters and numbers, up to 20 characters).');
    }

    const exchange = cleanText(body.exchange)?.toUpperCase();
    if (exchange !== 'NSE' && exchange !== 'BSE') {
        throw new ValidationError('Exchange must be NSE or BSE.');
    }

    const type = cleanText(body.type)?.toUpperCase();
    if (type !== 'BUY' && type !== 'SELL') {
        throw new ValidationError('Type must be BUY or SELL.');
    }

    const quantity = Number(body.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new ValidationError('Quantity must be a number greater than 0.');
    }

    const price = Number(body.price);
    if (body.price === null || body.price === '' || !Number.isFinite(price) || price <= 0) {
        throw new ValidationError('Price must be a number greater than 0.');
    }

    const noFees = body.fees === undefined || body.fees === null || body.fees === '';
    const fees = noFees ? 0 : Number(body.fees);
    if (!Number.isFinite(fees) || fees < 0) {
        throw new ValidationError('Fees must be a number that is 0 or more.');
    }

    const tradeDate = cleanText(body.trade_date);
    if (!isValidDate(tradeDate)) {
        throw new ValidationError('Trade date must be a real date in the format YYYY-MM-DD.');
    }

    return {
        symbol,
        exchange,
        type,
        quantity,
        price,
        fees,
        tradeDate,
        companyName: cleanText(body.company_name),
        sector: cleanText(body.sector),
        notes: cleanText(body.notes),
    };
}

function getTransactionsForStock(stockId) {
    return db
        .prepare('SELECT id, type, quantity, price, fees, trade_date FROM transactions WHERE stock_id = ?')
        .all(stockId);
}

function sendError(res, error, fallbackMessage) {
    if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message });
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({ error: fallbackMessage });
}

// POST /api/portfolio/transactions
router.post('/transactions', (req, res) => {
    try {
        const input = parseTransactionInput(req.body ?? {});

        let stock = db
            .prepare('SELECT * FROM stocks WHERE symbol = ? AND exchange = ?')
            .get(input.symbol, input.exchange);

        if (!stock && input.type === 'SELL') {
            throw new ValidationError('You cannot sell a stock you do not hold.');
        }
        if (!stock && !input.companyName) {
            throw new ValidationError('Company name is required when adding a new stock.');
        }

        // Dry run with the calculator BEFORE saving anything (blocks overselling).
        const existing = stock ? getTransactionsForStock(stock.id) : [];
        try {
            calculatePosition([
                ...existing,
                {
                    id: Number.MAX_SAFE_INTEGER,
                    type: input.type,
                    quantity: input.quantity,
                    price: input.price,
                    fees: input.fees,
                    trade_date: input.tradeDate,
                },
            ]);
        } catch (calcError) {
            throw new ValidationError(calcError.message);
        }

        let stockId;
        let transactionId;
        db.exec('BEGIN');
        try {
            if (stock) {
                stockId = stock.id;
            } else {
                const stockResult = db
                    .prepare('INSERT INTO stocks (symbol, exchange, company_name, sector) VALUES (?, ?, ?, ?)')
                    .run(input.symbol, input.exchange, input.companyName, input.sector);
                stockId = Number(stockResult.lastInsertRowid);
            }

            const txResult = db
                .prepare(
                    'INSERT INTO transactions (stock_id, type, quantity, price, fees, trade_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)'
                )
                .run(stockId, input.type, input.quantity, input.price, input.fees, input.tradeDate, input.notes);
            transactionId = Number(txResult.lastInsertRowid);

            db.exec('COMMIT');
        } catch (dbError) {
            db.exec('ROLLBACK');
            throw dbError;
        }

        const position = calculatePosition(getTransactionsForStock(stockId));
        return res.status(201).json({
            message: `${input.type} recorded.`,
            stockId,
            transactionId,
            position,
        });
    } catch (error) {
        return sendError(res, error, 'Could not save the transaction.');
    }
});

// GET /api/portfolio/transactions  (optional: ?symbol=TCS)
router.get('/transactions', (req, res) => {
    try {
        const symbol = cleanText(req.query.symbol)?.toUpperCase();
        const sql = `
      SELECT t.id, t.type, t.quantity, t.price, t.fees, t.trade_date, t.notes, t.created_at,
             s.id AS stock_id, s.symbol, s.exchange, s.company_name
      FROM transactions t
      JOIN stocks s ON s.id = t.stock_id
      ${symbol ? 'WHERE s.symbol = ?' : ''}
      ORDER BY t.trade_date DESC, t.id DESC
    `;
        const rows = symbol ? db.prepare(sql).all(symbol) : db.prepare(sql).all();
        return res.json({ transactions: rows });
    } catch (error) {
        return sendError(res, error, 'Could not load transactions.');
    }
});

// GET /api/portfolio/holdings
router.get('/holdings', (req, res) => {
    try {
        const stocks = db.prepare('SELECT * FROM stocks ORDER BY symbol').all();
        const holdings = [];
        let totalRealizedPnl = 0;

        for (const stock of stocks) {
            const position = calculatePosition(getTransactionsForStock(stock.id));
            totalRealizedPnl += position.realizedPnl;

            if (position.quantity <= 0) continue; // fully sold: kept in history, not shown as a holding

            const unrealized = calculateUnrealized(position, stock.current_price);
            holdings.push({
                stockId: stock.id,
                symbol: stock.symbol,
                exchange: stock.exchange,
                companyName: stock.company_name,
                sector: stock.sector ?? 'Unclassified',
                quantity: position.quantity,
                avgPrice: position.avgPrice,
                investedValue: position.totalCost,
                realizedPnl: position.realizedPnl,
                currentPrice: stock.current_price,
                priceSource: stock.price_source,
                priceUpdatedAt: stock.price_updated_at,
                currentValue: unrealized ? unrealized.currentValue : null,
                unrealizedPnl: unrealized ? unrealized.unrealizedPnl : null,
                returnPercent: unrealized ? unrealized.returnPercent : null,
            });
        }

        return res.json({
            holdings,
            summary: {
                holdingsCount: holdings.length,
                totalRealizedPnl: Math.round((totalRealizedPnl + Number.EPSILON) * 100) / 100,
            },
        });
    } catch (error) {
        return sendError(res, error, 'Could not load holdings.');
    }
});

// PATCH /api/portfolio/stocks/:id/price   body: { "price": 123.45 }
router.patch('/stocks/:id/price', (req, res) => {
    try {
        const stockId = Number(req.params.id);
        if (!Number.isInteger(stockId) || stockId <= 0) {
            throw new ValidationError('Stock id must be a positive whole number.');
        }

        const body = req.body ?? {};
        const price = Number(body.price);
        if (body.price === null || body.price === '' || !Number.isFinite(price) || price <= 0) {
            throw new ValidationError('Price must be a number greater than 0.');
        }

        const result = db
            .prepare('UPDATE stocks SET current_price = ?, price_source = ?, price_updated_at = ? WHERE id = ?')
            .run(price, 'manual', new Date().toISOString(), stockId);

        if (result.changes === 0) {
            return res.status(404).json({ error: 'Stock not found.' });
        }
        return res.json({ message: 'Price updated (manual).', stockId, price });
    } catch (error) {
        return sendError(res, error, 'Could not update the price.');
    }
});

// NEW
// PATCH /api/portfolio/stocks/:id   body: { "company_name": "...", "sector": "..." }
// Only the company name and sector can change. Symbol, exchange and transactions are never edited.
router.patch('/stocks/:id', (req, res) => {
    try {
        const stockId = parseStockId(req.params.id);
        const body = req.body ?? {};
        const hasName = body.company_name !== undefined;
        const hasSector = body.sector !== undefined;

        if (!hasName && !hasSector) {
            throw new ValidationError('Nothing to update. Send company_name and/or sector.');
        }

        const stock = db.prepare('SELECT * FROM stocks WHERE id = ?').get(stockId);
        if (!stock) {
            return res.status(404).json({ error: 'Stock not found.' });
        }

        let companyName = stock.company_name;
        let sector = stock.sector;

        if (hasName) {
            const name = cleanText(body.company_name);
            if (!name) throw new ValidationError('Company name cannot be empty.');
            if (name.length > 100) throw new ValidationError('Company name is too long (maximum 100 characters).');
            companyName = name;
        }

        if (hasSector) {
            const text = cleanText(body.sector); // an empty sector clears it (shown as Unclassified)
            if (text && text.length > 60) throw new ValidationError('Sector is too long (maximum 60 characters).');
            sector = text;
        }

        db.prepare('UPDATE stocks SET company_name = ?, sector = ? WHERE id = ?').run(companyName, sector, stockId);
        return res.json({ message: 'Stock details updated.', stockId, companyName, sector });
    } catch (error) {
        return sendError(res, error, 'Could not update the stock.');
    }
});

// NEW
// DELETE /api/portfolio/stocks/:id   body: { "confirm_symbol": "TCS" }
// PERMANENTLY deletes the stock and ALL of its transactions. The exact symbol must be sent to confirm.
router.delete('/stocks/:id', (req, res) => {
    try {
        const stockId = parseStockId(req.params.id);

        const stock = db.prepare('SELECT * FROM stocks WHERE id = ?').get(stockId);
        if (!stock) {
            return res.status(404).json({ error: 'Stock not found.' });
        }

        const confirmSymbol = cleanText((req.body ?? {}).confirm_symbol)?.toUpperCase();
        if (confirmSymbol !== stock.symbol) {
            throw new ValidationError(`To remove ${stock.symbol}, send confirm_symbol with the exact symbol.`);
        }

        let deletedTransactions;
        db.exec('BEGIN');
        try {
            deletedTransactions = Number(
                db.prepare('DELETE FROM transactions WHERE stock_id = ?').run(stockId).changes
            );
            db.prepare('DELETE FROM stocks WHERE id = ?').run(stockId);
            db.exec('COMMIT');
        } catch (dbError) {
            db.exec('ROLLBACK');
            throw dbError;
        }

        return res.json({
            message: `${stock.symbol} and its ${deletedTransactions} transaction(s) were permanently removed.`,
            stockId,
            symbol: stock.symbol,
            deletedTransactions,
        });
    } catch (error) {
        return sendError(res, error, 'Could not remove the stock.');
    }
});

export default router;