// server/features/backtest/v2/report.js
// Aggregation, honest statistics, markdown and an interactive HTML report (no dependencies).

import { maxDrawdownOf } from './engine.js';

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

// Exact two-sided sign test: how likely is a result at least this lopsided if the strategy were no better than a coin flip?
export function signTestP(wins, n) {
    if (n === 0) return 1;
    const k = Math.max(wins, n - wins);
    let c = 1, tail = 0;
    for (let i = 0; i <= n; i++) {
        if (i > 0) c = (c * (n - i + 1)) / i;
        if (i >= k) tail += c;
    }
    return Math.min(1, (2 * tail) / 2 ** n);
}

const buckets = [
    ['1-5d', (d) => d <= 5],
    ['6-30d', (d) => d > 5 && d <= 30],
    ['31d+', (d) => d > 30],
];

// results: [{ symbol, m (strategy metrics+trades), bh (buy-and-hold metrics) }]
export function aggregate(results) {
    const n = results.length;
    if (!n) return null;
    const allTrades = results.flatMap((r) => r.m.trades);
    const wins = allTrades.filter((t) => t.pnl > 0), losses = allTrades.filter((t) => t.pnl <= 0);
    const gw = wins.reduce((s, t) => s + t.pnl, 0), gl = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
    const beatRet = results.filter((r) => r.m.totalReturn > r.bh.totalReturn).length;
    const beatSh = results.filter((r) => r.m.sharpe > r.bh.sharpe).length;
    const lowerDD = results.filter((r) => r.m.maxDrawdown > r.bh.maxDrawdown).length;
    return {
        stocks: n,
        avgReturn: mean(results.map((r) => r.m.totalReturn)),
        avgBHReturn: mean(results.map((r) => r.bh.totalReturn)),
        avgCagr: mean(results.map((r) => r.m.cagr)),
        avgSharpe: mean(results.map((r) => r.m.sharpe)),
        avgBHSharpe: mean(results.map((r) => r.bh.sharpe)),
        avgSortino: mean(results.map((r) => r.m.sortino)),
        avgMaxDD: mean(results.map((r) => r.m.maxDrawdown)),
        avgBHMaxDD: mean(results.map((r) => r.bh.maxDrawdown)),
        exposure: mean(results.map((r) => r.m.exposure)),
        trades: allTrades.length,
        winRate: allTrades.length ? wins.length / allTrades.length : 0,
        profitFactor: gl > 0 ? gw / gl : gw > 0 ? 99 : 0,
        avgHoldDays: mean(allTrades.map((t) => t.days)),
        avgWin: mean(wins.map((t) => t.returnPct)),
        avgLoss: mean(losses.map((t) => t.returnPct)),
        beatReturn: beatRet, beatSharpe: beatSh, lowerDrawdown: lowerDD,
        pReturn: signTestP(beatRet, n), pSharpe: signTestP(beatSh, n),
        holdBuckets: buckets.map(([name, f]) => {
            const g = allTrades.filter((t) => f(t.days));
            return { name, trades: g.length, winRate: g.length ? g.filter((t) => t.pnl > 0).length / g.length : 0 };
        }),
    };
}

// Equal-weight average of normalised equity curves, forward-filled across dates.
export function averageCurve(curves) {
    const dates = [...new Set(curves.flatMap((c) => c.map((p) => p.date)))].sort();
    const norm = curves.map((c) => {
        const base = c[0].equity;
        const m = new Map(c.map((p) => [p.date, p.equity / base]));
        let last = 1;
        return dates.map((d) => { if (m.has(d)) last = m.get(d); return last; });
    });
    const eq = dates.map((_, i) => mean(norm.map((s) => s[i])));
    return { dates, eq };
}

function ddSeries(eq) {
    let peak = -Infinity;
    return eq.map((v) => { peak = Math.max(peak, v); return v / peak - 1; });
}

function down(arr, k = 220) {
    if (arr.length <= k) return arr;
    const step = Math.ceil(arr.length / k);
    const out = arr.filter((_, i) => i % step === 0);
    if (out[out.length - 1] !== arr[arr.length - 1]) out.push(arr[arr.length - 1]);
    return out;
}

// ---------- markdown ----------
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const fx = (x, d = 2) => Number(x).toFixed(d);

export function buildMarkdown(out) {
    const L = [];
    const m = out.meta;
    L.push('# QuantSentinel-AI backtest v2: validation report', '');
    L.push(`Generated ${m.generatedOn}. ${m.stocksUsed.length} stocks, data ${m.dataFrom} to ${m.dataTo}.`);
    L.push(`Train: up to ${m.cuts.valStart}. Validation: ${m.cuts.valStart} to ${m.cuts.testStart}. **Test (untouched until the end): ${m.cuts.testStart} to ${m.dataTo}.**`);
    L.push(`Costs: ${pct(m.cfg.fee, 2)} fee + ${pct(m.cfg.slip, 2)} slippage per side. Signal at close, fill at next open. Cash earns 0%. Sharpe uses a 0% risk-free rate.`, '');
    L.push('## Out-of-sample TEST results (all strategies, same dates, same costs)', '');
    L.push('| Strategy | Avg return | Buy&hold | Sharpe | B&H Sharpe | Sortino | Max DD | B&H Max DD | Win rate | Profit factor | Trades | Avg hold (d) | Exposure | Beat B&H return | Beat B&H Sharpe | Lower DD |');
    L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const s of out.strategies) {
        const a = s.aggregate.test;
        if (!a) continue;
        L.push(`| ${s.name} | ${pct(a.avgReturn)} | ${pct(a.avgBHReturn)} | ${fx(a.avgSharpe)} | ${fx(a.avgBHSharpe)} | ${fx(a.avgSortino)} | ${pct(a.avgMaxDD)} | ${pct(a.avgBHMaxDD)} | ${pct(a.winRate)} | ${fx(a.profitFactor)} | ${a.trades} | ${fx(a.avgHoldDays, 0)} | ${pct(a.exposure, 0)} | ${a.beatReturn}/${a.stocks} | ${a.beatSharpe}/${a.stocks} | ${a.lowerDrawdown}/${a.stocks} |`);
    }
    L.push('', `Sign test p-values (are the wins more than luck?): ` + out.strategies.filter((s) => s.aggregate.test).map((s) => `${s.name}: return p=${fx(s.aggregate.test.pReturn, 3)}, Sharpe p=${fx(s.aggregate.test.pSharpe, 3)}`).join('; '));
    L.push('', `Best strategy chosen by VALIDATION Sharpe only (not by test): **${out.selectedByValidation.name}**.`, '');
    L.push('## Selected parameters (tuned on train/validation only)', '');
    L.push('| Strategy | Parameters | Train Sharpe | Validation Sharpe | Combos tried |', '|---|---|---|---|---|');
    for (const s of out.strategies) L.push(`| ${s.name} | ${JSON.stringify(s.params)} | ${fx(s.selection.trainScore)} | ${fx(s.selection.valScore)} | ${s.selection.combosTried} |`);
    L.push('', '## Same strategies on TRAIN and VALIDATION (in-sample, for overfitting check)', '');
    L.push('| Strategy | Train avg Sharpe | Val avg Sharpe | Test avg Sharpe |', '|---|---|---|---|');
    for (const s of out.strategies) L.push(`| ${s.name} | ${s.aggregate.train ? fx(s.aggregate.train.avgSharpe) : '-'} | ${s.aggregate.val ? fx(s.aggregate.val.avgSharpe) : '-'} | ${s.aggregate.test ? fx(s.aggregate.test.avgSharpe) : '-'} |`);
    L.push('', 'A big drop from train/validation to test is the sign of overfitting.', '');
    L.push('## Win rate by holding period (test, pooled trades)', '', '| Strategy | 1-5 days | 6-30 days | 31+ days |', '|---|---|---|---|');
    for (const s of out.strategies) {
        const a = s.aggregate.test; if (!a) continue;
        L.push(`| ${s.name} | ${a.holdBuckets.map((b) => `${pct(b.winRate, 0)} (${b.trades})`).join(' | ')} |`);
    }
    const sel = out.strategies.find((s) => s.id === out.selectedByValidation.id);
    L.push('', `## Per-stock TEST results: ${sel.name} vs buy-and-hold`, '');
    L.push('| Stock | Return | B&H | CAGR | Sharpe | B&H Sharpe | Sortino | Max DD | B&H Max DD | Win rate | Profit factor | Trades | Avg hold | Avg win | Avg loss | Beat B&H |');
    L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const r of sel.perStock.test) {
        L.push(`| ${r.symbol} | ${pct(r.m.totalReturn)} | ${pct(r.bh.totalReturn)} | ${pct(r.m.cagr)} | ${fx(r.m.sharpe)} | ${fx(r.bh.sharpe)} | ${fx(r.m.sortino)} | ${pct(r.m.maxDrawdown)} | ${pct(r.bh.maxDrawdown)} | ${pct(r.m.winRate, 0)} | ${fx(r.m.profitFactor)} | ${r.m.trades} | ${fx(r.m.avgHoldDays, 0)}d | ${pct(r.m.avgWin)} | ${pct(r.m.avgLoss)} | ${r.m.totalReturn > r.bh.totalReturn ? 'yes' : 'no'} |`);
    }
    L.push('', '## Limitations (read before quoting any number)', '');
    for (const t of out.limitations) L.push('- ' + t);
    return L.join('\n');
}

// ---------- interactive HTML ----------
export function buildHtml(out) {
    const symbols = out.meta.stocksUsed;
    const curves = { ALL: {} };
    const sets = [{ id: 'bh', name: 'Buy & hold' }, ...out.strategies.map((s) => ({ id: s.id, name: s.name }))];
    for (const set of sets) {
        const lists = symbols.map((sym) => (set.id === 'bh' ? out._curves.bh[sym] : out._curves.strategies[set.id][sym])).filter(Boolean);
        if (!lists.length) continue;
        const avg = averageCurve(lists);
        curves.ALL[set.id] = { dates: down(avg.dates), eq: down(avg.eq), dd: down(ddSeries(avg.eq)) };
    }
    for (const sym of symbols) {
        curves[sym] = {};
        for (const set of sets) {
            const c = set.id === 'bh' ? out._curves.bh[sym] : out._curves.strategies[set.id][sym];
            if (!c) continue;
            const base = c[0].equity, eq = c.map((p) => p.equity / base);
            curves[sym][set.id] = { dates: down(c.map((p) => p.date)), eq: down(eq), dd: down(ddSeries(eq)) };
        }
    }
    const data = { sets, symbols: ['ALL', ...symbols], curves, md: buildMarkdown(out) };
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>QuantSentinel backtest v2</title>
<style>
:root{--bg:#fff;--fg:#1a1a1a;--mut:#666;--bd:#ddd}
@media(prefers-color-scheme:dark){:root{--bg:#14161a;--fg:#e8e8e8;--mut:#9aa;--bd:#333}}
body{margin:0;padding:16px;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,sans-serif;max-width:1000px;margin:auto}
select{padding:6px;font-size:14px;margin:0 0 8px}
svg{width:100%;height:auto;border:1px solid var(--bd);border-radius:8px;margin-bottom:8px}
.lg span{display:inline-block;margin-right:14px;font-size:12px}.lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px}
pre{white-space:pre-wrap;overflow-x:auto;font-size:12px;border:1px solid var(--bd);border-radius:8px;padding:10px}
h1{font-size:20px}h2{font-size:15px;margin:14px 0 4px}
</style></head><body>
<h1>QuantSentinel-AI backtest v2</h1>
<div>Test period only (untouched out-of-sample data). Pick a stock or the equal-weight average of all.</div>
<select id="sym"></select>
<h2>Equity (start = 1.0)</h2><div class="lg" id="lg"></div><svg id="c1" viewBox="0 0 900 300"></svg>
<h2>Drawdown</h2><svg id="c2" viewBox="0 0 900 220"></svg>
<h2>Full report</h2><pre id="md"></pre>
<script>
const D=${JSON.stringify(data).replace(/</g, '\\u003c')};
const COL=['#111','#d62728','#1f77b4','#2ca02c','#ff7f0e','#9467bd'];
const sel=document.getElementById('sym');D.symbols.forEach(s=>sel.add(new Option(s,s)));
document.getElementById('md').textContent=D.md;
function draw(svg,key,h,fmt){
 const cs=D.curves[sel.value];const ids=D.sets.filter(s=>cs[s.id]);
 let lo=Infinity,hi=-Infinity;ids.forEach(s=>cs[s.id][key].forEach(v=>{lo=Math.min(lo,v);hi=Math.max(hi,v)}));
 if(key==='dd')hi=0; if(lo===hi){lo-=.01;hi+=.01}
 const W=900,P=44,X=i=>P+i*(W-P-10)/Math.max(1,cs[ids[0].id][key].length-1),Y=v=>10+(hi-v)*(h-30)/(hi-lo);
 let g='';for(let k=0;k<=4;k++){const v=lo+(hi-lo)*k/4,y=Y(v);g+='<line x1="'+P+'" x2="'+(W-10)+'" y1="'+y+'" y2="'+y+'" stroke="currentColor" opacity=".12"/><text x="4" y="'+(y+4)+'" font-size="11" fill="currentColor" opacity=".7">'+fmt(v)+'</text>'}
 ids.forEach((s,j)=>{const a=cs[s.id][key];g+='<polyline fill="none" stroke="'+COL[D.sets.indexOf(s)%COL.length]+'" stroke-width="'+(s.id==='bh'?2.4:1.4)+'" points="'+a.map((v,i)=>X(i).toFixed(1)+','+Y(v).toFixed(1)).join(' ')+'"/>'});
 const d=cs[ids[0].id].dates;g+='<text x="'+P+'" y="'+(h-4)+'" font-size="11" fill="currentColor" opacity=".7">'+d[0]+'</text><text x="'+(W-10)+'" y="'+(h-4)+'" text-anchor="end" font-size="11" fill="currentColor" opacity=".7">'+d[d.length-1]+'</text>';
 svg.innerHTML=g}
function render(){const cs=D.curves[sel.value];
 document.getElementById('lg').innerHTML=D.sets.filter(s=>cs[s.id]).map(s=>'<span><i style="background:'+COL[D.sets.indexOf(s)%COL.length]+'"></i>'+s.name+'</span>').join('');
 draw(document.getElementById('c1'),'eq',300,v=>v.toFixed(2));draw(document.getElementById('c2'),'dd',220,v=>(v*100).toFixed(0)+'%')}
sel.onchange=render;render();
</script></body></html>`;
}
