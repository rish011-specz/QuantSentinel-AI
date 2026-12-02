'use strict';
// server/features/backtest/analyzeTrades.cjs
// Reads backtest-results.json and shows win rate by holding period.
// Run from the project folder:  node server/features/backtest/analyzeTrades.cjs

const fs = require('node:fs');

const file = process.argv[2] || 'backtest-results.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const dayMs = 86400000;

const trades = [];
for (const r of data.results) {
  for (const t of r.tradeList) {
    const days = Math.round((new Date(t.exitDate) - new Date(t.entryDate)) / dayMs);
    trades.push({ symbol: r.symbol, days, pnl: t.pnl, ret: t.returnPct, forced: !!t.forcedExit });
  }
}

const buckets = [
  { name: '1-5 days', test: (d) => d <= 5 },
  { name: '6-30 days', test: (d) => d > 5 && d <= 30 },
  { name: '31+ days', test: (d) => d > 30 },
];

function report(title, list) {
  console.log(`\n${title}  (${list.length} trades)`);
  console.log('Holding period   Trades  Win rate  Avg return  Total P&L share');
  const totalPnl = list.reduce((s, t) => s + t.pnl, 0);
  for (const b of buckets) {
    const g = list.filter((t) => b.test(t.days));
    if (g.length === 0) { console.log(`${b.name.padEnd(16)}${'0'.padStart(6)}`); continue; }
    const wins = g.filter((t) => t.pnl > 0).length;
    const avg = g.reduce((s, t) => s + t.ret, 0) / g.length;
    const pnl = g.reduce((s, t) => s + t.pnl, 0);
    console.log(
      `${b.name.padEnd(16)}${String(g.length).padStart(6)}  ${((wins / g.length) * 100).toFixed(1).padStart(7)}%  ${(avg * 100).toFixed(2).padStart(9)}%  ${totalPnl !== 0 ? ((pnl / totalPnl) * 100).toFixed(0).padStart(10) + '%' : ''}`
    );
  }
}

report('ALL TRADES', trades);
report('WITHOUT end-of-data forced exits', trades.filter((t) => !t.forced));
console.log(`\nForced exits at the end of the data: ${trades.filter((t) => t.forced).length}`);
const avgDays = trades.reduce((s, t) => s + t.days, 0) / (trades.length || 1);
console.log(`Average holding period: ${avgDays.toFixed(1)} calendar days`);
