# Synopsis Objective 4 — Compliant Execution Gate Verification Audit

**Audit Date:** 2026-12-11 (IST)  
**Target Synopsis Objective:** Objective 4 — *SEBI-compliant execution* (Practice Broker Sandbox Gate; no live broker / no SEBI certification)

---

## Real-stack evidence

### Part A — Real-Stack Verification (`:3001` Node + `:8000` FastAPI)

1. **`GET /api/execution/status`:**
   - `mode`: `"PAPER"`
   - `liveBrokerEnabled`: `false`
   - `killSwitch`: `false`
   - `today`: `"2026-12-11"`
   - `notice`: `"Practice execution only. No real order is ever sent. Controls are modelled on regulated pre-trade controls and are not a certified SEBI compliance engine."`
   - Active `settings`: `maxQuantity: 5000`, `maxOrderValue: 200000`, `maxPositionPercent: 25`, `minCashPercent: 10`, `riskPerTradePercent: 2`, `maxOrdersPerDay: 20`, `maxDailyTurnover: 1000000`, `stalePriceMaxDays: 5`, `requireStopLossOnBuy: true`, `requireGuardrailForBuy: true`, `confirmTtlMinutes: 10`, `duplicateWindowSeconds: 60`.

2. **Browser UI Verification (`http://localhost:5173` -> "Compliant Execution"):**
   - **Status:** `BLOCKED`
   - **Exact Error / Reason:** No separate non-DevTools built-in browser tool exists in this agent harness; only the `browser` subagent (`chrome_devtools` MCP) exists, which previously failed with `ENOENT: no such file or directory, open 'C:\Users\RISHIKA TIWARI\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'` (not retried per instructions). Screenshots were not saved to `reports/OBJECTIVE_4_VERIFICATION/`; Steps 3–7 were executed directly via the live backend REST API on `http://127.0.0.1:3001`.

3. **Step 3 — Propose Practice BUY (`POST /api/execution/propose`):**
   - **Order Placed / Proposed:** `BUY 1 TCS`, `stopPrice: 2500`, `requestedBy: "QA_Auditor"` (Proposal `id: 4`, `refPrice: 2693`, `priceDate: "2026-12-09"`).
   - **Status:** `PENDING`
   - **Pre-Trade Controls (`13 / 13 PASS`):** `KILL_SWITCH: PASS`, `ORDER_VALID: PASS`, `MAX_QUANTITY: PASS` (1 <= 5000), `MAX_ORDER_VALUE: PASS` (₹2,693.00 <= ₹2,00,000.00), `PRICE_FRESH: PASS` (2026-12-09, 2 day(s) old), `DAILY_ORDER_COUNT: PASS` (0 of 20), `DAILY_TURNOVER: PASS` (₹2,693.00 of ₹10,00,000.00), `DUPLICATE: PASS`, `POSITION_LIMIT: PASS` (13.33% <= 25%), `CASH_BUFFER: PASS` (86.67% >= 10%), `STOP_LOSS_REQUIRED: PASS` (₹2,500.00), `TRADE_RISK: PASS` (₹195.69 = 0.97% <= 2%).
   - **Risk Guardrail Result:** **`PASS`** — `RISK_GUARDRAIL`: `Label: "Risk Guardrail (R = 1)"`, `Detail: "The Risk Guardrail approved this stock (R = 1)."` (backed by live FastAPI consensus on `:8000`, `asOf: "2026-12-10"`).

4. **Step 4 — Confirm Practice BUY (`POST /api/execution/proposals/4/confirm`):**
   - **Reviewer:** `confirmedBy: "QA_Reviewer"`
   - **Result:** **`EXECUTED`** (Practice broker only)
   - **Details:** `message: "Practice order executed: BUY 1 TCS."`, `paperOrderId: 1`, `executedValue: 2693`, `order: { id: 1, symbol: "TCS", side: "BUY", quantity: 1, price: 2693, charges: 2.69, priceDate: "2026-12-09", exchange: "NSE" }`, `brokerCash: 17504.31`, `decidedAt: "2026-12-10T19:34:12.165Z"`. All 13 controls including `RISK_GUARDRAIL` re-evaluated to `PASS` at confirmation time.

5. **Step 5 — Propose SELL of Holding (`POST /api/execution/propose`):**
   - **Order Proposed:** `SELL 1 TCS`, `requestedBy: "QA_Auditor"` (Proposal `id: 5`, `refPrice: 2693`, `priceDate: "2026-12-09"` — proposed only, left `PENDING` without execution).
   - **Result:** **`PENDING`** (`13 / 13 PASS`). Exposure/guardrail controls (`POSITION_LIMIT`, `CASH_BUFFER`, `STOP_LOSS_REQUIRED`, `TRADE_RISK`, `RISK_GUARDRAIL`) returned `PASS` with `"Not applicable: a SELL reduces exposure."`. Preview estimated loss `₹5.38`, `charges: 2.69`, `after.cash: 20194.62` (`cashPercent: 100`, `positionPercent: 0`).

6. **Step 6 — Kill Switch Drill (`POST /api/execution/kill-switch` & `/propose`):**
   - **Toggle ON:** `POST /api/execution/kill-switch` (`halted: true`, `by: "QA_Auditor"`, `reason: "Verification drill"`) -> `{ "killSwitch": true }`.
   - **Proposal Under Kill Switch:** `BUY 1 INFY`, `stopPrice: 1500`, `requestedBy: "QA_Auditor"` -> **HTTP `422` (`REJECTED`, Proposal `id: 6`)**; `KILL_SWITCH: FAIL` (`"Trading is halted by the kill switch. No new orders are accepted."`), plus `ORDER_VALID: FAIL` (`"The stop-loss must be above 0 and below the buy price."` because `INFY refPrice` was `1252.8`); other 11 checks including `RISK_GUARDRAIL` passed.
   - **Toggle OFF:** `POST /api/execution/kill-switch` (`halted: false`, `by: "QA_Auditor"`, `reason: "Verification complete"`) -> `{ "killSwitch": false }`. Verified `GET /api/execution/status` restored `killSwitch: false`.

7. **Step 7 — Audit Chain Verification (`GET /api/execution/audit/verify`):**
   - **Response:** `{ "ok": true, "count": 9, "headHash": "83cd6760b48626a75f01e9a462ca3c2087d0935f8a3b9b8656472dbda93952a9" }`
   - **Result:** Chain intact (`ok: true`) covering **9 entries** (`id 1..3` earlier `ORDER_REJECTED`, `id 4` `ORDER_PROPOSED` #4, `id 5` `ORDER_EXECUTED` #4, `id 6` `ORDER_PROPOSED` #5, `id 7` `KILL_SWITCH_ON`, `id 8` `ORDER_REJECTED` #6, `id 9` `KILL_SWITCH_OFF`).

---

### Part B — Project Counts (`npm test`, Suites & `npm run build`)

- **`package.json` `npm test` check:** Exited `1` (`npm error Missing script: "test"` — `package.json` defines `dev`, `build`, `preview`, `server`).
- **Automated Suites Run Directly:** **28 suites total** (`27` Node.js suites + `1` Python ML suite), **28 suites passed, 0 suites failed**, **195 tests passed, 0 failed**.

| # | Suite | Passed | Failed | Raw Summary Line |
|---:|---|---:|---:|---|
| 1 | `server/db/testDb.js` | 1 | 0 | `Stocks stored: 0` / `Transactions stored: 0` (`EXIT=0`) |
| 2 | `server/db/testPortfolioApi.js` | 11 | 0 | `All 11 tests passed.` |
| 3 | `server/db/testStockManagement.js` | 5 | 0 | `All 5 tests passed.` |
| 4 | `server/features/assistant/test.js` | 5 | 0 | `All 5 tests passed.` |
| 5 | `server/features/backtest/test.js` | 5 | 0 | `All 5 tests passed.` |
| 6 | `server/features/backtest/testbacktest.cjs` | 5 | 0 | `5 tests passed` |
| 7 | `server/features/backtest/v2/test.js` | 15 | 0 | `15 tests passed` |
| 8 | `server/features/backtest/v2/diagnostics/test-diagnose.js` | 9 | 0 | `9 tests passed` |
| 9 | `server/features/backtest/v2/test-dashboard.js` | 10 | 0 | `10 tests passed` |
| 10 | `server/features/consensus/test.js` | 3 | 0 | `All 3 tests passed.` |
| 11 | `server/features/execution/test.js` | 9 | 0 | `All 9 execution tests passed.` |
| 12 | `server/features/feedback/test.js` | 3 | 0 | `All 3 tests passed.` |
| 13 | `server/features/feedback/learningTest.js` | 12 | 0 | `All 12 continual learning tests passed.` |
| 14 | `server/features/marketdata/test.js` | 10 | 0 | `All 10 tests passed.` |
| 15 | `server/features/marketdata/testStock.js` | 2 | 0 | `All 2 tests passed.` |
| 16 | `server/features/paper/test.js` | 11 | 0 | `All 11 tests passed.` |
| 17 | `server/features/progress/test.js` | 5 | 0 | `All 5 tests passed.` |
| 18 | `server/features/screener/test.js` | 6 | 0 | `All 6 tests passed.` |
| 19 | `server/features/signals/test.js` | 18 | 0 | `All 18 tests passed.` |
| 20 | `server/services/testCalculator.js` | 5 | 0 | `All 5 tests passed.` |
| 21 | `server/services/testGoalsAlerts.js` | 5 | 0 | `All 5 tests passed.` |
| 22 | `server/services/testPerformance.js` | 7 | 0 | `All 7 tests passed.` |
| 23 | `src/features/analytics/analyticsMath.test.js` | 5 | 0 | `All 5 tests passed.` |
| 24 | `src/features/backtest/backtestMath.test.js` | 5 | 0 | `All 5 tests passed.` |
| 25 | `src/features/backtest-v2/derive.test.js` | 9 | 0 | `9 tests passed` |
| 26 | `src/features/risk-manager/riskMath.test.js` | 5 | 0 | `All 5 tests passed.` |
| 27 | `src/features/screener/filters.test.js` | 2 | 0 | `All 2 tests passed.` |
| 28 | `ml-service/test_service.py` (`C:\venvs\qs-ml\Scripts\python.exe`) | 7 | 0 | `All 7 ML service tests passed` |
| **Total** | **28 suites** | **195** | **0** | **`=== NODE_SUMMARY: total=27 passedSuites=27 failedSuites=0 ===` + `All 7 ML service tests passed`** |

- **Raw `npm run build` Summary Lines:**
```text
> quantsentinel-ai@1.0.0 build
> vite build

vite v6.4.5 building for production...
transforming...
✓ 3674 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                     1.00 kB │ gzip:   0.55 kB
dist/assets/index-LT8cI3w2.css     33.07 kB │ gzip:   6.81 kB
dist/assets/index-D71f0st_.js   2,082.50 kB │ gzip: 618.93 kB
✓ built in 20.90s
```

---

**Verdict:** `PARTIALLY COMPLETE: practice-broker gate verified end to end; live broker not implemented.`
