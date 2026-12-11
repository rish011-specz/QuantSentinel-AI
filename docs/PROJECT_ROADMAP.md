# QuantSentinel-AI — Project Roadmap & Milestone Plan

**Last Audited:** 2026-12-05  
**Academic Submission Target:** 10 December 2026  

This roadmap prioritizes remaining verified work strictly from `PROJECT_PROGRESS.json`. Completion is gated on executable tests and live inspection—never on file presence alone.

---

## Phase A — Immediate Academic Submission Gates (Before 10 Dec 2026)

| Priority | Task | Target Files / Systems | Verification Gate |
|---|---|---|---|
| **Critical** | Manual Chrome UI walkthrough across all 20 routes (`http://localhost:5173`) | Frontend (`src/`), Node (`:3001`), FastAPI (`:8000`) | Zero console errors, chart rendering verified visually, Light/Dark modes verified |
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

1. **Intraday Data & Upgraded Forecasting:** Connect licensed 15-minute NSE candle feeds and evaluate whether multi-asset / order-flow features clear transaction-cost hurdles (`> 50.88%` baseline).
2. **HITL Weight Adaptation (Stage-2):** Move beyond ChromaDB contextual recall (`signal-review-hitl`) once sufficient verified reviews exist (`500+`), with safeguarded out-of-sample validation.
3. **Licensed Broker Execution (Synopsis Objective 4):** Integrate DhanHQ API OAuth, order routing, SEBI intraday margin/square-off enforcement, and TimescaleDB/Redis observability.
4. **Global Markets Feed:** Connect an external equities/FX/macro data provider with explicit rate limits and attribution.
