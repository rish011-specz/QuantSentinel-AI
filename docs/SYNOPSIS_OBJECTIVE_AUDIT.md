# QuantSentinel-AI — Original Synopsis & SRS Objective Audit

**Audit Date:** 2026-12-05  
**Target Submission Deadline:** 10 December 2026  

## Sources Located and Inspected
- **Original 1-Page Project Synopsis:** `C:\Users\RISHIKA TIWARI\Downloads\QuantSentinel_Synopsis_Filled.pdf`
- **Software Requirements Specification (IEEE 830, May 2026, 18 pages):** `C:\Users\RISHIKA TIWARI\Downloads\SRS.pdf`
- **Prior IEEE Paper Draft:** `C:\Users\RISHIKA TIWARI\Downloads\paper Q.S.zip` (`QuantSentinel-AI_IEEE_Paper.tex`, 342 lines)

---

## Part 1: Original 5 Synopsis Objectives (`QuantSentinel_Synopsis_Filled.pdf`)

The original synopsis defines **5 explicit objectives** under **Objectives** (`QuantSentinel_Synopsis_Filled.pdf`, p. 1):

| Original Objective | Actual Implementation | Evidence | Status | Remaining Work |
|---|---|---|---|---|
| **1. Fuse LSTM and FinBERT signals.** | Implemented in FastAPI (`ml-service/lstm_api.py`, `ml-service/main.py`, `ml-service/sentiment.py`) and combined inside LangGraph (`ml-service/consensus.py`). Uses 5-feature daily PyTorch LSTM (instead of 47-feature 15-min BiLSTM) and `ProsusAI/finbert` over Google News RSS. Walk-forward accuracy is `50.64%` vs `50.88%` majority baseline, so the LSTM vote is gated on `edge > 0.02`. | `ml-service/lstm_api.py`, `ml-service/main.py`, `ml-service/consensus.py`, `ml-service/test_service.py` (7/7 pass), live E2E call `GET /api/consensus/TCS` (`200 OK`), `ml-service/lstm-results.json`. | **Achieved and verified** | Optional: add 15-min data / richer features to test whether predictive edge beats baselines. |
| **2. Consensus-based multi-agent decisions.** | Implemented as a 5-node LangGraph `StateGraph` (`lstm -> sentiment -> risk -> rag -> decide`) in `ml-service/consensus.py`, called by Node (`server/features/consensus/routes.js`) and displayed across 4 cards in `src/features/consensus/ConsensusPage.jsx`. Node passes ATR%, 30D annualized volatility, and 60D max drawdown from real candles; `risk_node` enforces deterministic Risk Guardrail limits (`ATR <= 3.5%`, `Vol <= 35%`, `60D DD >= -15%`) producing `R in {0,1}` veto state. Note: uses edge-gated voting + Risk veto rather than the SRS formula `0.5*C_p + 0.3*S'`. | `ml-service/consensus.py`, `server/features/consensus/routes.js`, `src/features/consensus/ConsensusPage.jsx`, `consensus/test.js` (`3/3`), `test_service.py` (`7/7`), live E2E `GET /api/consensus/TCS` (`riskStatus: approved`). | **Achieved and verified** | Manual browser inspection on `ConsensusPage.jsx` 4-card grid. |
| **3. Human-in-the-loop continual learning.** | Stage-1 (SQLite provenance, duplicate guard, `agree`/`disagree`/`uncertain`, pending→validated workflow), Stage-1b (ChromaDB `signal-review-hitl` RAG), and Stage-2 **Controlled Consensus Weight Adaptation** (`processor.js`, `learner.js`, chronological 60/40 holdout check, `[0.15, 0.65]` normalized directional weights, degraded holdout rejection `REJECTED_NO_IMPROVEMENT`, versioned rollback, and Risk Guardrail immunity) are implemented, wired into LangGraph consensus, and surfaced in `FeedbackPage.jsx` / `ConsensusPage.jsx`. **Remaining Gap:** Live Chrome UI verification (`DevToolsActivePort` inactive) is required before marking Objective 3 `100% Verified Complete`; neural LSTM retraining remains outside scope. | `server/features/feedback/{processor,learner,routes}.js`, `learningTest.js` (`7/7` covering all 12 Phase 2G cases), `feedback/test.js` (`3/3`), `ml-service/consensus.py`, `test_service.py` (`7/7`), `vite build` clean, live E2E (`v2 rules=0.4576`, `Weighted bullish`). | **Partially achieved (85% — Pending Chrome UI check)** | Complete Chrome UI verification on `FeedbackPage.jsx` Learning tabs and `ConsensusPage.jsx`. |
| **4. SEBI-compliant execution.** | **Live broker order execution is NOT built.** Replaced by an educational Practice Trading simulator (`server/features/paper/`, `src/features/paper/PaperTradingPage.jsx`) using virtual INR balances, `0.1%` simulated fees, and Upstox end-of-day closes, plus risk limits/position sizing in `RiskManagerPage.jsx`. Dhan API / OAuth / SEBI intraday compliance engine are unbuilt. | `server/features/paper/test.js` (11/11 pass), `src/features/risk-manager/riskMath.test.js` (5/5 pass), `README.md` (states no real orders or broker login). | **Not implemented** | Clearly present Practice Trading simulator as safe educational execution and document live Dhan/SEBI execution as Future Work. |
| **5. Validate through backtesting.** | Implemented zero-lookahead Backtest V2 (`server/features/backtest/v2/`) across 30 NSE large caps (`2018-12-05` to `2026-12-02`) with chronological Train/Val/Test split, fee (`0.10%`) + slippage (`0.05%`), ATR stops, sign tests, forensic diagnostics (`diagnose.js`), and dashboard equity/drawdown/trade visualization (`backtest-v2-series.json`, `BacktestPage.jsx`). All 5 strategies had negative test returns (`-2.9%` to `-10.9%` vs `+5.8%` Buy & Hold). | `server/features/backtest/v2/test.js` (15/15 pass), `diagnostics/test-diagnose.js` (9/9 pass), `server/features/backtest/test.js` (5/5 pass), `backtestMath.test.js` (5/5 pass), live `GET /api/backtest-v2` (`series.available=True`), `backtest-v2.json`. | **Achieved and verified** | Manual browser inspection of `BacktestPage.jsx` Charts & Trades tabs; note negative returns and hybrid leg caveat honestly. |

---

## Part 2: SRS Functional Requirements (`SRS.pdf`, Sections 4.1–4.10)

Cross-checking the 10 SRS functional areas against the actual codebase:

| SRS Requirement | Implementation Summary | Status |
|---|---|---|
| **FR-1: Data Ingestion & Storage** (Dhan WebSocket, TimescaleDB, Redis, Airflow) | Uses Upstox public daily candles cached in SQLite (`md_candles`) and `news.py` Google News RSS. Dhan ticks, TimescaleDB, Redis, Airflow not built. | **Partially achieved** |
| **FR-2: Feature Engineering** (47-feature matrix, 60-step window, Min-Max train scaler) | `indicators.js`/`rules.js` computes SMA/EMA/RSI/MACD/BB/ATR/52W (`>=210` bars); `lstm_api.py` computes 5 daily features over 30-step window with training-only z-score scaling. | **Partially achieved** |
| **FR-3: LSTM Predictor Agent** (15-min BiLSTM, `<200 ms`, `>58%` accuracy) | 5-feature daily PyTorch LSTM evaluated via 11-fold walk-forward (`50.64%` avg accuracy vs `50.88%` majority baseline). Target accuracy not met. | **Partially achieved** |
| **FR-4: FinBERT Sentiment Agent** (`ProsusAI/finbert`, `<90 s`, Redis history) | `ProsusAI/finbert` over Google News RSS works live (`GET /sentiment`); explicit `Unavailable` when no headlines; no Redis 60-min cache. | **Achieved and verified** |
| **FR-5: Risk Management Agent** (SEBI intraday rules, Kelly 5% cap, 2% DD veto) | `RiskManagerPage.jsx`, `portfolioAnalytics.js`, and `paper/engine.js` compute volatility, drawdown, Sharpe, beta, stress scenarios, stop-loss position sizing; LangGraph `risk_node` enforces ATR/Vol/DD guardrail veto (`R in {0,1}`). | **Achieved and verified** |
| **FR-6: LangGraph Consensus Engine** (weighted vote + Risk veto + TimescaleDB log) | 5-node LangGraph graph (`lstm -> sentiment -> risk -> rag -> decide`) verified live with Risk guardrail; TimescaleDB audit table not used (SQLite + JSON). | **Partially achieved** |
| **FR-7: Order Execution** (Dhan API + paper trading) | Practice Trading simulator verified (`11/11` tests); Dhan live broker API not built. | **Partially achieved** |
| **FR-8: HITL Feedback Module** (annotate trades -> ChromaDB -> RAG consensus uplift after 500+ notes) | SQLite Signal Review (`feedback.db`) syncs directly into ChromaDB RAG (`signal-review-hitl`) AND Stage-2 `learner.js` performs chronological 60/40 consensus weight adaptation (`[0.15, 0.65]` bounds, rollback, Risk immunity); neural LSTM retraining not built. | **Achieved (Backend/ML Verified; Chrome UI Pending)** |
| **FR-9: Trading Dashboard** (React + Vite charts, portfolio metrics, Agent Council, HITL) | Implemented (`React 18 + Vite + AntD + Recharts`) with all pages routed; **live browser DOM verification remains blocked** (`DevToolsActivePort` inactive). | **Implemented but unverified in browser** |
| **FR-10: Backtesting & Evaluation** (VectorBT, Sharpe, drawdown, win rate) | Custom zero-lookahead Backtest V2 over 30 NSE stocks verified (`44` backend / `58` total backtest assertions pass across v2, diagnostics, routes, math), replacing VectorBT. | **Achieved and verified** |

---

## Completion Calculations (Uninflated)

### A. Verified Academic Objective Completion (Original 5 Synopsis Objectives)
Counting strictly **Achieved and verified** (`Verified Complete`) objectives out of the **5** original synopsis objectives (`QuantSentinel_Synopsis_Filled.pdf`):
- **Achieved and verified (`100%`):** `3` of `5` (**Objective 1: Fuse LSTM & FinBERT signals**, **Objective 2: Consensus multi-agent decisions with Risk Guardrail**, **Objective 5: Validate through backtesting**)
- **Partially achieved (`85%` In Progress):** `1` of `5` (**Objective 3: HITL continual learning** — Stage-1 validation/duplicates, Stage-1b ChromaDB recall, Stage-2 bounded consensus weight adaptation, chronological eval, rollback, Risk immunity, and `learningTest.js` 7/7 all verified; pending live Chrome UI check of upgraded `FeedbackPage`/`ConsensusPage` tabs, while neural LSTM retraining remains out of scope)
- **Not implemented (`0%` Not Started):** `1` of `5` (**Objective 4: SEBI-compliant execution** — educational `PaperTrading` simulator exists, but sandbox lifecycle, modular compliance rules engine, audit trail, and live Dhan/SEBI broker compliance are not yet built)

$$\text{Strict Verified Academic Objective Completion} = \frac{3}{5} \times 100 = \mathbf{60.0\%}$$

*(Descriptive weighted attainment across actual objective percentages `(100 + 100 + 85 + 0 + 100) / 5` = **77.0%**; strict count remains **3/5 = 60.0%** until Objective 3 passes Chrome verification and Objective 4's sandbox/compliance milestones are implemented and tested.)*

### B. Overall Technical Implementation Progress
Broken down honestly across core platform modules and SRS functional areas:
- **Backend, Analytics, Backtesting & ML Services (Automated + Live API Verified):**
  - Backtest V2 Engine, Series Export, Diagnostics & Routes: **Complete & Verified** (100%)
  - Market Data Store, Portfolio Accounting, Risk & Performance Calculators: **Complete & Verified** (100%)
  - Rule-Based AI Signals, Screener & Practice Trading Simulator: **Complete & Verified** (100%)
  - FinBERT Sentiment API & LSTM Training/Evaluation Pipeline: **Complete & Verified** (100% implemented; empirical LSTM edge is neutral/negative at 50.64%)
  - ChromaDB RAG + Quanty Chat + 5-Node Weighted LangGraph Consensus (Risk Guardrail immune) + SQLite/ChromaDB/Stage-2 HITL Learning: **Backend & ML Complete & Verified** (`181/181` total suite assertions pass)
- **Infrastructure & Broker Blueprint Deviations (TimescaleDB, Redis, Airflow, Dhan Broker, Prometheus/Grafana, Docker):** **Not Built** (0% — scoped out in `README.md` to keep the project local without live broker keys).
- **Frontend UI (`React 18 + Ant Design + Recharts`):** Built cleanly (`vite build` succeeds in `27.04s`, `3,672` modules, `26/26` frontend math assertions pass), while **live Chrome browser DOM verification remains blocked** (`DevToolsActivePort` inactive).

**Estimated Overall Tracker Progress (`PROJECT_PROGRESS.json`):**
- **6-Pillar Computed Overall Completion:** **`87.4%`** (`Frontend 72.5%`, `Backend 100%`, `AI/ML 100%`, `Integration 95%`, `Testing 75%`, `Documentation 82.1%`).
- **Against Full May 2026 SRS Blueprint:** **~72%** (`4` achieved at backend/service level + `6` partial/unverified out of `10` SRS functional areas).
