# QuantSentinel-AI — Project Changelog

All entries below reflect verified changes made to the repository during the master improvement, integration verification, and academic submission preparation passes.

---

## [2026-12-13 — Phase 15.2 Frontend Completion]

- Verified 26 active frontend routes, 390px layouts and key interactions in the integrated browser.
- Corrected Frontend and Testing status evidence; Browser UI remains partially/manual where full mutations/provider calls are not available.
- Removed deprecated `destroyOnClose` usage.
- Added component tests for Global Markets, Caution, Profile and Guide.
- Removed the unwanted Investing/Trading route and component.
- Fixed Backtest V2 React API origin to use Node port 3001.
- Reconciled integration tracking to 10/10 applicable flows.

---

## [2026-12-05 — Objective 3: HITL Stage-2 Continual Consensus Learning]

### Added & Updated (Backed up in `_archive/backups/obj3/`)
- `server/features/feedback/processor.js`: Safe schema migration for `signal_feedback` (adding `uncertain`, `validation_status`, `agent_votes_json`, `signal_as_of`, `source`, `dedup_key`), completeness checks, and 24-hour duplicate rejection (`409`).
- `server/features/feedback/learner.js`: Controlled bounded-simplex (`[0.15, 0.65]`, max delta `0.05`, min validated samples `10`) weight calibration, chronological 60/40 evaluation (`baseline_accuracy` vs `adapted_accuracy`), SQLite `consensus_weights` versioning & rollback, `learning_runs`, and `learning_audit_log`—preserving Risk Guardrail (`R in {0,1}`) independence.
- `ml-service/consensus.py`, `server/features/consensus/routes.js`, `server/index.js`: Wired active consensus weights from `feedback.db` into LangGraph `decide_node` weighted scoring with strict Risk veto immunity.
- `src/features/feedback/FeedbackPage.jsx` & `src/features/consensus/ConsensusPage.jsx`: Added `Uncertain` verdict, Validation Queue actions, Learning & Weight Adaptation panel, Chronological Evaluation comparison, Version Rollback UI, and one-click provenance-tagged review capture inside `ConsensusPage.jsx`.
- Verified: `26/26` JS suites + `7/7` ML tests (`181/181` total covering all 12 Phase 2G cases including `REJECTED_NO_IMPROVEMENT`), `npm run build`, and isolated live E2E against FastAPI `:8000` (`OBJ3_E2E=OK v=2 rules=0.4576 verdict=Weighted bullish score=0.6279 risk=approved`). Chrome UI verification remained blocked on `DevToolsActivePort`.

---

## [2026-12-05 — QA Inspection & Control Centre Upgrade]

### Improved & Verified
- Fixed minor evidence precision in `PROJECT_PROGRESS.json` and `docs/PROJECT_STATUS.md` (`3,672` Vite modules, `26/26` frontend math assertions across 5 suites, `44` backend / `58` total backtesting assertions).
- Extended `server/features/progress/calculator.js` to surface `failedSuites` and `skippedSuites` explicitly, added `Cache-Control: no-store` and safe allowlisted `GET /api/progress/doc` endpoint in `server/features/progress/routes.js`, and expanded `server/features/progress/test.js` to 5 tests (`174` total tests across `26` suites).
- Upgraded `src/features/progress/ProgressPage.jsx` with dark fintech CSS tokens (`--gradient-card`, `--border-card`, `--shadow-card`, `--font-mono`), hero completion rings, critical/high gate strip, expandable module cards & table rows, failed/skipped suite filter, empty states, live `Refresh Audit` feedback, and an in-app Document Inspector modal.

---

## [2026-12-05 — Repository Organization & Tracker]

### Organized & Added
- Created structured directories: `docs/` (`PROJECT_STATUS.md`, `PROJECT_CHANGELOG.md`, `PROJECT_ROADMAP.md`, `SYNOPSIS_OBJECTIVE_AUDIT.md`, `ACADEMIC_SUBMISSION_TRACKER.md`), `reports/` (`QUANTSENTINEL_*.md`, `backtest-v2-report.html`), `scripts/` (`schema-summary.mjs`), `_archive/backups/` (`.bak*` and `.ORIGINAL.*` files), and `_archive/logs/` (`*.log`, `signals-files.txt`).
- Intentionally kept runtime JSON files (`backtest-results.json`, `backtest-v2.json`, `backtest-v2-series.json`, `backtest-v2-dashboard.json`, `PROJECT_PROGRESS.json`), `README.md`, `package.json`, `vite.config.js`, and `index.html` in root so zero code paths broke.
- Added Project Progress & Development Tracker (`server/features/progress/{calculator,routes,test}.js`, `src/features/progress/ProgressPage.jsx`, `PROJECT_PROGRESS.json`).

---

## [2026-12-05 — Session Continuation] — In-Graph Risk Guardrail, HITL-to-ChromaDB Sync & IEEE Paper Architecture Diagram

### Added & Changed
- **LangGraph Risk Guardrail (`ml-service/consensus.py`, `server/features/consensus/routes.js`, `src/features/consensus/ConsensusPage.jsx`):** Added `computeRiskMetrics(candles, indicators)` in Node (14D ATR%, 30D annualized volatility, 60D max drawdown) forwarded to FastAPI `POST /consensus/run`; inserted deterministic `risk` node (`lstm -> sentiment -> risk -> rag -> decide`) enforcing `ATR <= 3.5%`, `Vol <= 35%`, and `60D DD >= -15%` to yield binary guardrail `R in {0, 1}`; added 4th `Risk guardrail` card on `ConsensusPage.jsx`.
- **HITL Feedback-to-ChromaDB Sync (`ml-service/rag.py`, `server/features/feedback/routes.js`, `src/features/feedback/FeedbackPage.jsx`):** Extended `rag.py` `build_chunks()` to safely read `feedback.db` read-only (`signal-review-hitl`) and added `POST /rag/feedback` upsert endpoint; wired `POST /api/feedback` to best-effort sync new reviews into ChromaDB without failing SQLite writes when `:8000` is offline.
- **Tests Expanded (`ml-service/test_service.py`, `server/features/consensus/test.js`, `server/features/feedback/test.js`):** Verified risk guardrail approval/veto (`R=1` vs `R=0`), Node-to-ML risk telemetry forwarding, SQLite-to-ChromaDB HITL indexing & search, and offline RAG resilience.
- **IEEE Paper & Audit Docs (`paper/QuantSentinel-AI_IEEE_Paper.tex`, `PROJECT_STATUS.md`, `SYNOPSIS_OBJECTIVE_AUDIT.md`, `ACADEMIC_SUBMISSION_TRACKER.md`, `QUANTSENTINEL_IMPLEMENTATION_REPORT.md`):** Added native TikZ architecture figure (`\ref{fig:arch}`), documented 5-node LangGraph and HITL-to-RAG updates, and updated verified synopsis objective attainment honestly (`3/5 = 60.0%`).

### Verified
- `23/23` Node & frontend test suites passed (`0` failures).
- `7/7` Python ML tests (`test_service.py`) passed.
- `npm run build` (`vite build`) passed cleanly (`3,671` modules, `20.35s`).
- `rag.index()` indexed `38` chunks (including real persisted HITL reviews).
- Live E2E check (`:3001` + `:8000` on isolated temp DBs): `GET /api/consensus/TCS` returned `200` (`riskStatus: approved`, `atrPct: 2.94`, `volPct: 29.35`, `ddPct: -9.89`, `NOTES_SOURCES: signal-review-hitl,limits.md`); `/rag/search` and `/api/chat` returned live ChromaDB hits cleanly.

---

## [2026-12-05] — IEEE Paper Update, Synopsis Audit, E2E Verification & Documentation

### Added
- `paper/QuantSentinel-AI_IEEE_Paper.tex`: Updated IEEEtran conference manuscript aligned strictly with the implemented dual-backend architecture (React + Express/SQLite + FastAPI), measured LSTM 11-fold walk-forward results (`50.64%` vs `50.88%` majority baseline), Backtest V2 30-stock test results (`-2.9%` to `-10.9%` vs `+5.8%` Buy & Hold), and transparent blueprint-vs-actual comparison and limitations.
- `SYNOPSIS_OBJECTIVE_AUDIT.md`: Objective-by-objective comparison against `QuantSentinel_Synopsis_Filled.pdf` (5 objectives) and `SRS.pdf` (10 functional areas) with uninflated completion percentages.
- `PROJECT_STATUS.md`: Live integration status matrix, prioritised remaining issues table, and 11-point demonstration checklist.
- `PROJECT_CHANGELOG.md`: This changelog.
- `ACADEMIC_SUBMISSION_TRACKER.md`: Deadline countdown tracker toward 10 December 2026.

### Verified
- Executed live end-to-end verification across all 10 system flows using isolated temporary SQLite databases (`QS_DB_PATH`, `QS_FEEDBACK_DB_PATH`):
  - Node `:3001` & FastAPI `:8000` health (`200 OK`).
  - Portfolio transaction → holdings → Upstox daily history → risk analytics (`hasData: true, series: true, risk: true`).
  - Signal Review `POST`/`GET /api/feedback` persistence.
  - Backtest V2 metrics + `backtest-v2-series.json` (`497` dates, `18` trades for `TCS`).
  - LSTM `/lstm/results` and `/lstm/predict?symbol=TCS` (`probUp: 0.4353`).
  - FinBERT `/sentiment` live Google News RSS fetch + inference (`3` headlines, `available: true`).
  - RAG `/rag/search` + Quanty `/api/chat` (`ragAvailable: true`, `ragSources: ['glossary.md', 'backtest-results.json', 'backtest-v2.json']`).
  - LangGraph `GET /api/consensus/TCS` (`asOf: 2026-12-04, rule: bullish, verdict: "No clear agreement"`).

---

## [2026-12-03 to 2026-12-05] — Feature Fixes, Series Generation, Integration Hardening & Tests

### Added
- `server/features/backtest/v2/generateSeries.js` & `backtest-v2-series.json` (8.77 MB): Reproduces exact equity curves, drawdown series, and normalized trade lists for all 5 strategies × 3 periods × 30 stocks from `backtest-cache/*.json` and `backtest-v2.json` parameters without mutating `backtest-v2.json`.
- `src/services/config.js`: Centralized `API_URL` and `ML_URL` using `VITE_API_URL` and `VITE_ML_URL`.
- `server/features/feedback/test.js` (3 automated tests): Validation, storage, and persistence across DB re-instantiation on a temporary database.
- `server/features/consensus/test.js` (3 automated tests): Symbol/candle validation, mocked consensus flow, and graceful `503` when ML service is unavailable.

### Changed
- **Backtest V2:** Added `toSeriesJson(out)` in `server/features/backtest/v2/pipeline.js` and `run.js`; fixed `TradesTab` trade schema compatibility and `MethodTab` disclosures in `src/features/backtest/BacktestPage.jsx`; added `compareStrategyRows()` in `src/features/backtest/backtestMath.js` and `Compare all strategies` Equity/Drawdown chart toggle in `BacktestPage.jsx`.
- **ML Service:** Updated `ml-service/requirements.txt`; added `fetched_at` and explicit `available: false, label: "Unavailable"` when 0 headlines match in `ml-service/main.py`; switched `ml-service/consensus.py` `sentiment_node` to call `score_company_news` in-process (preventing single-worker HTTP self-deadlock); added CSV column/size/finiteness validation and `confidenceMargin`/`generatedAt` to `ml-service/lstm_api.py`; indexed `backtest-v2.json` summaries in `ml-service/rag.py` and re-indexed ChromaDB (`34` chunks); expanded `ml-service/test_service.py` from 3 to 7 tests.
- **Assistant, Consensus, Signals & HITL:** Fixed stray `n` character in `server/index.js` `/api/chat` RAG footer and added `ragSources`/`ragAvailable`; rendered `ragSources` pills and expanded navigation commands in `src/components/QuantyAssistant.jsx`; fixed raw `JSON.stringify(r)` rule display and missing card title bias in `src/features/consensus/ConsensusPage.jsx`; added `FeedbackButtons` directly into `src/features/signals/SignalsPage.jsx` drawer and cleaned AntD v5 props; added injectable `dbPath` / `QS_FEEDBACK_DB_PATH` to `server/features/feedback/routes.js`; added 10-stock walk-forward benchmark table and Retry/staleness warning in `src/features/prediction/PredictionPage.jsx`.
- **Navigation, Notifications, Theme & Config:** Added `Consensus` and `Signal Review` to `src/components/Sidebar.jsx`; added missing titles and live `/api/portfolio/alerts` bell dropdown to `src/components/TopNavbar.jsx`; removed fake US-stock sample notifications from `src/pages/settings/NotificationsSettings.jsx`; added `[data-theme="light"]` CSS overrides in `src/index.css` synced from `src/App.jsx`; replaced hardcoded `localhost` URLs across all frontend API helpers.

### Verified
- `20/20` Node/frontend test suites (`137/137` individual tests) passed.
- `7/7` Python ML tests (`test_service.py`) passed.
- `npm run build` (`vite build`) passed cleanly (`19.65s`).
