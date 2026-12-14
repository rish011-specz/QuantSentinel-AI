# Phase 15.1 Integration Gap Baseline

**Baseline timestamp:** 2026-12-13

## Initial Tracker State

The previous live tracker contained 11 integration-flow entries. Ten were 100%; React -> Node was 75% before this phase. Averaging the 11 entries produced 97.7%, not 9/10 completion. The extra Upstox EOD entry overlaps existing market-data and React/Node evidence, so it is audit context rather than a separate architecture flow.

## React -> Node Investigation

The frontend uses `src/services/config.js` as the central API origin:

- `API_URL` defaults to `http://localhost:3001`.
- FastAPI remains `http://localhost:8000`.
- Most domain API modules include the Node origin explicitly.
- CORS is enabled on Express.
- Portfolio, market, screener, paper, consensus, feedback, execution, signals and progress clients parse JSON and expose HTTP/network errors.
- Loading and empty/error states exist on the corresponding pages.

Genuine defect found:

- `src/features/backtest-v2/api.js` used a relative `/api/backtest-v2-results` URL instead of the central `API_URL`. At Vite origin `5173`, browser requests went to `5173` instead of Express `3001`, returning 404.

## Exact 10th/Incomplete Integration Item

The exact orphaned React integration item was a legacy market-overview path:

- `src/hooks/useMarketOverview.js`
- `src/services/api.js`
- endpoint `/api/market/overview`

This path was not used by any page, and the server explicitly retired `/api/market` because the implementation never existed. It was not the active Market Overview integration, which correctly uses `/api/data/indices`, `/api/data/history/:indexId`, `/api/data/portfolio-analytics` and `/api/data/stock/:symbol`.

Resolution:

- Delete the unused orphan hook and legacy API module rather than inventing a new backend route.
- Keep active market data on the existing `/api/data` integration.
- Fix Backtest V2 to use the central Node API origin.

## Flow Audit

| Flow | Status before correction | Evidence |
|---|---|---|
| React -> Node | Complete | Central API base exists, Backtest V2 now uses Node origin, and the retired orphan market hook/service were removed |
| Node -> SQLite | Verified | Live DB-backed routes and 22 suite files |
| Node -> FastAPI | Verified | Live consensus/chat health and 7 ML tests |
| Frontend -> Market APIs | Verified | Live indices/stock/history/analytics |
| Frontend -> Screener APIs | Verified | Live scan routes and UI tests |
| Frontend -> AI Consensus | Verified | Live TCS consensus |
| Frontend -> Risk | Verified | Holdings/analytics routes and UI tests |
| Frontend -> Portfolio | Verified | Portfolio suite and live browser/API evidence |
| Frontend -> Paper Trading | Verified | Account, preview, orders and no real-broker behavior |
| Frontend -> Feedback/HITL | Verified | Learning/status and feedback suites |

## Remaining Scope

- Full browser action walkthrough for every control remains manual.
- Live tick, global, fundamentals and real broker integrations remain outside the implemented scope.

## Final Resolution

- React -> Node: 100%.
- Applicable integration flows: 10/10 complete.
- Integration category: 100%.
- Browser verified Backtest V2 requests `http://localhost:3001/api/backtest-v2-results` and renders stored data.
