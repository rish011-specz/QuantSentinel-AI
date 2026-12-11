# QuantSentinel-AI: seven-feature verification, UPDATE (evidence log)
Generated 2026-12-03 14:02. Read-only. GET requests only. No statuses assigned here. Browser verification: NOT DONE by this script.

## 1. FinBERT news sentiment
Code evidence:
    MISSING: ml-service\main.py ml-service\news.py ml-service\sentiment.py
    src\components\NewsSentimentPanel.jsx:5: const ML_URL = 'http://localhost:8000';
    src\components\NewsSentimentPanel.jsx:70: const [error, setError] = useState('');
    src\components\NewsSentimentPanel.jsx:75: setError('');
    src\components\NewsSentimentPanel.jsx:76: const url = `${ML_URL}/sentiment?company=${encodeURIComponent(company.name)}&must=${encodeURIComponent(company.must)}&limit=10`;
    src\components\NewsSentimentPanel.jsx:77: fetch(url, { signal: controller.signal })
    src\components\NewsSentimentPanel.jsx:86: .catch((err) => {
    src\components\NewsSentimentPanel.jsx:89: setError('Sentiment service is not running. Start it with: cd ml-service, then uvicorn main:app --port 8000');
GET :8000/health -> ok=True {"status":"ok"}
GET :8000/sentiment (TCS, limit 3) -> ok=True
    {"company":"Tata Consultancy Services","headlines":3,"model":"ProsusAI/finbert","news_source":"Google News RSS","score":-0.0281,"label":"Neutral","counts":{"positive":0,"negative":0,"neutral":3},"items":[{"headline":"TCS Outlook for the Week (November 30, 2026 â December 04, 2026)","label":"neutral","score":-0.0609,"positive":0.0197,"negative":0.0806,"neutral":0.8996,"source":"Equitypandit","published":"2026-11-27T08:00:00+00:00","link":"https://news.google.com/rss/articles/CBMiZEFVX3lxTE9SNFp3SFI0WTNJcElOelBiT2I0Tzd2SDIzZWMzNzZTM21qeHpEWGVfTVkwaU4tTWJsakdKRHVVdGpzb21HS3JWcXlsMWZiYk1qSXUxcVZSX2k2Y1J6M3RFZ3lGYjk?oc=5"},{"headline":"Tata Consultancy Services (NSEI:TCS) Stock Forecast \u0026 Analyst Predictions","label":"neutral","score":-0.0171,"positive":0.025,"negative":0.0421,"neutral":0.9328,"source":"Simply Wall St","published":"2026-11-30T08:00:00+00:00","link":"https://news.google.com/rss/articles/CBMikgFBVV95cUxNWnV6ajlIQV9tZmRhblEwR0NvUkZ5emFFbnk4SlZDdzAwRVdtX1hmcDV6ZV9YaHZGMGhPSUxNaWpsR0RXYUZSaWhZLUlaMWVTb1dyWUdFS2ZrVFFnbkJaaUNOWVM1bmhvVkQ1YXRxSnpPdnpDaHJWWkZLUGlEdlI4ekZRaU93TTVIQU5pVlV4Uzh3dw?oc=5"},{"headline":"TCS plans three analyst meetings across Mumbai and Chennai for December","label":"neutral","score":-0.0062,"positive":0.0267,"negative":0.0329,"neutral":0.9404,"source":"scanx.trade","published":"2026-11-30T14:06:13+00:00","link":"https://news.google.com/rss/articles/CBMivAFBVV95cUxOVk1DMHg1SHdET3BGS1VGVGY1WkZ0RGxTNENOYTdpRkVNVHhGcWpheUpwXy05Ml9ISzVlYm1JRVNLY0lYZExCamFJbzFVSldEb0ZhcTdGM1NiemJjbml2dERKT1FucGh2TW9rS2R2b3JsZ0MxcXJjdHdrT0E3Z0o0dGF4RFc1ek1JaUt0WkZ1ZTJianMzWUhZNEt6bkNoMld0OURydGt0YVJlcVloUkg2R3pGMUVmVUJSOWlNaw?oc=5"}],"disclaimer":"For learning only. Not investment advice."}
Browser verification: NOT DONE

## 2. LSTM
Code evidence:
    ml-service\lstm_eval.py:1: import glob, json, os
    ml-service\lstm_eval.py:9: SEQ, TEST, MIN_TRAIN, EPOCHS = 30, 60, 500, 15
    ml-service\lstm_eval.py:34: def seqs(X, idx):
    ml-service\lstm_eval.py:35: return np.stack([X[t - SEQ + 1 : t + 1] for t in idx])
    ml-service\lstm_eval.py:47: start = MIN_TRAIN
    ml-service\lstm_eval.py:48: while start + TEST <= n:
    ml-service\lstm_eval.py:49: tr = np.arange(SEQ - 1, start - 1)        # last train label uses close[start-1]; no overlap with test
    ml-service\lstm_eval.py:50: te = np.arange(start, start + TEST)
    ml-service\lstm_eval.py:53: xtr, ytr = torch.tensor(seqs(Xs, tr)), torch.tensor(Y[tr])
    ml-service\lstm_eval.py:54: xte = torch.tensor(seqs(Xs, te))
    ml-service\lstm_eval.py:58: for _ in range(EPOCHS):
    ml-service\lstm_eval.py:69: persist = float(np.mean(truth == (R1[te] > 0).astype(float)))
    ml-service\lstm_eval.py:70: folds.append({"lstm": float(np.mean(pred == truth)), "always_majority": always_up, "persistence": persist})
    ml-service\lstm_eval.py:71: start += TEST
    ml-service\lstm_eval.py:76: for p in sorted(glob.glob("data/*.csv")):
    ml-service\lstm_eval.py:81: print(f"{sym:12s} folds={len(folds):2d}  LSTM={m['lstm']:.3f}  majority={m['always_majority']:.3f}  persistence={m['persistence']:.3f}")
    ml-service\lstm_eval.py:83: avg = {k: float(np.mean([r[k] for r in results.values()])) for k in ("lstm", "always_majority", "persistence")}
    ml-service\lstm_eval.py:85: json.dump({"seq": SEQ, "test_days": TEST, "epochs": EPOCHS, "per_symbol": results, "average": avg}, open("lstm-results.json", "w"), indent=2)
    ml-service\lstm_api.py:12: SEQ, EPOCHS = 30, 15
    ml-service\lstm_api.py:13: _cache = {}
    ml-service\lstm_api.py:38: def _walk_forward(symbol):
    ml-service\lstm_api.py:47: def _predict(symbol):
    ml-service\lstm_api.py:66: train_idx = np.array([t for t in range(SEQ - 1, n) if has_label[t]])
    ml-service\lstm_api.py:68: if key in _cache:
    ml-service\lstm_api.py:69: return _cache[key]
    ml-service\lstm_api.py:75: xtr = torch.tensor(np.stack([Xs[t - SEQ + 1 : t + 1] for t in train_idx]))
    ml-service\lstm_api.py:80: for _ in range(EPOCHS):
    ml-service\lstm_api.py:89: xlast = torch.tensor(Xs[last - SEQ + 1 : last + 1][None, :, :])
    ml-service\lstm_api.py:98: "walkForward": _walk_forward(symbol),
    ml-service\lstm_api.py:100: _cache[key] = out
    ml-service\lstm_api.py:104: @router.get("/predict")
    ml-service\lstm_api.py:112: @router.get("/results")
    src\features\prediction\PredictionPage.jsx:5: const ML_URL = 'http://localhost:8000';
    src\features\prediction\PredictionPage.jsx:16: fetch(`${ML_URL}/lstm/predict?symbol=${symbol}`)
    src\features\prediction\PredictionPage.jsx:34: const wf = d?.walkForward;
Candle CSVs in ml-service\data: 10
lstm-results.json exists: 1851 bytes, last written 12/03/2026 13:55:43
Content below is read from that file. Which run wrote it was not captured, so treat it as evidence that a run happened, not as a reviewed result:
    {
  "seq": 30,
  "test_days": 60,
  "epochs": 15,
  "per_symbol": {
    "BHARTIARTL": {
      "folds": 11,
      "lstm": 0.5242424242424243,
      "always_majority": 0.5287878787878788,
      "persistence": 0.47727272727272735
    },
    "HDFCBANK": {
      "folds": 11,
      "lstm": 0.48181818181818187,
      "always_majority": 0.48636363636363633,
      "persistence": 0.4924242424242424
    },
    "HINDUNILVR": {
      "folds": 11,
      "lstm": 0.49545454545454537,
      "always_majority": 0.5272727272727273,
      "persistence": 0.45909090909090916
    },
    "ICICIBANK": {
      "folds": 11,
      "lstm": 0.5136363636363637,
      "always_majority": 0.5212121212121213,
      "persistence": 0.5060606060606061
    },
    "INFY": {
      "folds": 11,
      "lstm": 0.5136363636363636,
      "always_majority": 0.4984848484848485,
      "persistence": 0.47121212121212125
    },
    "ITC": {
      "folds": 11,
      "lstm": 0.5,
      "always_majority": 0.4621212121212121,
      "persistence": 0.5
    },
    "LT": {
      "folds": 11,
      "lstm": 0.47424242424242424,
      "always_majority": 0.49393939393939396,
      "persistence": 0.48636363636363633
    },
    "RELIANCE": {
      "folds": 11,
      "lstm": 0.5227272727272728,
      "always_majority": 0.5,
      "persistence": 0.4681818181818182
    },
    "SBIN": {
      "folds": 11,
      "lstm": 0.5393939393939394,
      "always_majority": 0.5272727272727272,
      "persistence": 0.4863636363636364
    },
    "TCS": {
      "folds": 11,
      "lstm": 0.4984848484848485,
      "always_majority": 0.5424242424242424,
      "persistence": 0.5075757575757576
    }
  },
  "average": {
    "lstm": 0.5063636363636362,
    "always_majority": 0.5087878787878788,
    "persistence": 0.4854545454545455
  }
}
GET :8000/lstm/results -> ok=True
    {"seq":30,"test_days":60,"epochs":15,"per_symbol":{"BHARTIARTL":{"folds":11,"lstm":0.5242424242424243,"always_majority":0.5287878787878788,"persistence":0.47727272727272735},"HDFCBANK":{"folds":11,"lstm":0.48181818181818187,"always_majority":0.48636363636363633,"persistence":0.4924242424242424},"HINDUNILVR":{"folds":11,"lstm":0.49545454545454537,"always_majority":0.5272727272727273,"persistence":0.45909090909090916},"ICICIBANK":{"folds":11,"lstm":0.5136363636363637,"always_majority":0.5212121212121213,"persistence":0.5060606060606061},"INFY":{"folds":11,"lstm":0.5136363636363636,"always_majori ...[cut]
GET :8000/lstm/predict?symbol=TCS -> ok=True
    {"symbol":"TCS","asOf":"2026-12-01","probUp":0.4353,"direction":"down","trainedOn":1190,"walkForward":{"folds":11,"lstm":0.4984848484848485,"always_majority":0.5424242424242424,"persistence":0.5075757575757576}}
Browser verification: NOT DONE

## 3. Signal Review (feedback)
    server\features\feedback\routes.js:5: import { DatabaseSync } from 'node:sqlite';
    server\features\feedback\routes.js:8: const DB_FILE = path.resolve(__dirname, '../../data/feedback.db');
    server\features\feedback\routes.js:13: fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    server\features\feedback\routes.js:14: const db = new DatabaseSync(DB_FILE);
    server\features\feedback\routes.js:15: db.exec(`CREATE TABLE IF NOT EXISTS signal_feedback (
    server\features\feedback\routes.js:19: verdict TEXT NOT NULL CHECK (verdict IN ('agree','disagree')),
    server\features\feedback\routes.js:23: const insert = db.prepare('INSERT INTO signal_feedback (symbol, bias, verdict, note) VALUES (?, ?, ?, ?)');
    server\features\feedback\routes.js:29: router.post('/', (req, res) => {
    server\features\feedback\routes.js:35: const info = insert.run(symbol.toUpperCase(), bias, verdict, cleanNote || null);
    server\features\feedback\routes.js:36: res.json({ ok: true, id: Number(info.lastInsertRowid) });
    server\features\feedback\routes.js:39: router.get('/', (req, res) => {
    src\features\feedback\FeedbackPage.jsx:6: const API = 'http://localhost:3001';
    src\features\feedback\FeedbackPage.jsx:16: const res = await fetch(`${API}/api/feedback`, {
    src\features\feedback\FeedbackPage.jsx:50: fetch(`${API}/api/feedback`)
GET :3001/api/feedback -> ok=True
    rows returned: 2   summary: [{"bias":"bearish","verdict":"agree","n":1},{"bias":"bearish","verdict":"disagree","n":1}]
feedback.db: 12288 bytes, written 12/02/2026 17:33:21
git check-ignore -v server/data/feedback.db (no output = NOT ignored):
    .gitignore:7:server/data/	server/data/feedback.db
.gitignore lines about data, db, env, chroma:
    .env
    .env.*
    !.env.example
    server/data/
    *.db
    *.db-journal
    Thumbs.db
    server/data/feedback.db
    ml-service/chroma_db/
Persistence (a saved review survives a restart): NOT TESTED, needs a POST. Browser verification: NOT DONE

## 4. ChromaDB knowledge base and Quanty
    ml-service\rag.py:12: MAX_DIST = 0.7  # cosine distance: lower = more similar; notes farther than this are ignored
    ml-service\rag.py:16: def collection():
    ml-service\rag.py:20: client = chromadb.PersistentClient(path=DB_PATH)
    ml-service\rag.py:21: _col = client.get_or_create_collection(
    ml-service\rag.py:27: def build_chunks():
    ml-service\rag.py:68: @router.post("/index")
    ml-service\rag.py:69: def index():
    ml-service\rag.py:85: @router.get("/search")
    ml-service\rag.py:86: def search(q: str, k: int = 3):
    ml-service\rag.py:93: if dist <= MAX_DIST:
Knowledge files:
    glossary.md  2237 bytes
    limits.md  1138 bytes
chroma_db folder exists: True
GET :8000/rag/search -> ok=True (hits empty = index not built or no match)
    {"hits":[{"source":"glossary.md","text":"Maximum drawdown is the biggest fall from a peak to a later low, shown as a percentage. It answers the question: at the worst point, how much would I have been down from my highest value? It is a measure of pain, not of average risk.","distance":0.236}]}
server/index.js wiring:
    server\index.js:193: let ragText = '';
    server\index.js:194: let ragSources = [];
    server\index.js:196: const r = await fetch(`http://localhost:8000/rag/search?q=${encodeURIComponent(cleanMessage)}&k=3`, { signal: AbortSignal.timeout(3000) });
    server\index.js:199: ragSources = [...new Set(hits.map((h) => h.source))];
    server\index.js:201: ragText = '\n\nReference notes from the app knowledge base. Use them only if relevant, and say the source name when you use one:\n' + hits.map((h) => `[${h.sour ...[cut]
    server\index.js:219: { role: 'system', content: prompt + ragText },
    server\index.js:229: const reply = (content || 'I could not generate a response.') + (content && ragSources.length ? `n
    server\index.js:230: Knowledge-base notes consulted: ${ragSources.join(', ')}` : '');
Index build (POST /rag/index) and source line in a Quanty answer (POST /api/chat): NOT TESTED, both write data. Source attribution end to end: NOT VERIFIED. Browser verification: NOT DONE

## 5. LangGraph consensus
    ml-service\consensus.py:7: from langgraph.graph import END, START, StateGraph
    ml-service\consensus.py:25: LSTM_UP, LSTM_DOWN = 0.55, 0.45       # outside this band the LSTM "leans"
    ml-service\consensus.py:26: LSTM_MIN_EDGE = 0.02                  # LSTM counts only if it beat the best baseline by 2 points
    ml-service\consensus.py:27: SENT_BAND = 0.2                       # net sentiment beyond +/-0.2 counts as a lean
    ml-service\consensus.py:41: def lstm_node(state):
    ml-service\consensus.py:55: def _find_items(o):
    ml-service\consensus.py:71: def sentiment_node(state):
    ml-service\consensus.py:87: def rag_node(state):
    ml-service\consensus.py:105: def decide_node(state):
    ml-service\consensus.py:115: v = 1 if p >= LSTM_UP else -1 if p <= LSTM_DOWN else 0
    ml-service\consensus.py:118: elif l["edge"] > LSTM_MIN_EDGE:
    ml-service\consensus.py:131: v = 1 if net > SENT_BAND else -1 if net < -SENT_BAND else 0
    ml-service\consensus.py:149: _builder = StateGraph(State)
    ml-service\consensus.py:150: _builder.add_node("lstm", lstm_node)
    ml-service\consensus.py:151: _builder.add_node("sentiment", sentiment_node)
    ml-service\consensus.py:152: _builder.add_node("rag", rag_node)
    ml-service\consensus.py:153: _builder.add_node("decide", decide_node)
    ml-service\consensus.py:154: _builder.add_edge(START, "lstm")
    ml-service\consensus.py:155: _builder.add_edge("lstm", "sentiment")
    ml-service\consensus.py:156: _builder.add_edge("sentiment", "rag")
    ml-service\consensus.py:157: _builder.add_edge("rag", "decide")
    ml-service\consensus.py:158: _builder.add_edge("decide", END)
    ml-service\consensus.py:167: @router.post("/run")
    ml-service\consensus.py:168: def run(body: Body):
    server\features\consensus\routes.js:4: import { computeSignal } from '../signals/rules.js';
    server\features\consensus\routes.js:11: router.get('/:symbol', async (req, res) => {
    server\features\consensus\routes.js:25: const s = computeSignal(candles, { symbol, name: instrument.name });
    server\features\consensus\routes.js:30: const r = await fetch('http://localhost:8000/consensus/run', {
    server\features\consensus\routes.js:34: signal: AbortSignal.timeout(180000),
    server\features\consensus\routes.js:40: error: 'The ML service is not running or failed. Start it: cd ml-service, then uvicorn main:app --port 8000',
    src\features\consensus\ConsensusPage.jsx:5: const API = 'http://localhost:3001';
    src\features\consensus\ConsensusPage.jsx:32: fetch(`${API}/api/consensus/${symbol}`)
GET :3001/api/consensus/TCS -> ok=True
    {"symbol":"TCS","asOf":"2026-12-02","rule":{"bias":"bullish","reasons":[{"rule":"Price \u003e SMA 50","text":"Price ₹2522.3 is above 50-day SMA ₹2356.722, suggesting an intermediate uptrend.","effect":15},{"rule":"Price \u003e SMA 200","text":"Price is above the 200-day SMA ₹2359.082, suggesting a long-term uptrend.","effect":15},{"rule":"SMA 50 \u003c SMA 200","text":"The 50-day SMA is below the 200-day SMA (\"death cross\" territory).","effect":-10},{"rule":"RSI above 50","text":"RSI is 54.83, above the 50 midline, suggesting moderate bullish momentum.","effect":5},{"rule":"MACD bullish","text":"MACD line (49.5436) is above the signal line (40.4574).","effect":10},{"rule":"MACD histogram falling","text":"MACD histogram is falling, suggesting weakening momentum.","effect":-5},{"rule":"Above Bollinger mid","text":"Price is in the upper half of the Bollinger Bands.","effect":5},{"rule":"High ATR","text":"ATR is 3.03% of price, indicating high volatility.","effect":-5}]},"consensus":{"symbol":"TCS","verdict":"Conflict: the sources disagree","votes":{"rules":{"vote":1,"counted":true},"lstm":{"vote":-1,"counted":false},"sentiment":{"vote":-1,"counted":true}},"summary":["Rule-based signal: bullish.","LSTM: 44% chance of an up day (not counted: it has not clearly beaten simple baselines on this stock).","News: 0 positive, 4 negative, 6 neutral out of 10 headlines."],"notes":[{"source":"limits.md","text":"News sentiment uses Google News headlines from roughly the last 7 days, scored by the FinBERT model. It can miss important news and it can be wrong."},{"source":"glossary.md","text":"Sentiment analysis here means a language model called FinBERT reads news headlines and labels each as positive, negative or neutral. It measures the mood of the news, not the future price."}],"lstm":{"ok":true,"probUp":0.4353,"asOf":"2026-12-01","edge":-0.04393939393939389},"sentiment":{"ok":true,"pos":0,"neg":4,"neu":6,"n":10,"net":-0.4}}}
Browser verification: NOT DONE

## 6. Backtest V2 (read in full)
v2/test.js lines 110-165 (no-look-ahead test and nearby):
 110:     if (second) assert.ok(new Date(second.entryDate) - new Date(r.trades[0].exitDate) >= 3 * 86400000);
 111: });
 112: 
 113: test('risk sizing limits position size', () => {
 114:     const c = flat(10); const atrArr = new Array(10).fill(2);
 115:     const r = runSegment(c, scripted([0], [], { atr: atrArr, stopAtr: 2 }), 0, 9, { ...NOCOST, capital: 100000, riskPct: 0.01 });
 116:     assert.strictEqual(r.trades[0].qty, Math.floor((0.01 * 100000) / 4)); // 1% of 100k / stop distance 4
 117: });
 118: 
 119: // ---- no look-ahead end-to-end ----
 120: test('changing FUTURE candles never changes past equity (all non-baseline strategies)', () => {
 121:     const c = fakeCandles(700, 11); const cut = 500;
 122:     const altered = c.map((x, i) => (i <= cut ? x : { ...x, open: x.open * 3, high: x.high * 3.2, low: x.low * 2.8, close: x.close * 3, volume: x.volume * 5 }));
 123:     const regime = c.map(() => 'bull');
 124:     for (const def of STRATEGIES.filter((d) => d.id !== 'baseline')) {
 125:         const grid = expandGrid(def.grid)[0];
 126:         const r1 = runSegment(c, def.build(mkCtx(c, regime), grid), 250, 699, DEFAULT_CFG);
 127:         const r2 = runSegment(altered, def.build(mkCtx(altered, regime), grid), 250, 699, DEFAULT_CFG);
 128:         for (let i = 0; i <= cut - 250; i++) assert.strictEqual(r1.equity[i].equity, r2.equity[i].equity, `${def.id} day ${i}`);
 129:     }
 130: });
 131: 
 132: test('baseline adapter only passes past candles to computeSignal', () => {
 133:     const c = fakeCandles(400, 5); let maxLen = 0;
 134:     const spy = (candles) => { maxLen = Math.max(maxLen, candles.length); assert.strictEqual(candles[candles.length - 1].date, c[candles.length - 1].date); return { bias: 'neutral' }; };
 135:     const strat = STRATEGIES[0].build(mkCtx(c, null, spy));
 136:     for (let i = 250; i < 300; i++) { strat.entry(i); strat.exit(i); }
 137:     assert.ok(maxLen <= 300);
 138: });
 139: 
 140: // ---- splits, regime, selection ----
 141: test('segments are chronological and do not overlap', () => {
 142:     const c = fakeCandles(2200, 2); const cuts = makeCuts(c[c.length - 1].date, 2, 2);
 143:     const s = makeSegments(c, cuts);
 144:     assert.ok(s.train && s.val && s.test);
 145:     assert.ok(s.train[1] < s.val[0] && s.val[1] < s.test[0] && s.test[1] === c.length - 1);
 146:     assert.ok(s.train[0] >= 210);
 147: });
 148: 
 149: test('market regime at a date does not change when later data changes', () => {
 150:     const u = { A: fakeCandles(600, 1), B: fakeCandles(600, 2) };
 151:     const r1 = regimeSeries(buildMarketProxy(u));
 152:     const u2 = { A: u.A.map((x, i) => (i > 400 ? { ...x, close: x.close * 2 } : x)), B: u.B };
 153:     const r2 = regimeSeries(buildMarketProxy(u2));
 154:     for (let i = 0; i <= 400; i++) assert.strictEqual(r1[u.A[i].date], r2[u.A[i].date]);
 155: });
 156: 
 157: test('parameter selection is blind to the test period', () => {
 158:     const mk = (seed, mult) => { const c = fakeCandles(2200, seed); const cuts = makeCuts(c[c.length - 1].date, 2, 2); const t = c.findIndex((x) => x.date >= cuts.testStart); return { c: c.map((x, i) => (i >= t ? { ...x, open: x.open * mult, high: x.high * mult, low: x.low * mult, close: x.close * mult } : x)), cuts }; };
 159:     const pick = (mult) => {
 160:         const stocks = [1, 2, 3].map((seed) => { const { c, cuts } = mk(seed, mult); const segs = makeSegments(c, cuts); return { symbol: 'S' + seed, ctx: mkCtx(c, c.map(() => 'bull')), segs: { train: segs.train, val: segs.val } }; });
 161:         return selectParams(STRATEGIES[1], stocks, DEFAULT_CFG).params;
 162:     };
 163:     assert.deepStrictEqual(pick(1), pick(0.2)); // wildly different test prices, same chosen parameters
 164: });
 165: 
Look-ahead pattern search in the V2 engine files (hits are clues to read, not proof of a bug):
    server\features\backtest\v2\strategies.js:22: if (!cache.has(i)) cache.set(i, ctx.computeSignal(ctx.candles.slice(0, i + 1), { symbol: '', name: '' }).bias);
    server\features\backtest\v2\pipeline.js:72: generatedOn: new Date().toISOString().slice(0, 10), cfg, cuts, testYears, valYears,
    server\features\backtest\v2\validate.js:8: const isoShift = (date, days) => new Date(new Date(date).getTime() + days * DAY).toISOString().slice(0, 10);
    server\features\backtest\v2\validate.js:46: const testStart = isoShift(lastDate, -Math.round(testYears * 365.25));
    server\features\backtest\v2\validate.js:47: const valStart = isoShift(testStart, -Math.round(valYears * 365.25));
    server\features\backtest\v2\validate.js:98: const top = rows.slice(0, topK);
    server\features\backtest\v2\engine.js:6: //  - It is filled at the OPEN of day i+1, with slippage and a fee.
Universe and caching in run.js:
    server\features\backtest\v2\run.js:6: // Candle data is cached in backtest-cache/ so a re-run gives identical numbers (reproducible).
    server\features\backtest\v2\run.js:11: import { downloadNseEquities, fetchDailyCandles } from '../../marketdata/upstoxHistory.js';
    server\features\backtest\v2\run.js:17: const UNIVERSE = [...ORIGINAL_10,
    server\features\backtest\v2\run.js:31: const symbols = (arg('symbols', '') ? arg('symbols', '').split(',') : UNIVERSE).map((s) => s.trim().toUpperCase());
    server\features\backtest\v2\run.js:35: fs.mkdirSync('backtest-cache', { recursive: true });
    server\features\backtest\v2\run.js:37: // Upstox returns limited ranges per request, so fetch in 4-year chunks and merge.
    server\features\backtest\v2\run.js:44: try { chunk = await fetchDailyCandles(key, from, to); } catch (e) { if (byDate.size) break; throw e; }
    server\features\backtest\v2\run.js:57: const universe = {};
    server\features\backtest\v2\run.js:61: const cacheFile = `backtest-cache/${sym}.json`;
    server\features\backtest\v2\run.js:64: if (!refresh && fs.existsSync(cacheFile)) {
    server\features\backtest\v2\run.js:65: candles = JSON.parse(fs.readFileSync(cacheFile, 'utf8')).candles;
    server\features\backtest\v2\run.js:66: console.log(`cache  ${sym} (${candles.length} candles)`);
    server\features\backtest\v2\run.js:70: fs.writeFileSync(cacheFile, JSON.stringify({ symbol: sym, fetchedOn: today, candles }));
    server\features\backtest\v2\run.js:75: if (maxMove > 0.25) dataWarnings.push({ symbol: sym, note: `largest one-day move ${(maxMove * 100).toFixed(1)}% - check for unadjusted split/bonus` });
    server\features\backtest\v2\run.js:77: universe[sym] = candles;
    server\features\backtest\v2\run.js:85: console.log(`\nRunning experiment on ${Object.keys(universe).length} stocks (this can take several minutes)...`);
    server\features\backtest\v2\run.js:86: const out = runExperiment({ universe, computeSignal, testYears, valYears, cfg, log: console.log, original10: ORIGINAL_10 });
#### server\features\backtest\v2\ind.js
```js
// server/features/backtest/v2/ind.js
// Causal indicators: the value at index i uses ONLY data at indexes <= i.
// (A test proves this: computing on a truncated series gives the same value.)

const nulls = (n) => new Array(n).fill(null);

export function sma(a, n) {
    const o = nulls(a.length);
    let s = 0;
    for (let i = 0; i < a.length; i++) {
        s += a[i];
        if (i >= n) s -= a[i - n];
        if (i >= n - 1) o[i] = s / n;
    }
    return o;
}

export function ema(a, n) {
    const o = nulls(a.length);
    if (a.length < n) return o;
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i];
    let e = s / n;
    o[n - 1] = e;
    const k = 2 / (n + 1);
    for (let i = n; i < a.length; i++) {
        e = a[i] * k + e * (1 - k);
        o[i] = e;
    }
    return o;
}

export function rsi(a, n = 14) {
    const o = nulls(a.length);
    if (a.length <= n) return o;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) {
        const d = a[i] - a[i - 1];
        if (d >= 0) g += d; else l -= d;
    }
    let ag = g / n, al = l / n;
    o[n] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    for (let i = n + 1; i < a.length; i++) {
        const d = a[i] - a[i - 1];
        ag = (ag * (n - 1) + Math.max(d, 0)) / n;
        al = (al * (n - 1) + Math.max(-d, 0)) / n;
        o[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    }
    return o;
}

function trueRange(h, l, c) {
    const tr = nulls(c.length);
    for (let i = 1; i < c.length; i++) {
        tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    }
    return tr;
}

export function atr(h, l, c, n = 14) {
    const o = nulls(c.length);
    if (c.length <= n) return o;
    const tr = trueRange(h, l, c);
    let s = 0;
    for (let i = 1; i <= n; i++) s += tr[i];
    let v = s / n;
    o[n] = v;
    for (let i = n + 1; i < c.length; i++) {
        v = (v * (n - 1) + tr[i]) / n;
        o[i] = v;
    }
    return o;
}

export function adx(h, l, c, n = 14) {
    const L = c.length;
    const o = nulls(L);
    if (L < 2 * n + 1) return o;
    const tr = trueRange(h, l, c);
    const pdm = nulls(L), ndm = nulls(L);
    for (let i = 1; i < L; i++) {
        const up = h[i] - h[i - 1];
        const down = l[i - 1] - l[i];
        pdm[i] = up > down && up > 0 ? up : 0;
        ndm[i] = down > up && down > 0 ? down : 0;
    }
    let trS = 0, pS = 0, nS = 0;
    for (let i = 1; i <= n; i++) { trS += tr[i]; pS += pdm[i]; nS += ndm[i]; }
    const dx = nulls(L);
    const calcDx = () => {
        const pdi = trS === 0 ? 0 : (100 * pS) / trS;
        const ndi = trS === 0 ? 0 : (100 * nS) / trS;
        return pdi + ndi === 0 ? 0 : (100 * Math.abs(pdi - ndi)) / (pdi + ndi);
    };
    dx[n] = calcDx();
    for (let i = n + 1; i < L; i++) {
        trS = trS - trS / n + tr[i];
        pS = pS - pS / n + pdm[i];
        nS = nS - nS / n + ndm[i];
        dx[i] = calcDx();
    }
    let s = 0;
    for (let i = n; i <= 2 * n - 1; i++) s += dx[i];
    let v = s / n;
    o[2 * n - 1] = v;
    for (let i = 2 * n; i < L; i++) {
        v = (v * (n - 1) + dx[i]) / n;
        o[i] = v;
    }
    return o;
}

// Highest / lowest of the PREVIOUS n values (today excluded), so a breakout test is not trivial.
export function rollMaxPrev(a, n) {
    const o = nulls(a.length);
    for (let i = n; i < a.length; i++) {
        let m = -Infinity;
        for (let j = i - n; j < i; j++) if (a[j] > m) m = a[j];
        o[i] = m;
    }
    return o;
}

export function rollMinPrev(a, n) {
    const o = nulls(a.length);
    for (let i = n; i < a.length; i++) {
        let m = Infinity;
        for (let j = i - n; j < i; j++) if (a[j] < m) m = a[j];
        o[i] = m;
    }
    return o;
}

export function roc(a, n) {
    const o = nulls(a.length);
    for (let i = n; i < a.length; i++) o[i] = a[i] / a[i - n] - 1;
    return o;
}
```
#### server\features\backtest\v2\strategies.js
```js
// server/features/backtest/v2/strategies.js
// Five strategies. Every indicator has one stated purpose. Parameter grids are SMALL on purpose
// (fewer knobs = less overfitting). Grids are tuned on train/validation data only (see validate.js).

import { sma, ema, rsi, atr, adx, rollMaxPrev, rollMinPrev, roc } from './ind.js';

const ok = (...v) => v.every((x) => x !== null && x !== undefined);

function baseArrays(ctx) {
    const { closes, highs, lows } = ctx;
    return { atr14: atr(highs, lows, closes, 14) };
}

// 1) BASELINE: your existing rules.js signal. bullish = enter, bearish = exit. No stops. Not tuned.
const baseline = {
    id: 'baseline',
    name: 'Baseline (rules.js)',
    grid: { v: [1] },
    build(ctx) {
        const cache = (ctx.sigCache ||= new Map()); // shared across runs so each day is computed once
        const bias = (i) => {
            if (!cache.has(i)) cache.set(i, ctx.computeSignal(ctx.candles.slice(0, i + 1), { symbol: '', name: '' }).bias);
            return cache.get(i);
        };
        return {
            entry: (i) => i >= 209 && bias(i) === 'bullish',
            exit: (i) => bias(i) === 'bearish',
            atr: null, stopAtr: null, trailAtr: null, maxHold: null,
        };
    },
};

// 2) TREND FOLLOWING
//   long SMA = is the long-term trend up?   EMA20 > EMA50 = is the medium trend up?
//   ADX = is the trend strong enough to trust (filters sideways noise)?   ATR trailing stop = let winners run, cut losers.
const trend = {
    id: 'trend',
    name: 'Trend following',
    grid: { trendLen: [100, 200], adxMin: [15, 20, 25], trailAtr: [2.5, 3.5] },
    build(ctx, p) {
        const { closes, highs, lows } = ctx;
        const longMa = sma(closes, p.trendLen), eF = ema(closes, 20), eS = ema(closes, 50);
        const adxA = adx(highs, lows, closes, 14);
        const { atr14 } = baseArrays(ctx);
        return {
            entry: (i) => ok(longMa[i], eF[i], eS[i], adxA[i], atr14[i]) &&
                closes[i] > longMa[i] && eF[i] > eS[i] && adxA[i] > p.adxMin,
            exit: (i) => ok(eF[i], eS[i]) && eF[i] < eS[i],
            atr: atr14, stopAtr: p.trailAtr, trailAtr: p.trailAtr, maxHold: null,
        };
    },
};

// 3) MOMENTUM (breakout)
//   ROC > 0 = positive medium-term momentum.   Close above the N-day high = breakout.
//   Volume above its 20-day average = confirmation (filters false breakouts).   Exit under the shorter N-day low or ATR trail.
const momentum = {
    id: 'momentum',
    name: 'Momentum breakout',
    grid: { lookback: [60, 120], breakout: [55, 100], trailAtr: [3, 4] },
    build(ctx, p) {
        const { closes, highs, lows, vols } = ctx;
        const r = roc(closes, p.lookback);
        const hi = rollMaxPrev(closes, p.breakout);
        const lo = rollMinPrev(closes, Math.round(p.breakout / 2));
        const av = sma(vols, 20);
        const { atr14 } = baseArrays(ctx);
        return {
            entry: (i) => ok(r[i], hi[i], av[i], atr14[i]) && r[i] > 0 && closes[i] > hi[i] && vols[i] > av[i],
            exit: (i) => ok(lo[i]) && closes[i] < lo[i],
            atr: atr14, stopAtr: p.trailAtr, trailAtr: p.trailAtr, maxHold: null,
        };
    },
};

// 4) MEAN REVERSION (buy dips inside an uptrend)
//   Short RSI very low = short-term oversold.   Close above SMA200 = only buy dips in long-term uptrends.
//   Exit when RSI recovers, with a fixed ATR stop and a time limit (dips that do not bounce are abandoned).
const meanrev = {
    id: 'meanrev',
    name: 'Mean reversion',
    grid: { rsiEntry: [20, 30], rsiExit: [55, 65], stopAtr: [2, 3] },
    build(ctx, p) {
        const { closes } = ctx;
        const r = rsi(closes, 5), s200 = sma(closes, 200);
        const { atr14 } = baseArrays(ctx);
        return {
            entry: (i) => ok(r[i], s200[i], atr14[i]) && r[i] < p.rsiEntry && closes[i] > s200[i],
            exit: (i) => ok(r[i]) && r[i] > p.rsiExit,
            atr: atr14, stopAtr: p.stopAtr, trailAtr: null, maxHold: 15,
        };
    },
};

// 5) REGIME-AWARE HYBRID
//   Market regime comes from an equal-weight index of the stock universe (causal):
//     bull = index > SMA200 and SMA50 > SMA200,  bear = index < SMA200 and SMA50 < SMA200,  else sideways.
//   bull -> trend entries, sideways -> mean-reversion entries, bear -> stay in cash (and exit).
//   A position is exited by the rule of the sub-strategy that opened it.
const hybrid = {
    id: 'hybrid',
    name: 'Regime-aware hybrid',
    grid: { adxMin: [15, 20], rsiEntry: [25, 30], trailAtr: [3, 4] },
    build(ctx, p) {
        const t = trend.build(ctx, { trendLen: 200, adxMin: p.adxMin, trailAtr: p.trailAtr });
        const m = meanrev.build(ctx, { rsiEntry: p.rsiEntry, rsiExit: 60, stopAtr: 2.5 });
        const regime = ctx.regime;
        let type = null; // which sub-strategy opened the current position
        return {
            entry: (i) => {
                const g = regime ? regime[i] : null;
                if (g === 'bull' && t.entry(i)) { type = 'trend'; return true; }
                if (g === 'side' && m.entry(i)) { type = 'meanrev'; return true; }
                return false;
            },
            exit: (i) => {
                if (regime && regime[i] === 'bear') return true;
                return type === 'meanrev' ? m.exit(i) : t.exit(i);
            },
            // the engine reads the stop settings once per trade from these (trend settings; mean-rev uses time exit)
            atr: t.atr, stopAtr: p.trailAtr, trailAtr: p.trailAtr, maxHold: null,
        };
    },
};

export const STRATEGIES = [baseline, trend, momentum, meanrev, hybrid];
```
#### server\features\backtest\v2\pipeline.js
```js
// server/features/backtest/v2/pipeline.js
// Orchestrates the whole experiment. Used by run.js (real data) and test.js (synthetic data).

import { runSegment, buyAndHold } from './engine.js';
import { STRATEGIES } from './strategies.js';
import { buildMarketProxy, regimeSeries, regimeFor, makeCuts, makeSegments, selectParams } from './validate.js';
import { aggregate } from './report.js';

export const DEFAULT_CFG = { capital: 100000, fee: 0.001, slip: 0.0005, riskPct: null, cooldown: 3 };

export const LIMITATIONS = [
    'The stocks are today\'s large caps, so the universe has survivorship bias (companies that did badly and dropped out are missing).',
    'The test window is one ~2 year market phase. Results can differ in other phases. The sign-test p-values treat stocks as independent, but large caps move together, so they are optimistic.',
    'The market regime comes from an equal-weight index of the same universe, not from the official Nifty 50 index.',
    'Prices come from Upstox daily candles. Corporate-action adjustment is not verified here (see dataWarnings in the JSON).',
    'Slippage and fees are simple fixed percentages. No taxes, no market impact, and each stock is traded alone with 100% of its capital (no portfolio-level risk sizing unless --risk is used).',
    'Idle cash earns 0%, so strategies that are often out of the market are penalised against buy-and-hold in rising markets. Look at Sharpe, Sortino and drawdown, not only return.',
    'The 9-out-of-10 outperformance goal was NOT used to select anything. Strategy and parameters were chosen on train/validation data only, and the test period was run once at the end.',
];

export function runExperiment({ universe, computeSignal, testYears = 2, valYears = 2, cfg = DEFAULT_CFG, log = () => {}, original10 = [] }) {
    const symbols = Object.keys(universe);
    const lastDate = symbols.map((s) => universe[s][universe[s].length - 1].date).sort().pop();
    const cuts = makeCuts(lastDate, testYears, valYears);
    const regimeByDate = regimeSeries(buildMarketProxy(universe));

    const stocks = symbols.map((symbol) => {
        const candles = universe[symbol];
        const ctx = {
            candles, closes: candles.map((c) => c.close), highs: candles.map((c) => c.high),
            lows: candles.map((c) => c.low), vols: candles.map((c) => c.volume),
            regime: regimeFor(regimeByDate, candles), computeSignal,
        };
        return { symbol, ctx, segs: makeSegments(candles, cuts) };
    }).filter((s) => s.segs.train && s.segs.val && s.segs.test);
    if (stocks.length === 0) throw new Error('No stock has enough history for train, validation and test.');

    // The selection step receives stocks WITHOUT the test segment.
    const selectionView = stocks.map((s) => ({ symbol: s.symbol, ctx: s.ctx, segs: { train: s.segs.train, val: s.segs.val } }));

    const outStrategies = [];
    const curves = { bh: {}, strategies: {} };
    const bhBy = { train: {}, val: {}, test: {} };

    for (const def of STRATEGIES) {
        log(`Selecting parameters for ${def.name} (train/validation only)...`);
        const selection = selectParams(def, selectionView, cfg);
        const perStock = { train: [], val: [], test: [] };
        curves.strategies[def.id] = {};
        for (const part of ['train', 'val', 'test']) {   // the test part is run exactly once, with the final parameters
            for (const s of stocks) {
                const [a, b] = s.segs[part];
                const m = runSegment(s.ctx.candles, def.build(s.ctx, selection.params), a, b, cfg);
                if (!bhBy[part][s.symbol]) bhBy[part][s.symbol] = runSegment(s.ctx.candles, buyAndHold(), a, b, cfg);
                const bh = bhBy[part][s.symbol];
                if (part === 'test') {
                    curves.strategies[def.id][s.symbol] = m.equity;
                    curves.bh[s.symbol] = bh.equity;
                }
                perStock[part].push({ symbol: s.symbol, m, bh });
            }
        }
        const agg = { train: aggregate(perStock.train), val: aggregate(perStock.val), test: aggregate(perStock.test) };
        const orig = original10.length ? aggregate(perStock.test.filter((r) => original10.includes(r.symbol))) : null;
        outStrategies.push({ id: def.id, name: def.name, params: selection.params, selection, aggregate: agg, originalTen: orig, perStock });
    }

    const best = outStrategies.reduce((b, s) => (s.selection.valScore > b.selection.valScore ? s : b), outStrategies[0]);

    return {
        meta: {
            generatedOn: new Date().toISOString().slice(0, 10), cfg, cuts, testYears, valYears,
            stocksUsed: stocks.map((s) => s.symbol), stocksSkipped: symbols.filter((s) => !stocks.find((x) => x.symbol === s)),
            dataFrom: stocks.map((s) => s.ctx.candles[0].date).sort()[0], dataTo: lastDate,
        },
        selectedByValidation: { id: best.id, name: best.name },
        strategies: outStrategies,
        limitations: LIMITATIONS,
        _curves: curves,
    };
}

// JSON for the dashboard: metrics only, no heavy curves/trade lists.
export function toDashboardJson(out) {
    const slim = (r) => ({ symbol: r.symbol, strategy: strip(r.m), buyAndHold: strip(r.bh) });
    const strip = (m) => { const { trades, equity, ...rest } = m; return { ...rest, tradeCount: trades.length }; };
    return {
        meta: out.meta, selectedByValidation: out.selectedByValidation, limitations: out.limitations,
        strategies: out.strategies.map((s) => ({
            id: s.id, name: s.name, params: s.params, selection: { trainScore: s.selection.trainScore, valScore: s.selection.valScore, combosTried: s.selection.combosTried },
            aggregate: s.aggregate, originalTen: s.originalTen,
            perStock: { train: s.perStock.train.map(slim), val: s.perStock.val.map(slim), test: s.perStock.test.map(slim) },
        })),
    };
}
```
Open items to judge from the code above: price adjustment, survivorship, per-stock averages, idle cash, test-period use.

## 7. Automated tests
AUTHOR-REPORTED (not re-run here): 20 test files exited 0 against a temp DB copy; no FAIL lines in the last 12 lines of each output.
Test files that mention the newer modules (empty = still no coverage):
    (none found)
ml-service/test_service.py covers:
    ml-service\test_service.py:32: def test_parse_rss():
    ml-service\test_service.py:40: def test_analyzer():
    ml-service\test_service.py:49: def test_labels_and_empty():
signals/test.js test 16 claim: NOT re-run here, so the old failure claim is not repeated.

## 8. Git and database findings
git ls-files server/data:
    (no output)
git log --all --oneline -- server/data:
    (no output)
git ls-files *.db:
    (no output)
git log --all --oneline -- *.db:
    (no output)
tracked .env files (no output = none):
    (no output)
tracked ml-service data or chroma_db (first 5):
    ml-service/data/BHARTIARTL.csv
    ml-service/data/HDFCBANK.csv
    ml-service/data/HINDUNILVR.csv
    ml-service/data/ICICIBANK.csv
    ml-service/data/INFY.csv
    ml-service/data/ITC.csv
    ml-service/data/LT.csv
    ml-service/data/RELIANCE.csv
    ml-service/data/SBIN.csv
    ml-service/data/TCS.csv
Note: "no output" for git log means no commit in ANY ref touched that path. Local-only or rewritten history cannot be ruled out from here.

## git status --short
    ?? QUANTSENTINEL_7_FEATURE_VERIFICATION.md
    ?? backtest-v2-report.ORIGINAL.md
    ?? backtest-v2-report.html
    ?? backtest-v2.ORIGINAL.json
    ?? schema-summary.mjs
