# QuantSentinel-AI — Project Status & Demonstration Guide

**Last Updated:** 2026-12-05  
**Target Submission Date:** 10 December 2026  

---

## 1. End-to-End Integration Verification Matrix (Phase 2)

| Integration Flow | Status | Verification Evidence |
|---|---|---|
| **React → Node.js** | **Working but partially verified** | `npm run build` (`vite build`) passed (`24.91s`, 3,672 modules); frontend math suites pass (`26/26` assertions across 5 files); Node endpoints verified directly via HTTP (`200 OK`). **Browser DOM/click check not completed** (browser subagent quota error `429`). |
| **Node.js → FastAPI** | **Working and verified** | Live E2E call `POST /api/chat` retrieved 3 RAG hits from FastAPI (`ragAvailable: true`, `ragSources: ['glossary.md', 'backtest-results.json', 'backtest-v2.json']`), and `GET /api/consensus/TCS` returned `200 OK` from Node → FastAPI. |
| **Market Data → LSTM** | **Working and verified** | CSV OHLCV data (`ml-service/data/*.csv`) loaded and validated in `lstm_api.py`; `GET /lstm/predict?symbol=TCS` returned `probUp: 0.4353, asOf: "2026-12-01"`; `GET /lstm/results` returned 10-stock 11-fold walk-forward results (`avg: 0.5064`). |
| **News → FinBERT** | **Working and verified** | Live E2E `GET /sentiment?company=Tata+Consultancy+Services&must=TCS&limit=3` fetched 3 Google News RSS items and scored them via `ProsusAI/finbert` (`available: true, label: "Neutral", score: 0.0773`); unit tests verify `Unavailable` state when 0 headlines match. |
| **RAG → Quanty** | **Working and verified** | `ml-service/chroma_db/` indexed (`38` chunks via `rag.index()`, including HITL reviews); live E2E `POST /api/chat` returned `ragAvailable: true`, `ragSources` populated, and non-empty Groq response grounded in retrieved notes (`200 OK`). |
| **Agents → LangGraph** | **Working and verified** | Live E2E ran the 5-node weighted graph (`lstm -> sentiment -> risk -> rag -> decide`) cleanly with learned v2 weights (`rules=0.4576, Weighted bullish score=0.6279, riskStatus=approved`) and independent Risk Guardrail veto (`R in {0,1}`); `consensus/test.js` (`3/3`) & `test_service.py` (`7/7`) pass. |
| **Signals → HITL** | **Working and verified** | Stage-1 (`processor.js`: duplicates 409, `agree`/`disagree`/`uncertain`, provenance, validation queue), Stage-1b (`signal-review-hitl` in ChromaDB), and Stage-2 controlled weight adaptation (`learner.js`: chronological 60/40 eval, `[0.15, 0.65]` bounds, degraded holdout rejection, rollback) pass `feedback/test.js` (`3/3`), `learningTest.js` (`7/7`), and live E2E. |
| **Backtest → Frontend** | **Working and verified** | Generated `backtest-v2-series.json` (8.77 MB) matching `backtest-v2.json` 100%; live `GET /api/backtest-v2` returned `series.available: true`; `GET /api/backtest-v2/series/baseline/test/TCS` returned `497` dates and `18` trades (`200 OK`). |
| **SQLite Persistence** | **Working and verified** | Tested with isolated temporary DBs (`QS_DB_PATH`, `QS_FEEDBACK_DB_PATH`): portfolio transactions, weighted-avg holdings, alerts, goals, assistant memory/profile, paper account, price cache, and signal feedback all persist across connections. |
| **Portfolio → Risk Analytics** | **Working and verified** | Live E2E `POST /api/portfolio/transactions` (`TCS`, `BUY 5`) followed by `GET /api/portfolio/holdings` and `GET /api/data/portfolio-analytics` returned `hasData: true, series: true, risk: true` using cached/fetched Upstox daily closes. |

---

## 2. Prioritised Remaining Problems (Phase 4)

| Priority | Problem | Affected Module | Evidence | Academic / Technical Importance | Est. Effort | Recommended Solution |
|---|---|---|---|---|---|---|
| **P1 (High)** | Live Chrome UI verification not completed | Frontend (`src/`) | `browser` subagent returned `RESOURCE_EXHAUSTED (429)` on Dec 3 | High (Demo & UI assurance) | 15–20 min manual walkthrough | Open `http://localhost:5173` in Chrome with Node + FastAPI running and inspect every page, chart, and theme toggle. |
| **P2 (High)** | IEEE paper LaTeX PDF not compiled locally | `paper/QuantSentinel-AI_IEEE_Paper.tex` | `where.exe pdflatex xelatex tectonic` returned no compiler installed | Critical (Academic submission) | 10 min on Overleaf | Upload `paper/QuantSentinel-AI_IEEE_Paper.tex` (now self-contained with native TikZ Fig. 1) to Overleaf and compile PDF. |
| **P3 (Medium)** | Hybrid strategy sideways leg inherits trend ATR trail and omits 15-day maxHold | `server/features/backtest/v2/strategies.js` | Documented in `backtest-v2-diagnostics/code-audit.md` item #5 | Medium (Academic honesty) | 1 hr (+ full rerun) | Do NOT silently alter without regenerating `backtest-v2.json`; disclose honestly in paper Limitations (already added). |
| **P4 (Medium)** | Viva presentation slides still out of sync with repo metrics | `Downloads/Project QuantSentinel -AI Presentation 2.docx` | Old stack/target claims | High (Final viva demo) | 20–30 min | Sync slides to verified metrics (`50.64%` LSTM, Backtest V2 `-2.9%` to `-10.9%`, Upstox EOD, 5-node LangGraph, SQLite HITL->ChromaDB). |
| **P5 (Low)** | Vite production bundle single JS chunk ~2.05 MB | `src/App.jsx`, `vite.config.js` | `vite build` chunk size warning (`2,046.93 kB`) | Low (Performance optimization) | 30 min | Optional `React.lazy()` + `Suspense` route splitting. |
| **P6 (Medium)** | Stale demo/offline labels in `AboutSettings.jsx` | `src/pages/settings/AboutSettings.jsx` | Shows `Sample / Demo Data` & `Backend API: Not Connected` | Medium (Demo accuracy) | 20 min | Wire live `/api/health` and `:8000/health` checks in `AboutSettings.jsx`. |

*(Completed since prior snapshot: Risk Guardrail node $R \in \{0,1\}$ wired into LangGraph consensus + `ConsensusPage.jsx`, and HITL `feedback.db` reviews indexed into ChromaDB RAG `signal-review-hitl`.)*

---

## 3. Final Project Demonstration Checklist (Phase 6)

| # | Feature | Ready? | Required Services | Required Data | Known Limitations | Expected Output & Evidence |
|---|---|---|---|---|---|---|
| **1** | **Application startup** | **Yes** | Node (`:3001`), Python venv (`:8000`), Vite (`:5173`) | `server/.env` (`GROQ_API_KEY`) | 3 terminals must be started; port `3001` from `.env` | Health 200 on `:3001/api/health` and `:8000/health` (verified in E2E run). |
| **2** | **Dashboard** | **Yes (code/API)** | Node + FastAPI | Portfolio SQLite, Upstox EOD, Google News | EOD prices only; manual Chrome check needed | Portfolio KPIs, 5 indices, index chart, FinBERT panel (`DashboardPage.jsx`). |
| **3** | **Market data** | **Yes** | Node (`:3001`) | Internet access to Upstox public API / SQLite cache | End-of-day closes only; no live intraday ticks | Real index & NSE equity closes (`marketdata/test.js` 10/10 pass). |
| **4** | **LSTM predictions** | **Yes** | FastAPI (`:8000`) | `ml-service/data/*.csv`, `lstm-results.json` | 50.64% avg accuracy (< 50.88% majority baseline); not predictive | Next-day probability gauge + 10-stock walk-forward comparison (`PredictionPage.jsx`, E2E verified). |
| **5** | **FinBERT news sentiment** | **Yes** | FastAPI (`:8000`) | Internet access to Google News RSS + HuggingFace cache | 7-day headline window; returns `Unavailable` if 0 headlines | Per-headline FinBERT scores + aggregate mood (`NewsSentimentPanel.jsx`, E2E verified). |
| **6** | **Quanty AI assistant** | **Yes** | Node (`:3001`) + FastAPI (`:8000`) | `GROQ_API_KEY`, ChromaDB (`38` chunks), SQLite | Falls back gracefully without RAG notes if `:8000` is off | Answers grounded in RAG + portfolio with source badges (`QuantyAssistant.jsx`, E2E verified). |
| **7** | **LangGraph consensus** | **Yes** | Node (`:3001`) + FastAPI (`:8000`) | Upstox EOD + CSVs + Google News + ChromaDB | LSTM vote excluded unless walk-forward edge > 2 pp; Risk Guardrail vetoes on ATR>3.5%, Vol>35%, DD<-15% | 4 cards (Rules, LSTM, News, Risk Guardrail `R ∈ {0,1}`) + verdict + notes (`ConsensusPage.jsx`, E2E verified). |
| **8** | **Backtesting (V2)** | **Yes** | Node (`:3001`) | `backtest-v2.json` + `backtest-v2-series.json` | Negative test returns (`-2.9%` to `-10.9%`); survivorship bias; 0% idle cash | Strategy tables, single & multi-strategy equity/drawdown charts, trade log (`BacktestPage.jsx`, E2E verified). |
| **9** | **Signal Review (HITL)** | **Yes** | Node (`:3001`) (+ `:8000` optional) | `server/data/feedback.db`, ChromaDB | Contextual RAG recall only; does not retrain neural weights | Agree/disagree + note persisted in SQLite & synced to ChromaDB (`FeedbackPage.jsx`, `SignalsPage.jsx`, `feedback/test.js` 3/3 pass). |
| **10** | **Portfolio analytics** | **Yes** | Node (`:3001`) | `server/data/quantsentinel.db` + Upstox EOD | Requires transactions; shows Unavailable if <2 days | Weighted-avg holdings, P&L, NIFTY 50 monthly comparison (`analyticsMath.test.js`, E2E verified). |
| **11** | **Risk analytics** | **Yes** | Node (`:3001`) | Holdings + >=30 trading days of Upstox EOD | Needs >=30 days for Vol/Sharpe/MDD/Beta | Volatility, max drawdown, Sharpe, beta, stress tests, position sizer (`riskMath.test.js` 5/5 pass, E2E verified). |
| **12** | **Project Progress** | **Yes** | Node (`:3001`) | `PROJECT_PROGRESS.json` + `docs/*` | Manual Chrome DOM check pending | Live completion control centre, 20 module gates, 172 test rollup, functional doc inspector (`/api/progress`, `progress/test.js` pass). |
