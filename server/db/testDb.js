// server/db/testDb.js
// A simple check that the database and tables were created.
// It does NOT add any investments.

import db, { dbPath } from './database.js';

const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all();

console.log('Database file:', dbPath);
console.log('Tables found:', tables.map((t) => t.name).join(', '));

const stockCount = db.prepare('SELECT COUNT(*) AS count FROM stocks').get().count;
const txCount = db.prepare('SELECT COUNT(*) AS count FROM transactions').get().count;
console.log('Stocks stored:', stockCount);
console.log('Transactions stored:', txCount);