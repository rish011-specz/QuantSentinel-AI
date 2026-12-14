# Phase 15 Baseline Project Audit

**Baseline timestamp:** 2026-12-13

## Scope

This baseline records the state before Phase 15 modifications. It is based on repository files and available local services; it does not claim completion without executable evidence.

## Initial Observations

- Frontend: 27 registered hash routes, React.lazy route splitting, a 12-chapter Trading Academy and dedicated User Guide are implemented.
- Latest live tracker: overall 89.6%, frontend 82.7%, backend 100%, AI/ML 100%, integration 95.5%, testing 75%, documentation 84.4%.
- Node backend is listening on port 3001 and Vite is available on port 5173 during the audit.
- FastAPI ML service is listening on port 8000.
- A Backtest V2 browser issue was previously recorded: the frontend may request `/api/backtest-v2-results` from the Vite origin instead of the API origin.
- Global Markets explicitly discloses unsupported global/FX/commodity data and must not be treated as live global market coverage.
- Paper Trading remains simulated; no real broker, real-money order or live broker integration should be represented as implemented.
- The obsolete “Can I Invest or Trade?” label was not found in the current frontend source.
- Trading Academy remains available; the unwanted Investing/Trading Information page was removed during the Phase 15 page-removal correction.

## Verification Gates to Resolve

1. Confirm every route and major action in the browser.
2. Re-run frontend, backend, market-data and ML test suites.
3. Verify live `/health`, `/api/health`, `/api/progress`, sentiment, consensus and RAG endpoints.
4. Check database and API configuration without deleting or resetting data.
5. Confirm paper and HITL actions remain safe and unchanged.
6. Compare IEEE manuscript claims, metrics, architecture and limitations with executable evidence.
7. Fix critical/high defects that are safe and directly attributable to current code.

## Known Limits

- No live tick or intraday market feed.
- No live international index/FX/commodity feed.
- No complete company fundamentals provider.
- Live broker execution is not implemented.
- Browser screenshots and interaction checks may require the existing shared browser.
- IEEE PDF compilation is not possible locally unless a TeX compiler is available; any PDF claim requires an actual generated PDF.
