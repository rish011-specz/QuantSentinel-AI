// server/features/assistant/store.js
// Local storage (SQLite, on this computer only) for the investor profile and Quanty's chat memory.
// No bank, broker, PAN, Aadhaar or card fields exist. Sensitive-looking text is masked before it is saved or sent.

export class ValidationError extends Error { }

export const EXPERIENCE = ['beginner', 'intermediate', 'experienced'];
export const RISK = ['low', 'medium', 'high'];
const MAX_MESSAGES = 200;

export function initAssistantTables(db) {
    db.exec(`
    CREATE TABLE IF NOT EXISTS investor_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      display_name TEXT NOT NULL,
      email TEXT,
      experience TEXT NOT NULL,
      risk_tolerance TEXT NOT NULL,
      horizon_years REAL,
      monthly_investable REAL,
      goals TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

const SECRET_PATTERNS = [
    [/\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi, '[PAN hidden]'],
    [/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, '[IFSC hidden]'],
    [/\b(?:otp|cvv|cvc|pin)\b\s*(?:is|:|=)?\s*\d{3,8}\b/gi, '[secret hidden]'],
    [/\bpassword\b\s*(?:is|:|=)\s*\S+/gi, '[secret hidden]'],
    [/\b(?:\d[ -]?){11,18}\d\b/g, '[number hidden]'],
];

// Masks things that look like PAN, IFSC, OTP/PIN, passwords and long card/account/Aadhaar numbers.
export function redactSensitive(text) {
    let out = String(text ?? '');
    for (const [pattern, label] of SECRET_PATTERNS) out = out.replace(pattern, label);
    return out;
}

function optionalNumber(value, label, { min, max, minExclusive = false } = {}) {
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    if (!Number.isFinite(number)) throw new ValidationError(`${label} must be a number.`);
    if (min !== undefined && (minExclusive ? number <= min : number < min)) {
        throw new ValidationError(minExclusive ? `${label} must be greater than ${min}.` : `${label} must be ${min} or more.`);
    }
    if (max !== undefined && number > max) throw new ValidationError(`${label} must be ${max} or less.`);
    return number;
}

export function validateProfile(input) {
    const source = input ?? {};
    const displayName = typeof source.displayName === 'string' ? source.displayName.trim() : '';
    if (!displayName) throw new ValidationError('Enter your name.');
    if (displayName.length > 60) throw new ValidationError('Name must be 60 characters or fewer.');

    const emailText = typeof source.email === 'string' ? source.email.trim() : '';
    if (emailText && (emailText.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailText))) {
        throw new ValidationError('Enter a valid email address or leave it empty.');
    }

    if (!EXPERIENCE.includes(source.experience)) throw new ValidationError('Choose your experience level.');
    if (!RISK.includes(source.riskTolerance)) throw new ValidationError('Choose your risk tolerance.');

    const goalsText = typeof source.goals === 'string' ? source.goals.trim() : '';
    if (goalsText.length > 500) throw new ValidationError('Goals must be 500 characters or fewer.');

    return {
        displayName,
        email: emailText || null,
        experience: source.experience,
        riskTolerance: source.riskTolerance,
        horizonYears: optionalNumber(source.horizonYears, 'Investment horizon', { min: 0, minExclusive: true, max: 60 }),
        monthlyInvestable: optionalNumber(source.monthlyInvestable, 'Monthly amount', { min: 0, max: 1e9 }),
        goals: goalsText ? redactSensitive(goalsText) : null,
    };
}

export function getProfile(db) {
    const row = db.prepare('SELECT * FROM investor_profile WHERE id = 1').get();
    if (!row) return null;
    return {
        displayName: row.display_name,
        email: row.email,
        experience: row.experience,
        riskTolerance: row.risk_tolerance,
        horizonYears: row.horizon_years,
        monthlyInvestable: row.monthly_investable,
        goals: row.goals,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

export function saveProfile(db, input, now = Date.now()) {
    const p = validateProfile(input);
    const stamp = new Date(now).toISOString();
    db.prepare(
        `INSERT INTO investor_profile
       (id, display_name, email, experience, risk_tolerance, horizon_years, monthly_investable, goals, created_at, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       display_name = excluded.display_name,
       email = excluded.email,
       experience = excluded.experience,
       risk_tolerance = excluded.risk_tolerance,
       horizon_years = excluded.horizon_years,
       monthly_investable = excluded.monthly_investable,
       goals = excluded.goals,
       updated_at = excluded.updated_at`
    ).run(p.displayName, p.email, p.experience, p.riskTolerance, p.horizonYears, p.monthlyInvestable, p.goals, stamp, stamp);
    return getProfile(db);
}

export function deleteProfile(db) {
    db.prepare('DELETE FROM investor_profile WHERE id = 1').run();
}

export function addMessage(db, role, content) {
    if (role !== 'user' && role !== 'assistant') throw new Error('Role must be user or assistant.');
    const clean = redactSensitive(content).slice(0, 8000);
    db.prepare('INSERT INTO chat_messages (role, content) VALUES (?, ?)').run(role, clean);
    db.prepare('DELETE FROM chat_messages WHERE id <= (SELECT MAX(id) FROM chat_messages) - ?').run(MAX_MESSAGES);
}

// Oldest first, ready to be used as conversation turns.
export function getRecentMessages(db, limit = 12) {
    return db
        .prepare('SELECT role, content FROM chat_messages ORDER BY id DESC LIMIT ?')
        .all(limit)
        .reverse()
        .map((row) => ({ role: row.role, content: row.content }));
}

export function getMessages(db, limit = 50) {
    return db
        .prepare('SELECT id, role, content, created_at FROM chat_messages ORDER BY id DESC LIMIT ?')
        .all(limit)
        .reverse()
        .map((row) => ({ id: row.id, role: row.role, content: row.content, createdAt: row.created_at }));
}

export function countMessages(db) {
    return Number(db.prepare('SELECT COUNT(*) AS count FROM chat_messages').get().count);
}

export function clearMessages(db) {
    db.prepare('DELETE FROM chat_messages').run();
}