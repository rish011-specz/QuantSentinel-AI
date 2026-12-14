# REM-01 Manual Chrome UI Walkthrough Checklist

**Generated:** 2026-12-11 (IST)
**Initial Chrome DevTools status (2026-12-11):** **`BLOCKED`** — remote debugging failed (`ENOENT: no such file or directory, open 'C:\Users\RISHIKA TIWARI\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'`); no screenshots were captured then.
**Updated:** 2026-12-13 (IST)

**Update (2026-12-13):** The integrated browser rendered 26 active registered route keys after complete removal of the unwanted Investing/Trading page. Direct `#investment-info` access now normalizes to `#dashboard` and refreshes on Dashboard. Markets, Stock Terminal, Screener, Watchlist, Paper Trading, and Portfolio had no horizontal overflow at 390px. This is a route/render check, not a complete action, keyboard, theme, or screenshot walkthrough.

---

## Prerequisites (Verified Running / Start Commands)

1. **Node Backend (`:3001`):** `npm run server`
2. **FastAPI ML Service (`:8000`):** `cd ml-service; C:\venvs\qs-ml\Scripts\python.exe -m uvicorn main:app --port 8000`
3. **Vite Frontend (`:5173`):** `npm run dev`
4. Open Chrome at `http://localhost:5173` and press `F12` (`Console` and `Network` tabs visible).

---

## Global Checks (Run on Any Route)

1. **Theme Toggle (Light / Dark):** Click the theme switch in the top navbar (`TopNavbar.jsx`). Verify card backgrounds, text contrast, tables, and charts switch cleanly without unreadable text (`--gradient-card`, `--border-card`, `data-theme`).
2. **Console & Network Cleanliness:** Confirm `0` uncaught exceptions in Console and no unexpected `500` responses in Network while navigating.
3. **Quanty Assistant:** Open the dedicated `assistant` route (`QuantyAssistant.jsx`). Submit a question (e.g., `"Explain RSI and our Backtest V2 findings"`). Verify real response + RAG source tags render (`ragSources`) without hanging or raw stack traces.

---

## Per-Route Verification (`26` Registered Keys in `src/navigation.js`)

Capture screenshots under `reports/FINAL_UI_VERIFICATION/` as remaining item-level checks are completed:

| # | Route Key | Page / Component | Manual Checks & Expected Evidence |
|---:|---|---|---|
| 1 | `dashboard` | `Dashboard` | Portfolio total/holdings cards, NSE index cards (`NIFTY 50`, `SENSEX`, `BANK NIFTY`, `NIFTY IT`, `NIFTY MIDCAP`), FinBERT News Sentiment panel (source + timestamp; `Unavailable` vs `Neutral` distinction). Screenshot: `01-dashboard.png`. |
| 2 | `markets` | `Markets` | NSE stock lookup + index history chart (`1D`–`5Y` ranges), EOD timestamps shown honestly (no live-tick misrepresentation). |
| 3 | `portfolio` | `Portfolio` | Tabs `Overview`, `Allocation`, `Performance`, `Risk`, `Goals`, `Alerts`, `Transactions`; verify `Risk` marks history-requiring metrics honestly when missing; `Alerts` marks unmonitored status. |
| 4 | `ai-signals` | `SignalsPage` | Run or inspect scan results, EOD disclaimer + date, sort/filter table, open stock drawer (Recharts Close + SMA20/50/200, rules fired, >=30 sample historical context note, Groq "Explain with Quanty"). |
| 5 | `analytics` | `AnalyticsPage` | Portfolio vs NIFTY comparison series starting at `0%`, monthly returns table, daily stats. |
| 6 | `risk` | `RiskManagerPage` | Position sizing calculator, drawdown series, stress scenarios, honest missing-history states. |
| 7 | `screener` | `ScreenerPage` | Filters, presets, scan status, sortable results table. |
| 8 | `global` | `GlobalMarketsPage` | Explicit "Unavailable / Future Scope" honesty disclosure (no fake live international prices). |
| 9 | `alerts` | `AlertsPage` | Create/pause/delete alert persistence across page refresh. |
| 10 | `guide` | `GuidePage` | Check all navigation entries (including Consensus, Signal Review, Backtest V2, AI Prediction, Project Progress) and Hybrid 15-day maxHold caveat. Screenshot: `02-guide.png`. |
| 11 | `caution` | `CautionPage` | Educational disclaimer, risk disclosure, PII/privacy notes render legibly in both themes. |
| 12 | `profile` | `ProfilePage` | Investor risk profile save/update/delete persistence. |
| 13 | `paper` | `PaperTradingPage` | Virtual account balance, holdings, order preview with 0.1% brokerage, ledger history. |
| 14 | `execution` | `ExecutionPage` | Practice-only banner, Propose order -> 13 pre-trade checks + Risk Guardrail R=1 -> Confirm with reviewer name / Cancel, Kill Switch Halt/Resume, Audit Chain Verify badge. Screenshot: `03-execution.png`. |
| 15 | `backtest` | `BacktestPage` | Strategy metrics, **Equity/Drawdown Charts**, **Trades tab** (verify consistent dates, Buy & Hold benchmark, non-zero trade rows). Screenshot: `04-backtest-charts-trades.png`. |
| 16 | `backtest-v2` | `BacktestV2Page` | Zero-lookahead 30-stock Backtest V2 report (`-2.9%` to `-10.9%` strategies vs `+5.8%` Buy & Hold), per-stock table, consistent charts. |
| 17 | `consensus` | `ConsensusPage` | **4-card layout** (LSTM, FinBERT Sentiment, Risk Guardrail `R in {0,1}`, Weighted Decision + weight version tag) + inline provenance feedback box. Screenshot: `05-consensus.png`. |
| 18 | `review` | `FeedbackPage` | Pending/Validated/Rejected filter, Validate/Reject actions, Learning-Eligible counter, Learning & Weight Adaptation history table, Rollback controls. Screenshot: `06-signal-review.png`. |
| 19 | `prediction` | `PredictionPage` | Live LSTM prediction request for an NSE symbol (`TCS`), empirical `50.64%` walk-forward accuracy honesty note, timestamp & caveat (no guaranteed outcomes). |
| 20 | `progress` | `ProgressPage` | Overall & Synopsis rings, `Modules`, `Technical & Integration`, `Testing`, `Synopsis & Docs` (Document Inspector modal), `Remaining Work`, `Activity Timeline`, Refresh Audit button. Screenshot: `07-progress.png`. |
| 21 | `settings` | `SettingsPage` | Check all tabs, specifically **About & Diagnostics** (`AboutSettings.jsx`): verify live `/api/health`, FastAPI `:8000/health`, Upstox EOD probe (`upstoxEod`), raw response expander. Screenshot: `08-settings-about.png`. |
| 22 | `stock-terminal/TCS` | `StockTerminalPage` | Verify direct route/reload, actual dated EOD OHLCV, range and chart-style controls, indicator availability, stock comparison, and links preserving the selected symbol. |
| 23 | `assistant` | `QuantyAssistant` | Verify dedicated route, saved conversation, real provider response and RAG source rendering; no floating assistant should obscure dashboard content. |
| 24 | `news-sentiment/TCS` | `NewsSentimentPage` | Verify standalone route/reload, actual company-specific FinBERT output and timestamp, search/filters, and explicit market-wide sentiment unavailability. |
| 25 | `watchlist` | `WatchlistPage` | Verify browser-local named lists, symbol lookup via EOD API, add/remove and refresh without mutating portfolio holdings. |
| 26 | `trading-academy` | `TradingAcademyPage` | Verify module selection, glossary search, and responsive educational content; do not imply live market data. |
