# QuantSentinel-AI — Implementation & Verification Report

**Date:** 2026-12-05  
**Branch:** `main` (based on commit `86485eb`)  

---

## 1. Features Inspected

All major subsystems were inspected directly in the repository before making changes:

1. **Backtest V2 Engine & Dashboard:** `server/features/backtest/v2/{engine.js,validate.js,strategies.js,ind.js,pipeline.js,report.js,run.js,test.js,diagnostics/diagnose.js}`, `server/features/backtest/routes.js`, `src/features/backtest/{BacktestPage.jsx,backtestApi.js,backtestMath.js,backtestMath.test.js}`.
2. **LSTM Prediction:** `ml-service/lstm_eval.py`, `ml-service/lstm_api.py`, `ml-service/lstm-results.json`, `ml-service/requirements.txt`, `src/features/prediction/PredictionPage.jsx`.
3. **FinBERT News Sentiment & Dashboard:** `ml-service/main.py`, `ml-service/news.py`, `ml-service/sentiment.py`, `src/components/NewsSentimentPanel.jsx`, `src/features/dashboard/DashboardPage.jsx`.
4. **Quanty AI Assistant & RAG:** `ml-service/rag.py`, `ml-service/knowledge/{glossary.md,limits.md}`, `server/index.js`, `src/components/QuantyAssistant.jsx`.
5. **LangGraph Consensus:** `ml-service/consensus.py`, `server/features/consensus/routes.js`, `src/features/consensus/ConsensusPage.jsx`.
6. **Signal Review (Human-in-the-Loop):** `server/features/feedback/routes.js`, `src/features/feedback/FeedbackPage.jsx`, `src/features/signals/SignalsPage.jsx`.
7. **Navigation, Notifications, Theme & Configuration:** `src/App.jsx`, `src/components/Sidebar.jsx`, `src/components/TopNavbar.jsx`, `src/pages/settings/NotificationsSettings.jsx`, `src/index.css`, and frontend API helpers under `src/`.

---

## 2. Problems Identified

1. **Missing `backtest-v2-series.json`:** `server/features/backtest/v2/run.js` and `pipeline.js` wrote `backtest-v2.json` (metrics only) and did not emit `backtest-v2-series.json`, causing `/api/backtest-v2` to report `series.available: false` and hiding equity curves, drawdown curves, and trade history on the dashboard.
2. **Trade Schema Mismatch in Backtest V2 UI:** `engine.js` produced trade objects with `{ returnPct, days, reason }`, whereas `BacktestPage.jsx` `TradesTab` read `{ return, holdDays, exitReason }`.
3. **Inaccurate `MethodTab` Caption:** `BacktestPage.jsx` stated `"The results file does not say which period this block covers"` for `originalTen`, even though `pipeline.js` explicitly computes `originalTen` over `perStock.test`.
4. **RAG Source Attribution Formatting Bug:** `server/index.js` line 229 concatenated `` `n\nKnowledge-base notes consulted:` `` (a stray `n` before the newline) and omitted `ragSources` / `ragAvailable` from the JSON response.
5. **Consensus UI Rendering Bugs:**
   - `ConsensusPage.jsx` rendered raw `JSON.stringify(r)` for rule reasons (`{ rule, text, effect }`) instead of formatted rule tags/text.
   - `ConsensusPage.jsx` card title ended with `"Why the rules said "` (missing the bias value).
   - `ml-service/consensus.py` `sentiment_node` performed an HTTP loopback request to `http://127.0.0.1:8000/sentiment` inside the same server process, risking deadlock on a single-worker Uvicorn process.
6. **Unavailable News Labeled as Neutral:** `ml-service/main.py` `/sentiment` returned `label: "Neutral", score: 0.0` when 0 relevant headlines were found, blurring missing news with neutral sentiment.
7. **Missing Dependencies in `ml-service/requirements.txt`:** Only 4 packages were listed (`fastapi`, `uvicorn`, `transformers`, `torch`); `numpy`, `pandas`, `chromadb`, `sentence-transformers`, `langgraph`, `pydantic`, `httpx`, `pytest` were missing.
8. **Navigation, Quanty Routing & Notifications Gaps:**
   - `Sidebar.jsx` lacked links for `consensus` (`Consensus`) and `review` (`Signal Review`), and `TopNavbar.jsx` `TITLES` omitted `consensus`, `review`, and `prediction`.
   - `TopNavbar.jsx` had no alert/notification dropdown.
   - `NotificationsSettings.jsx` contained hardcoded fake US-stock notification history (`NVDA BUY at $875`, `AAPL crossed $195`) instead of real user-triggered/local history.
   - `QuantyAssistant.jsx` `NAV_COMMANDS` was missing `backtest`, `prediction`, `consensus`, `review`, `paper`, `guide`, `caution`, and `profile`.
   - `SignalsPage.jsx` did not embed `FeedbackButtons` in the signal detail drawer.
9. **Light Theme CSS Overrides:** `src/index.css` forced dark `--bg-primary` / `--gradient-card` variables even when Ant Design switched to light mode.
10. **Hardcoded `localhost` URLs & Missing Automated Tests:** All feature API modules hardcoded `http://localhost:3001` or `http://localhost:8000`, and `lstm_api`, `rag`, `consensus`, and `feedback` routes lacked automated tests.

---

## 3. Changes Implemented

### Backtest V2 & Dashboard
- Updated `server/features/backtest/v2/pipeline.js` (`toSeriesJson(out)`) and `run.js` to capture per-strategy, per-period (`train`, `val`, `test`), per-stock equity curves and normalized trade lists (`entryDate`, `exitDate`, `entryPrice`, `exitPrice`, `qty`, `pnl`, `return`, `holdDays`, `exitReason`).
- Created `server/features/backtest/v2/generateSeries.js` and generated `backtest-v2-series.json` (8.77 MB) directly from the cached Upstox candles in `backtest-cache/*.json` and the stored parameters in `backtest-v2.json`, asserting 100% metric reproduction before writing (`backtest-v2.json` was left untouched).
- Fixed the trade field mismatch (`returnPct`/`days`/`reason` vs `return`/`holdDays`/`exitReason`), added `Qty` and `P&L` columns to `TradesTab`, added a `Compare all strategies` mode (`compareStrategyRows` in `src/features/backtest/backtestMath.js`) in `ChartsTab` to plot all 5 strategies alongside Buy & Hold on consistent dates, corrected the `originalTen` test-period caption, and documented individual-stock vs portfolio metrics, 0% idle cash, survivorship bias, and unverified corporate-action limits in `src/features/backtest/BacktestPage.jsx`.
- Improved `src/components/NewsSentimentPanel.jsx` and `src/features/dashboard/DashboardPage.jsx` with Retry actions, freshness timestamps, Ant Design token-aware surface styling, and explicit "News Unavailable" state distinct from "Neutral".

### ML Service, RAG, Consensus & Signal Review
- Updated `ml-service/requirements.txt` with all runtime and test dependencies.
- Updated `ml-service/main.py` (`score_company_news`, `fetched_at` UTC timestamp, `available: False, label: "Unavailable", score: None` when no headlines are found, and `POST` in CORS `allow_methods`).
- Updated `ml-service/consensus.py` `sentiment_node` to call `score_company_news` in-process instead of an HTTP loopback request to `127.0.0.1:8000`.
- Updated `ml-service/lstm_api.py` with CSV column/numeric validation, minimum labeled training sequence count (`>= 250`), finite probability validation, `generatedAt`, and `confidenceMargin`.
- Updated `src/features/prediction/PredictionPage.jsx` to show Retry, data staleness notice (`> 4 days`), uncalibrated margin badge, and the 10-stock walk-forward benchmark table from `/lstm/results`.
- Fixed `server/index.js` RAG footer formatting (`\n\nKnowledge-base notes consulted: ...`), configurable `ML_SERVICE_URL`, and `ragSources` / `ragAvailable` response fields; updated `ml-service/rag.py` to also index concise `backtest-v2.json` strategy summaries; and rendered RAG source attribution pills and offline RAG notice in `src/components/QuantyAssistant.jsx`.
- Fixed `src/features/consensus/ConsensusPage.jsx` rule-reason rendering, title formatting, Retry button, and honest agent metadata/unavailable states.
- Updated `server/features/feedback/routes.js` to accept injectable `dbPath` / `QS_FEEDBACK_DB_PATH` with clearer 400 validation errors, updated `src/features/feedback/FeedbackPage.jsx`, and embedded `FeedbackButtons` directly into `src/features/signals/SignalsPage.jsx` stock detail drawers.
- Added injectable dependencies (`fetchEquities`, `fetchCandles`, `getToday`, `runMlConsensus`, `mlUrl`) to `server/features/consensus/routes.js` for isolated testing.

### Navigation, Notifications, Theme & Configuration
- Created `src/services/config.js` (`API_URL`, `ML_URL` via `import.meta.env.VITE_API_URL` / `VITE_ML_URL`) and updated all frontend API helpers and components to use it.
- Added `Consensus` (`consensus`) and `Signal Review` (`review`) to `src/components/Sidebar.jsx` and missing page titles (`consensus`, `review`, `prediction`) to `src/components/TopNavbar.jsx`.
- Added a real Alerts notification badge and dropdown in `src/components/TopNavbar.jsx` backed by `/api/portfolio/alerts`.
- Removed fake US-stock sample notifications from `src/pages/settings/NotificationsSettings.jsx` and persisted user-triggered notifications in `localStorage`.
- Expanded `NAV_COMMANDS` in `src/components/QuantyAssistant.jsx` for all app pages.
- Added `[data-theme="light"]` CSS variable overrides in `src/index.css` synced from `src/App.jsx`.

---

## 4. Files Modified

- `ml-service/consensus.py`
- `ml-service/lstm_api.py`
- `ml-service/main.py`
- `ml-service/rag.py`
- `ml-service/requirements.txt`
- `ml-service/test_service.py`
- `server/features/backtest/v2/pipeline.js`
- `server/features/backtest/v2/run.js`
- `server/features/backtest/v2/test.js`
- `server/features/consensus/routes.js`
- `server/features/feedback/routes.js`
- `server/index.js`
- `src/App.jsx`
- `src/components/NewsSentimentPanel.jsx`
- `src/components/QuantyAssistant.jsx`
- `src/components/Sidebar.jsx`
- `src/components/TopNavbar.jsx`
- `src/features/backtest/BacktestPage.jsx`
- `src/features/backtest/backtestApi.js`
- `src/features/backtest/backtestMath.js`
- `src/features/backtest/backtestMath.test.js`
- `src/features/consensus/ConsensusPage.jsx`
- `src/features/dashboard/DashboardPage.jsx`
- `src/features/feedback/FeedbackPage.jsx`
- `src/features/marketdata/dataApi.js`
- `src/features/paper/paperApi.js`
- `src/features/prediction/PredictionPage.jsx`
- `src/features/profile/profileApi.js`
- `src/features/screener/screenerApi.js`
- `src/features/signals/SignalsPage.jsx`
- `src/features/signals/signalsApi.js`
- `src/index.css`
- `src/pages/settings/NotificationsSettings.jsx`
- `src/services/api.js`
- `src/services/portfolioApi.js`

---

## 5. Files Created

- `ACADEMIC_SUBMISSION_TRACKER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_STATUS.md`
- `QUANTSENTINEL_IMPLEMENTATION_REPORT.md`
- `SYNOPSIS_OBJECTIVE_AUDIT.md`
- `backtest-v2-series.json` (generated from `backtest-v2.json` parameters and `backtest-cache/*.json` via `generateSeries.js`)
- `paper/QuantSentinel-AI_IEEE_Paper.tex` (updated IEEEtran conference manuscript)
- `server/features/backtest/v2/generateSeries.js`
- `server/features/consensus/test.js`
- `server/features/feedback/test.js`
- `src/services/config.js`

*(Note: pre-existing untracked files from earlier work in the working tree—such as `backtest-v2-dashboard.json`, `server/features/backtest/v2/{dashboardRoutes.js,export-dashboard.js,test-dashboard.js}`, `src/features/backtest-v2/`, `*.bak`, and earlier audit notes—were preserved untouched.)*

---

## 6. Tests Executed and Actual Results

All tests below were executed **after the final code edits**:

### Node.js Backend & Frontend Calculation Suites (`23/23` suites passed — `0` failures)
| Suite | Result |
|---|---:|
| `server/db/testDb.js` | passed |
| `server/db/testPortfolioApi.js` | 11/11 passed |
| `server/db/testStockManagement.js` | 5/5 passed |
| `server/features/assistant/test.js` | 5/5 passed |
| `server/features/backtest/v2/diagnostics/test-diagnose.js` | 9/9 passed |
| `server/features/backtest/v2/test-dashboard.js` | passed |
| `server/features/backtest/v2/test.js` | 15/15 passed |
| `server/features/backtest/test.js` | 5/5 passed |
| `server/features/consensus/test.js` | 3/3 passed (with risk telemetry) |
| `server/features/feedback/test.js` | 3/3 passed (with RAG sync & offline fallback) |
| `server/features/marketdata/test.js` | 10/10 passed |
| `server/features/marketdata/testStock.js` | 2/2 passed |
| `server/features/paper/test.js` | 11/11 passed |
| `server/features/screener/test.js` | 6/6 passed |
| `server/features/signals/test.js` | 18/18 passed |
| `server/services/testCalculator.js` | 5/5 passed |
| `server/services/testPerformance.js` | 7/7 passed |
| `server/services/testGoalsAlerts.js` | 5/5 passed |
| `src/features/analytics/analyticsMath.test.js` | 5/5 passed |
| `src/features/backtest/backtestMath.test.js` | 5/5 passed |
| `src/features/backtest-v2/derive.test.js` | passed |
| `src/features/risk-manager/riskMath.test.js` | 5/5 passed |
| `src/features/screener/filters.test.js` | 2/2 passed |

### Python ML Service Suite (`7/7` tests passed)
Executed via `C:\venvs\qs-ml\Scripts\python.exe ml-service\test_service.py`:
- `test_parse_rss` — PASS
- `test_analyzer` — PASS
- `test_labels_and_empty` — PASS
- `test_health_and_sentiment_endpoints` — PASS (includes `Unavailable` check when 0 headlines match)
- `test_lstm_api_validation_and_prediction` — PASS (400/404/422 validation + synthetic 360-row training/prediction + `/lstm/results`)
- `test_rag_index_and_search_isolated` — PASS (isolated `EphemeralClient` ChromaDB index + SQLite HITL DB batch indexing + `POST /rag/feedback` upsert + search across `glossary.md`, `backtest-v2.json`, and `signal-review-hitl`)
- `test_consensus_decide_and_endpoint` — PASS (conflict, aligned-with-unavailable-agent, Risk Guardrail `R=1`/`R=0` veto, and 400 validation)

---

## 7. Build Status

- **`npm run build` (`vite build`):** **Succeeded** (`✓ 3671 modules transformed`, built in `20.35s`).
- Output bundle warning remains: `dist/assets/index-2AXWDSpJ.js` is `2,019.07 kB` (`602.38 kB` gzipped) because route code-splitting (`React.lazy`) is not configured.

## 7a. Knowledge Base (ChromaDB) Index Status

- Executed `rag.index()` against `ml-service/chroma_db/`: indexed **38 chunks** across `glossary.md`, `limits.md`, `backtest-results.json`, `backtest-v2.json`, and `signal-review-hitl`.
- Live E2E (`:3001` + `:8000` on isolated temp DBs): `GET /api/consensus/TCS` returned `200` (`asOf: "2026-12-04"`, `verdict: "No clear agreement"`, `riskStatus: "approved"`, `atrPct: 2.94`, `volPct: 29.35`, `ddPct: -9.89`, RAG note sources `['signal-review-hitl', 'limits.md']`); `/rag/search` and `/api/chat` (`ragAvailable: true`, `ragSources: ['backtest-v2.json']`) both returned `200`.

---

## 8. API Verification Status

Verified live startup and end-to-end HTTP flows using isolated temporary SQLite databases (`QS_DB_PATH`, `QS_FEEDBACK_DB_PATH`) with Node (`server/index.js` on port `3001`) and FastAPI (`uvicorn main:app --port 8000` in `C:\venvs\qs-ml`):

- `GET http://127.0.0.1:3001/api/health` → `200` (`status: "online"`)
- `GET http://127.0.0.1:8000/health` → `200` (`status: "ok"`)
- `POST /api/portfolio/transactions` (`TCS`, `BUY 5`) + `GET /api/portfolio/holdings` + `GET /api/data/portfolio-analytics` → `201` / `200` (`hasData: true, series: true, risk: true`)
- `POST /api/feedback` + `GET /api/feedback` → `200` (`{'ok': True, 'id': 1}`, count `1`)
- `GET http://127.0.0.1:3001/api/backtest-v2` → `200` (`series.available = True`)
- `GET http://127.0.0.1:3001/api/backtest-v2/series/baseline/test/TCS` → `200` (`dates = 497`, `trades = 18`)
- `GET http://127.0.0.1:8000/lstm/results` → `200` (`average.lstm = 0.5064`)
- `GET http://127.0.0.1:8000/lstm/predict?symbol=TCS` → `200` (`probUp = 0.4353`, `asOf = "2026-12-01"`)
- `GET http://127.0.0.1:8000/rag/search?q=maximum%20drawdown` → `200` (`hits = 1`, `['glossary.md']`)
- `POST http://127.0.0.1:3001/api/chat` (`What is maximum drawdown in Backtest V2?`) → `200` (`ragAvailable = true`, `ragSources = ['glossary.md', 'backtest-results.json', 'backtest-v2.json']`, Groq completion `239` chars)
- `GET http://127.0.0.1:8000/sentiment?company=Tata%20Consultancy%20Services&must=TCS&limit=3` → `200` (`available = true`, `headlines = 3`, `label = "Neutral"`, `score = 0.0773`)
- `GET http://127.0.0.1:3001/api/consensus/TCS` → `200` (`asOf = "2026-12-04"`, `rule = "bullish"`, `verdict = "No clear agreement"`)

---

## 9. Browser Verification Status

- **NOT COMPLETED:** Launching the `browser` subagent failed with `RESOURCE_EXHAUSTED (code 429): Individual quota reached`. Live Chrome DOM rendering, layout overlap inspection, chart interactions, and theme toggle behavior were therefore not verified in a real browser during this session.

---

## 10. Known Limitations

1. **Quantitative Results Are Negative/Mixed (Reported Honestly):**
   - In `backtest-v2.json`, all 5 strategies had negative average test-period returns (`-2.9%` to `-10.9%`) and profit factors `< 1.0`, underperforming equal-weight Buy & Hold (`+5.8%`).
   - In `ml-service/lstm-results.json`, 10-stock 11-fold walk-forward LSTM direction accuracy averaged `50.64%` vs `50.88%` for the majority-class baseline and `48.55%` for persistence.
2. **Backtest Data Limitations:**
   - **Survivorship bias:** Universe consists of 30 current NSE large-cap constituents.
   - **Corporate-action adjustment:** Upstox historical daily candles are not independently verified for splits/bonuses (flagged in `meta.dataWarnings`, e.g., `AXISBANK` 27.9% single-day move).
   - **Idle cash:** Cash earns `0%`, and metrics are individual-stock averages rather than dynamically rebalanced portfolio simulations.
3. **Data Freshness:** Market prices are end-of-day closes (not live ticks); `ml-service/data/*.csv` must be refreshed via `exportCandles.js` for newer LSTM dates.
4. **Bundle Size:** Single-chunk Vite production bundle (~2.01 MB minified) without code splitting.
5. **External Services Required at Runtime:** Quanty AI chat requires a valid `GROQ_API_KEY` in `server/.env`; `/sentiment` requires internet access to Google News RSS and Hugging Face (`ProsusAI/finbert`) on first download.

---

## 11. Remaining Tasks

1. Manually open `http://localhost:5173` in Chrome with Node (`:3001`) and FastAPI (`:8000`) running to inspect Dashboard, Backtest V2 (`Charts` and `Trades` tabs), Consensus, Signal Review, AI Prediction, AI Signals drawer, Notification bell, and Light/Dark theme toggle.
2. Upload `paper/QuantSentinel-AI_IEEE_Paper.tex` (with figures `fig1.png` and `fig2.png` from Overleaf) and compile the updated IEEE PDF (no local LaTeX compiler is installed).
3. Update viva slides (`Project QuantSentinel -AI Presentation 2.docx`) to reflect verified metrics (`50.64%` LSTM, Backtest V2 `-2.9%` to `-10.9%` vs `+5.8%` Buy & Hold) and `Upstox EOD` / `SQLite` architecture.
4. *(Optional)* Add an in-graph Risk Agent veto node in `ml-service/consensus.py`, embed HITL feedback notes into ChromaDB, and split Vite chunks with `React.lazy()`.

---

## 12. Exact Next Recommended Action

Start the backend (`npm run server`), ML service (`cd ml-service ; C:\venvs\qs-ml\Scripts\uvicorn.exe main:app --port 8000`), and frontend (`npm run dev`), then perform the 15-minute live Chrome walkthrough across every module listed in `PROJECT_STATUS.md` Section 3 before compiling `paper/QuantSentinel-AI_IEEE_Paper.tex` in Overleaf.
