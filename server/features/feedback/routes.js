import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = path.resolve(__dirname, '../../data/feedback.db');
const BIASES = ['bullish', 'bearish', 'neutral'];
const VERDICTS = ['agree', 'disagree'];

export function createFeedbackRouter() {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const db = new DatabaseSync(DB_FILE);
    db.exec(`CREATE TABLE IF NOT EXISTS signal_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        symbol TEXT NOT NULL,
        bias TEXT NOT NULL,
        verdict TEXT NOT NULL CHECK (verdict IN ('agree','disagree')),
        note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`);
    const insert = db.prepare('INSERT INTO signal_feedback (symbol, bias, verdict, note) VALUES (?, ?, ?, ?)');
    const recent = db.prepare('SELECT id, symbol, bias, verdict, note, created_at FROM signal_feedback ORDER BY id DESC LIMIT 100');
    const summary = db.prepare('SELECT bias, verdict, COUNT(*) AS n FROM signal_feedback GROUP BY bias, verdict');

    const router = express.Router();

    router.post('/', (req, res) => {
        const { symbol, bias, verdict, note } = req.body ?? {};
        if (typeof symbol !== 'string' || !/^[A-Za-z0-9&-]{1,20}$/.test(symbol)) return res.status(400).json({ error: 'Bad symbol.' });
        if (!BIASES.includes(bias)) return res.status(400).json({ error: 'Bad bias.' });
        if (!VERDICTS.includes(verdict)) return res.status(400).json({ error: 'Bad verdict.' });
        const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : null;
        const info = insert.run(symbol.toUpperCase(), bias, verdict, cleanNote || null);
        res.json({ ok: true, id: Number(info.lastInsertRowid) });
    });

    router.get('/', (req, res) => {
        res.json({ feedback: recent.all(), summary: summary.all() });
    });

    return router;
}