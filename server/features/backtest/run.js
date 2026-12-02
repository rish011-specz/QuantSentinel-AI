// server/features/backtest/run.js
// Command-line backtest for the paper. Run from the project folder:
//   node server/features/backtest/run.js
//   node server/features/backtest/run.js RELIANCE TCS INFY --years=5
// Prints a table and saves backtest-results.json in the project folder.

import fs from 'node:fs';
import { shiftDays, todayIst } from '../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';
import { computeSignal } from '../signals/rules.js';
import { backtestSymbol } from './backtestService.js';

const DEFAULT_SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (x) => (x * 100).toFixed(1).padStart(7) + '%';

const args = process.argv.slice(2);
const yearsArg = args.find((a) => a.startsWith('--years='));
const years = yearsArg ? Math.min(Math.max(Number(yearsArg.split('=')[1]) || 5, 1), 8) : 5;
const symbols = args.filter((a) => !a.startsWith('--')).map((s) => s.toUpperCase());
if (symbols.length === 0) symbols.push(...DEFAULT_SYMBOLS);

const today = todayIst();
const fromDate = shiftDays(today, -Math.round(years * 365));

console.log(`Backtest: ${symbols.length} stocks, ${years} years of daily candles (${fromDate} to ${today})`);
console.log('Downloading NSE instrument list (once)...');
const equities = await downloadNseEquities();

const results = [];
const failed = [];
for (const symbol of symbols) {
    try {
        const r = await backtestSymbol({ symbol, equities, fetchCandles: fetchDailyCandles, computeSignal, fromDate, toDate: today });
        results.push(r);
        console.log(`done ${symbol}${r.dataWarning ? '  (WARNING: ' + r.dataWarning + ')' : ''}`);
    } catch (err) {
        failed.push({ symbol, reason: err.message });
        console.log(`FAILED ${symbol}: ${err.message}`);
    }
    await sleep(500); // be gentle with Upstox rate limits
}

console.log('\nSYMBOL       STRATEGY  BUY&HOLD   SHARPE  STRAT DD   B&H DD  TRADES  WIN RATE');
for (const r of results) {
    console.log(
        `${r.symbol.padEnd(12)}${pct(r.totalReturn)} ${pct(r.buyAndHoldReturn)}  ${r.sharpe.toFixed(2).padStart(7)} ${pct(r.maxDrawdown)} ${pct(r.buyAndHoldMaxDrawdown)}  ${String(r.trades).padStart(6)} ${pct(r.winRate)}`
    );
}

if (results.length > 0) {
    const mean = (f) => results.reduce((s, r) => s + f(r), 0) / results.length;
    const beat = results.filter((r) => r.totalReturn > r.buyAndHoldReturn).length;
    console.log(`\nAverage strategy return : ${pct(mean((r) => r.totalReturn))}`);
    console.log(`Average buy-and-hold    : ${pct(mean((r) => r.buyAndHoldReturn))}`);
    console.log(`Average Sharpe          : ${mean((r) => r.sharpe).toFixed(2)}`);
    console.log(`Average strategy max DD : ${pct(mean((r) => r.maxDrawdown))}`);
    console.log(`Average buy-and-hold DD : ${pct(mean((r) => r.buyAndHoldMaxDrawdown))}`);
    const lessRisk = results.filter((r) => r.maxDrawdown > r.buyAndHoldMaxDrawdown).length;
    console.log(`Strategy had a shallower drawdown in ${lessRisk} of ${results.length} stocks`);
    console.log(`Strategy beat buy-and-hold in ${beat} of ${results.length} stocks`);
}

fs.writeFileSync(
    'backtest-results.json',
    JSON.stringify({ generatedOn: today, years, fromDate, toDate: today, fee: '0.1% per side', results, failed }, null, 2)
);
console.log('\nSaved backtest-results.json');
