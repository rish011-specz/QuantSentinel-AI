// server/features/paper/store.js
// Storage for the PRACTICE account. All money here is simulated.

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export function initPaperTables(db) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS paper_account (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      bank_balance REAL NOT NULL,
      broker_cash REAL NOT NULL,
      starting_total REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS paper_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      symbol TEXT NOT NULL,
      exchange TEXT NOT NULL DEFAULT 'NSE',
      side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      price REAL NOT NULL CHECK (price > 0),
      charges REAL NOT NULL DEFAULT 0,
      price_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

export function getAccount(db) {
    const row = db.prepare('SELECT * FROM paper_account WHERE id = 1').get();
    if (!row) return null;
    return {
        bankBalance: row.bank_balance,
        brokerCash: row.broker_cash,
        startingTotal: row.starting_total,
        createdAt: row.created_at,
    };
}

// Creates a fresh practice account. Any earlier practice account and its orders are removed.
export function createAccount(db, startingBank, now = Date.now()) {
    db.exec('BEGIN');
    try {
        db.exec('DELETE FROM paper_orders');
        db.exec('DELETE FROM paper_account');
        db.prepare(
            'INSERT INTO paper_account (id, bank_balance, broker_cash, starting_total, created_at) VALUES (1, ?, 0, ?, ?)'
        ).run(round2(startingBank), round2(startingBank), new Date(now).toISOString());
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
    return getAccount(db);
}

export function setBalances(db, { bankBalance, brokerCash }) {
    db.prepare('UPDATE paper_account SET bank_balance = ?, broker_cash = ? WHERE id = 1').run(
        round2(bankBalance),
        round2(brokerCash)
    );
}

function toOrder(row) {
    return {
        id: row.id,
        symbol: row.symbol,
        exchange: row.exchange,
        side: row.side,
        quantity: row.quantity,
        price: row.price,
        charges: row.charges,
        priceDate: row.price_date,
        createdAt: row.created_at,
    };
}

export function executeOrder(db, order, newBrokerCash, now = Date.now()) {
    let id;
    db.exec('BEGIN');
    try {
        const result = db
            .prepare(
                'INSERT INTO paper_orders (symbol, exchange, side, quantity, price, charges, price_date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            )
            .run(
                order.symbol,
                order.exchange ?? 'NSE',
                order.side,
                order.quantity,
                order.price,
                order.charges,
                order.priceDate,
                new Date(now).toISOString()
            );
        id = Number(result.lastInsertRowid);
        db.prepare('UPDATE paper_account SET broker_cash = ? WHERE id = 1').run(round2(newBrokerCash));
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
    return { id, ...order };
}

export function allOrdersAsc(db) {
    return db.prepare('SELECT * FROM paper_orders ORDER BY id').all().map(toOrder);
}

export function listOrders(db, limit = 100) {
    return db.prepare('SELECT * FROM paper_orders ORDER BY id DESC LIMIT ?').all(limit).map(toOrder);
}