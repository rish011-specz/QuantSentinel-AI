// close-objective-4.mjs
// Updates ONLY the Objective 4 entries of PROJECT_PROGRESS.json, from evidence you pass in as flags.
//
// Run from the repo root:
//   node scripts\close-objective-4.mjs                      (dry run, console check still pending)
//   node scripts\close-objective-4.mjs --console-clean      (dry run, Console showed only the expected 422s)
//   node scripts\close-objective-4.mjs --console-clean --apply   (writes the file)
//
// --console-clean must be used ONLY if you really saw no red errors other than the expected 422 refusals.
// It touches: the "Compliant Execution" module, synopsis objective 4, testing.suites (adds the execution
// suite if missing) and developmentLog (one new entry). Nothing else. A backup is made before writing,
// and if the running backend rejects the new file, the backup is restored.

import fs from 'node:fs';
import path from 'node:path';

const APPLY = process.argv.includes('--apply');
const CLEAN = process.argv.includes('--console-clean');
const FILE = path.resolve('PROJECT_PROGRESS.json');
const API = 'http://localhost:3001';

if (!fs.existsSync(FILE)) {
    console.error(`Not found: ${FILE}\nRun this from the repo root.`);
    process.exit(1);
}

const raw = fs.readFileSync(FILE, 'utf8');
const hasBom = raw.charCodeAt(0) === 0xfeff;
const text = hasBom ? raw.slice(1) : raw;
const data = JSON.parse(text);
const indentMatch = text.match(/\n([ \t]+)"/);
const indent = indentMatch ? indentMatch[1] : 2;
const endsWithNewline = text.endsWith('\n');

function findAll(node, pred, out = [], trail = '$') {
    if (Array.isArray(node)) {
        node.forEach((v, i) => findAll(v, pred, out, `${trail}[${i}]`));
    } else if (node && typeof node === 'object') {
        if (pred(node)) out.push({ node, trail });
        for (const [k, v] of Object.entries(node)) findAll(v, pred, out, `${trail}.${k}`);
    }
    return out;
}

const short = (v) => {
    const s = typeof v === 'string' ? v : JSON.stringify(v);
    return s && s.length > 90 ? `${s.slice(0, 87)}...` : String(s);
};

const changes = [];
const setField = (obj, key, value, label) => {
    const before = obj[key];
    if (JSON.stringify(before) === JSON.stringify(value)) return;
    obj[key] = value;
    changes.push(`${label}.${key}: ${short(before)}  ->  ${short(value)}`);
};

// 1. Find the module and the objective row.
const hits = findAll(data, (o) => o && o.name === 'Compliant Execution' && o.gates && typeof o.gates === 'object');
if (hits.length !== 1) {
    console.error(`Expected exactly 1 "Compliant Execution" module with gates, found ${hits.length}. Nothing changed.`);
    process.exit(1);
}
const mod = hits[0].node;

const objectives = Array.isArray(data.synopsisObjectives) ? data.synopsisObjectives : [];
const obj4 = objectives.find((o) => Number(o.id) === 4);
if (!obj4) {
    console.error('Synopsis objective with id 4 not found. Nothing changed.');
    process.exit(1);
}

// 2. Module: evidence text, pending text and the browser gate.
const MARK = 'Browser UI check by the author on 2026-12-11';
const evidenceNote = CLEAN
    ? ` ${MARK} (manual check with screenshots in reports/, not an automated Chrome DOM run): kill switch Halt gave REJECTED with Kill switch FAIL, Resume gave PENDING, an EXECUTED practice fill was shown and the audit chain stayed intact; the browser Console showed only the expected 422 refusals. Practice broker only: live broker not built, not SEBI certified.`
    : ` ${MARK} (manual, screenshots in reports/): kill switch Halt gave REJECTED with Kill switch FAIL, Resume gave PENDING, an EXECUTED practice fill was shown. The Console check is still pending, so the browser gate stays open.`;

if (typeof mod.evidence === 'string' && !mod.evidence.includes(MARK)) {
    setField(mod, 'evidence', mod.evidence.trimEnd() + evidenceNote, 'module');
}
if (CLEAN) setField(mod.gates, 'browserVerified', true, 'module.gates');
setField(
    mod,
    'pending',
    CLEAN
        ? 'None for Objective 4. Known limitations: practice account only, no authentication on the API, not SEBI certified.'
        : 'Console check of the Execution page (excluding the expected 422 refusals).',
    'module'
);

// 3. Synopsis objective 4.
if (CLEAN) {
    setField(obj4, 'status', 'Verified Complete', 'objective4');
    setField(obj4, 'completionPct', 100, 'objective4');
    setField(
        obj4,
        'remainingWork',
        'None. Limitations: practice account only, no authentication, not SEBI certified, live broker not built.',
        'objective4'
    );
} else {
    setField(obj4, 'remainingWork', 'Browser Console check of the Execution page.', 'objective4');
}

// 4. Test suite entry (only if no execution suite is listed yet).
const suites = data.testing && Array.isArray(data.testing.suites) ? data.testing.suites : null;
if (suites && !suites.some((s) => /execution/i.test(String(s.name)))) {
    suites.push({ name: 'server/features/execution/test.js', area: 'Compliant Execution Gate', total: 9, passed: 9, failed: 0, skipped: 0 });
    changes.push('testing.suites: added server/features/execution/test.js (9 of 9)');
}

// 5. Development log entry (every field the Progress page reads).
const log = Array.isArray(data.developmentLog) ? data.developmentLog : null;
const FEATURE = 'Objective 4 close-out: Compliant Execution Gate verification';
if (log && !log.some((e) => e.feature === FEATURE)) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const entry = {
        timestamp: stamp,
        feature: FEATURE,
        description:
            'Author-run verification of the practice-broker execution gate: pre-trade controls, kill switch, stop-loss rules, confirm and cancel flow, and the hash-chained audit log. Evidence is in reports/OBJECTIVE_4_FINAL_VERIFICATION.md. No live broker; not SEBI certified.',
        testResults: CLEAN
            ? 'PASSED: execution tests 9/9, npm run build, API and browser UI checks, audit chain ok'
            : 'PASSED (browser Console check pending): execution tests 9/9, npm run build, API checks, audit chain ok',
        testsPerformed:
            'node server/features/execution/test.js; npm run build; HTTP dry-runs of status, kill switch, propose, confirm, cancel and audit verify; manual Execution page walkthrough with screenshots',
        filesModified: ['PROJECT_PROGRESS.json', 'reports/OBJECTIVE_4_FINAL_VERIFICATION.md'],
    };
    const newestFirst = log.length > 1 && String(log[0].timestamp) > String(log[log.length - 1].timestamp);
    if (newestFirst) log.unshift(entry);
    else log.push(entry);
    changes.push(`developmentLog: added "${FEATURE}" (${newestFirst ? 'at the top' : 'at the end'})`);
}

// 6. Report the plan.
console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY RUN (nothing is written)'}  |  console clean: ${CLEAN}`);
console.log(`Module found at ${hits[0].trail}`);
console.log(`Module keys: ${Object.keys(mod).join(', ')}`);
if (changes.length === 0) console.log('\nNo changes needed.');
else {
    console.log('\nPlanned changes:');
    for (const c of changes) console.log(` - ${c}`);
}

const related = (Array.isArray(data.remainingWork) ? data.remainingWork : []).filter((r) =>
    /execut|objective 4|kill switch/i.test(JSON.stringify(r))
);
if (related.length) {
    console.log('\nremainingWork items that mention execution (NOT changed by this script, review them):');
    for (const r of related) console.log(` - ${r.id ?? '?'} [${r.priority ?? '?'}] ${r.title ?? ''}`);
}

if (!APPLY) {
    console.log('\nDry run only. Add --apply to write the file.');
    process.exit(0);
}
if (changes.length === 0) process.exit(0);

// 7. Back up, write, validate, check through the running backend.
const backup = `${FILE}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
fs.copyFileSync(FILE, backup);
const out = JSON.stringify(data, null, indent) + (endsWithNewline ? '\n' : '');
fs.writeFileSync(FILE, (hasBom ? '\uFEFF' : '') + out, 'utf8');
JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, ''));
console.log(`\nWritten. Backup: ${backup}`);

let res;
try {
    res = await fetch(`${API}/api/progress`, { cache: 'no-store' });
} catch {
    console.log('Backend is not running, so the result could not be checked. Start it (node server/index.js) and open the Project Progress page.');
    process.exit(0);
}
const body = await res.json().catch(() => ({}));
if (!res.ok) {
    fs.copyFileSync(backup, FILE);
    console.error(`The backend rejected the updated file (${body.error || res.status}). Backup restored.`);
    process.exit(1);
}

const c = body.computed || {};
const m = (c.modules || []).find((x) => x.name === 'Compliant Execution');
const o4 = (body.synopsisObjectives || []).find((o) => Number(o.id) === 4);
console.log('\nWhat the Progress API now reports:');
console.log(` overall ${c.overallPct}%  |  synopsis verified ${c.synopsis?.verified}/${c.synopsis?.total}`);
if (m) console.log(` module: ${m.status}, ${m.completionPct}%, gates ${m.gatesMet}/${m.gatesTotal}`);
if (o4) console.log(` objective 4: ${o4.status}, ${o4.completionPct}%`);
if (m && m.status === 'Verified Complete') {
    console.log('\nNOTE: ProgressPage.jsx has a fixed sentence saying no UI module is Verified Complete. It is now untrue and needs the one-line fix.');
}
