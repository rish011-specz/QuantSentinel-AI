// server/features/backtest/v2/run.js
// Real-data experiment. From the project folder:
//   node server/features/backtest/v2/run.js
//   node server/features/backtest/v2/run.js --symbols=RELIANCE,TCS,INFY --years=8
// Options: --years=8  --testYears=2  --valYears=2  --risk=0.02  --refresh  --out=backtest-v2
// Candle data is cached in backtest-cache/ so a re-run gives identical numbers (reproducible).

import fs from 'node:fs';
import crypto from 'node:crypto';
import { shiftDays, todayIst } from '../../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../../marketdata/upstoxHistory.js';
import { computeSignal } from '../../signals/rules.js';
import { runExperiment, toDashboardJson, toSeriesJson, DEFAULT_CFG } from './pipeline.js';
import { buildMarkdown, buildHtml } from './report.js';

const ORIGINAL_10 = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];
const UNIVERSE = [...ORIGINAL_10,
    'KOTAKBANK', 'AXISBANK', 'ASIANPAINT', 'MARUTI', 'SUNPHARMA', 'TITAN', 'ULTRACEMCO', 'NESTLEIND', 'WIPRO', 'HCLTECH',
    'BAJFINANCE', 'NTPC', 'POWERGRID', 'ONGC', 'TATASTEEL', 'COALINDIA', 'TECHM', 'ADANIPORTS', 'JSWSTEEL', 'DRREDDY'];

const arg = (name, dflt) => {
    const a = process.argv.find((x) => x.startsWith(`--${name}=`));
    return a ? a.split('=')[1] : dflt;
};
const years = Math.min(Math.max(Number(arg('years', 8)), 4), 12);
const testYears = Number(arg('testYears', 2));
const valYears = Number(arg('valYears', 2));
const risk = arg('risk', null);
const outBase = arg('out', 'backtest-v2');
const refresh = process.argv.includes('--refresh');
const symbols = (arg('symbols', '') ? arg('symbols', '').split(',') : UNIVERSE).map((s) => s.trim().toUpperCase());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const today = todayIst();
fs.mkdirSync('backtest-cache', { recursive: true });

// Upstox returns limited ranges per request, so fetch in 4-year chunks and merge.
async function fetchLong(key, fromDate, toDate) {
    const byDate = new Map();
    let to = toDate;
    while (to > fromDate) {
        const from = shiftDays(to, -1460) < fromDate ? fromDate : shiftDays(to, -1460);
        let chunk;
        try { chunk = await fetchDailyCandles(key, from, to); } catch (e) { if (byDate.size) break; throw e; }
        if (!chunk.length) break;
        for (const c of chunk) byDate.set(c.date, c);
        to = shiftDays(from, -1);
        await sleep(400);
    }
    return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

console.log(`Backtest v2: ${symbols.length} stocks, ${years} years, test=${testYears}y, validation=${valYears}y${risk ? ', risk/trade=' + risk : ''}`);
console.log('Downloading NSE instrument list (once)...');
const equities = await downloadNseEquities();

const universe = {};
const dataWarnings = [];
const fingerprints = {};
for (const sym of symbols) {
    const cacheFile = `backtest-cache/${sym}.json`;
    try {
        let candles;
        if (!refresh && fs.existsSync(cacheFile)) {
            candles = JSON.parse(fs.readFileSync(cacheFile, 'utf8')).candles;
            console.log(`cache  ${sym} (${candles.length} candles)`);
        } else {
            if (!equities[sym]) throw new Error('not in NSE list');
            candles = await fetchLong(equities[sym].instrumentKey, shiftDays(today, -Math.round(years * 365)), today);
            fs.writeFileSync(cacheFile, JSON.stringify({ symbol: sym, fetchedOn: today, candles }));
            console.log(`fetch  ${sym} (${candles.length} candles)`);
        }
        let maxMove = 0;
        for (let i = 1; i < candles.length; i++) maxMove = Math.max(maxMove, Math.abs(candles[i].close / candles[i - 1].close - 1));
        if (maxMove > 0.25) dataWarnings.push({ symbol: sym, note: `largest one-day move ${(maxMove * 100).toFixed(1)}% - check for unadjusted split/bonus` });
        if (candles.length < 210 + 3 * 60) { console.log(`skip   ${sym}: only ${candles.length} candles`); continue; }
        universe[sym] = candles;
        fingerprints[sym] = crypto.createHash('sha1').update(candles.map((c) => c.close).join(',')).digest('hex').slice(0, 12);
    } catch (e) {
        console.log(`FAILED ${sym}: ${e.message}`);
    }
}

const cfg = { ...DEFAULT_CFG, riskPct: risk ? Number(risk) : null };
console.log(`\nRunning experiment on ${Object.keys(universe).length} stocks (this can take several minutes)...`);
const out = runExperiment({ universe, computeSignal, testYears, valYears, cfg, log: console.log, original10: ORIGINAL_10 });
out.meta.dataWarnings = dataWarnings;
out.meta.dataFingerprints = fingerprints;

const md = buildMarkdown(out);
fs.writeFileSync(`${outBase}.json`, JSON.stringify(toDashboardJson(out), null, 2));
fs.writeFileSync(`${outBase}-series.json`, JSON.stringify(toSeriesJson(out)));
fs.writeFileSync(`${outBase}-report.md`, md);
fs.writeFileSync(`${outBase}-report.html`, buildHtml(out));

console.log('\n' + md.split('## Selected parameters')[0]);
console.log(`Saved: ${outBase}.json, ${outBase}-series.json, ${outBase}-report.md, ${outBase}-report.html (open the .html in your browser for charts)`);
