import fs from 'node:fs';
import { shiftDays, todayIst } from '../marketdata/dates.js';
import { downloadNseEquities, fetchDailyCandles } from '../marketdata/upstoxHistory.js';

const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];
const today = todayIst();
const fromDate = shiftDays(today, -Math.round(5 * 365));
fs.mkdirSync('ml-service/data', { recursive: true });

const equities = await downloadNseEquities();
for (const symbol of SYMBOLS) {
    const inst = equities[symbol];
    const candles = await fetchDailyCandles(inst.instrumentKey, fromDate, today);
    const rows = candles.map((c) => `${c.date},${c.open},${c.high},${c.low},${c.close},${c.volume}`);
    fs.writeFileSync(`ml-service/data/${symbol}.csv`, ['date,open,high,low,close,volume', ...rows].join('\n'));
    console.log(`saved ${symbol}: ${candles.length} candles`);
    await new Promise((r) => setTimeout(r, 500));
}
