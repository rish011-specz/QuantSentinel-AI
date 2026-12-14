# QuantSentinel-AI — Project Roadmap & Milestone Plan

**Last Audited:** 2026-12-13
**Academic Submission Target:** 10 December 2026

This roadmap prioritizes remaining verified work strictly from `PROJECT_PROGRESS.json`. Completion is gated on executable tests and live inspection—never on file presence alone.

---

## Phase A — Immediate Academic Submission Gates (Before 10 Dec 2026)

| Priority | Task | Target Files / Systems | Verification Gate |
|---|---|---|---|
| **Critical** | Complete remaining manual Chrome UI walkthrough of route actions (`http://localhost:5173`) | Frontend (`src/`), Node (`:3001`), FastAPI (`:8000`) | Route rendering verified; remaining write actions, full keyboard/theme and provider calls need manual/credentialed verification |
| **Critical** | Compile updated IEEEtran paper PDF in Overleaf | `paper/QuantSentinel-AI_IEEE_Paper.tex` | Clean PDF build with native TikZ Fig. 1 and validated Table I–III values |
| **High** | Sync Viva presentation slides to measured evaluation metrics | `Downloads/Project QuantSentinel -AI Presentation 2.docx` | Slides match `50.64%` LSTM, `-2.9%` to `-10.9%` Backtest V2, Upstox EOD, 5-node LangGraph |

---

## Phase B — UI & Engineering Polish (Short-Term)

| Priority | Task | Reason | Target Files |
|---|---|---|---|
| **High** | Replace stale `"Sample / Demo Data"` & `"Not Connected"` labels in Settings | Confuses reviewers; backend & Upstox EOD are active | `src/pages/settings/AboutSettings.jsx` |
| **Medium** | Update `GuidePage.jsx` navigation index | Omits Consensus, Signal Review, Backtest V2, AI Prediction, Project Progress | `src/features/guide/GuidePage.jsx` |
| **Medium** | Decide & re-run Backtest V2 if fixing Hybrid sideways `maxHold` | Keep `backtest-v2.json` 100% reproducible with code | `server/features/backtest/v2/strategies.js` |
| **Medium** | Add React component smoke tests (Vitest + Testing Library) | Currently only math modules + backend routes have automated tests | `src/features/**/*.test.jsx` |
| **Low** | Route code-splitting (`React.lazy()`) + cleanup `.bak` files | Eliminates 2.02 MB bundle warning & keeps git clean | `src/App.jsx`, `*.bak` |

---

## Phase C — Post-Submission Production Scope (Future Work)

> **Scope Boundary:** None of the items below are implemented in this academic release. They are documented strictly as post-B.Tech future work.

1. **Live Broker Integration:** Connect an official broker adapter (e.g., DhanHQ OAuth) ahead of real order routing, exchange-certified order-to-trade throttling, and regulatory approval. The current Compliant Execution Gate operates strictly against the local Practice Broker and is not a certified SEBI compliance engine.
2. **Global Markets Live Data Feed:** Connect licensed international equities, FX, and index feeds for `GlobalMarketsPage.jsx` with explicit latency, rate-limit handling, and currency conversion (currently displays explicit Unavailable state).
3. **TimescaleDB / Redis / Airflow Production Infrastructure:** Upgrade from local single-node SQLite (`node:sqlite`), in-memory cache, and JSON result artifacts to TimescaleDB time-series storage, Redis pub/sub caching, and scheduled ingestion pipelines for 15-minute intraday tick feeds.
4. **LSTM Neural Retraining from Human Feedback:** Move beyond the implemented bounded consensus-weight adaptation (`[0.15, 0.65]`, `learner.js`) and ChromaDB contextual recall (`signal-review-hitl`) to safeguarded periodic neural-network retraining once multi-reviewer validated outcome corpora (`500+` samples) and richer intraday feature pipelines (`47+` features) are available.
