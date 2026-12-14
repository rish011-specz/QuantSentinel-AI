# Read-Only Real Broker Integration

## Selected broker and research

**Selected: Upstox Analytics API**, reusing the project's existing server-side `UPSTOX_ANALYTICS_TOKEN` configuration. Upstox documents its Analytics Token as read-only, limited to supported GET APIs, and unable to place or modify orders. The token is manually generated in Upstox Developer Apps, is documented as valid for one year, and only one Analytics Token is permitted per account.

Upstox's API documentation lists market-quote APIs as available without a static IP, while User, Portfolio, and Orders API categories require a whitelisted static IP. Verify the app's actual permissions and IP allowlist in Upstox Developer Apps before expecting account data to synchronize. The documented `/order/retrieve-all` endpoint returns the current trading day's order book, not an unrestricted historical archive.

| Broker | Documented capabilities | Read-only fit | Compatibility assessment |
|---|---|---|---|
| Upstox | OAuth trading token plus a separate Analytics Token; profile, holdings, positions, funds, current-day orders, and quotes have documented GET APIs. Some account-data API categories require static-IP allowlisting. | Strong: Analytics Token is explicitly GET-only/read-only and cannot perform trading operations. | Best fit: the project already uses Upstox market-data infrastructure and the Analytics Token. |
| Zerodha Kite Connect | Login/API-key access supports profile, holdings, positions, margins, orders, and quotes; the same API surface also documents order placement/modification/cancellation. Its long-standing read token is available only to certain approved platforms. | No generally available read-only scope was verified for this project. | Feasible in principle, but less suitable for the strict read-only requirement. |
| DhanHQ | Documents account tokens and portfolio/data APIs alongside a broad trading API surface. No dedicated generally available read-only token scope was verified in the reviewed docs. | No dedicated read-only access was confirmed. | Not selected. |

### Official documentation reviewed

- [Upstox Analytics Token](https://upstox.com/developer/api-documentation/analytics-token/)
- [Upstox Authentication](https://upstox.com/developer/api-documentation/authentication/)
- [Upstox Get Token and expiry](https://upstox.com/developer/api-documentation/get-token/)
- [Upstox profile](https://upstox.com/developer/api-documentation/get-profile/)
- [Upstox holdings](https://upstox.com/developer/api-documentation/get-holdings/)
- [Upstox positions](https://upstox.com/developer/api-documentation/get-positions/)
- [Upstox funds and margin](https://upstox.com/developer/api-documentation/get-user-fund-margin/)
- [Upstox order book](https://upstox.com/developer/api-documentation/get-order-book/)
- [Upstox market quotes](https://upstox.com/developer/api-documentation/get-full-market-quote/)
- [Zerodha Kite Connect API](https://kite.trade/docs/connect/v3/)
- [Zerodha authentication](https://kite.trade/docs/connect/v3/user/)
- [Zerodha portfolio](https://kite.trade/docs/connect/v3/portfolio/)
- [Zerodha orders](https://kite.trade/docs/connect/v3/orders/)
- [DhanHQ API v2](https://docs.dhanhq.co/api/v2/)
- [DhanHQ authentication](https://docs.dhanhq.co/api/v2/authentication)

## Implemented

- Separate `/api/real-broker` module and dedicated **Real Broker (Read-Only)** page.
- Server-side, explicitly opt-in configuration; the browser never receives a token and has no credential input.
- Only documented Upstox GET endpoints are implemented: profile, long-term holdings, short-term positions, equity funds/margin, current-day order book, and quote snapshots for returned account instruments.
- Local-application request-origin and loopback checks, `Cache-Control: no-store`, masked account identifiers, minimized response fields, request timeouts, and safe error mapping.
- Disconnected, not-yet-verified, connected, expired, access-denied/static-IP, rate-limit, and network error states.
- Partial dataset errors are displayed independently. No personal account data is persisted to the project database.
- The new page and backend are separate from Paper Trading and `/api/execution`; no order placement, modification, cancellation, OAuth trading-token flow, or automated trading endpoint was added.

## Files added or updated

- Added `server/features/real-broker/upstoxReadOnly.js`, `server/features/real-broker/routes.js`, and `server/features/real-broker/test.js`.
- Added `src/features/real-broker/RealBrokerPage.jsx`, `src/features/real-broker/realBrokerApi.js`, `src/features/real-broker/realBroker.css`, and `src/features/real-broker/RealBrokerPage.test.jsx`.
- Updated `server/index.js` to mount the separate read-only route, `server/.env.example` with opt-in configuration, and `src/App.jsx`, `src/navigation.js`, `src/components/Sidebar.jsx`, and `src/components/TopNavbar.jsx` for navigation.
- Added this report.

## Configuration and remaining requirements

1. In Upstox Developer Apps, generate an Analytics Token and confirm the app's API permissions.
2. For profile, holdings, positions, and order data, confirm Upstox's current static-IP requirements and whitelist the backend's egress IP where required. This local development machine has not been verified as having a whitelisted static IP.
3. Keep the token in `server/.env` or the deployment secret manager only. Set `UPSTOX_BROKER_READONLY_ENABLED=true`; do not commit secrets. The existing market-data provider also uses `UPSTOX_ANALYTICS_TOKEN`.
4. Restart the backend, open the Real Broker page, and explicitly choose **Verify connection** and **Sync account data**. This implementation was not supplied with broker credentials and no real account request or successful live connection has been verified.
5. To disable only this feature, set `UPSTOX_BROKER_READONLY_ENABLED=false`. Revoking the shared Analytics Token at Upstox may also affect existing Upstox market-data calls.

Account/profile/portfolio/order responses may be denied until Upstox permissions and static-IP requirements are satisfied. Market data is a request-time snapshot; no streaming feed is included. Order history is limited to the provider endpoint's current-day response. The last synchronization timestamp is in process memory and resets when the backend restarts.

## Verification

Automated tests use explicitly synthetic fixtures and mocked HTTP responses only; they verify request methods, allowed upstream paths, response redaction, connection/error states, local-only access, and sync presentation. They are **not** evidence of a real broker connection or account data.

- `node server/features/real-broker/test.js`: all 7 broker-adapter and route checks passed.
- `npm run test:ui -- src/features/real-broker/RealBrokerPage.test.jsx src/navigation.test.jsx src/features/paper/PaperTradingPage.test.jsx`: 18/18 tests passed.
- `node server/features/paper/test.js`: 11/11 existing simulated-trading tests passed.
- `node server/features/execution/test.js`: 9/9 existing practice-gate tests passed.
- JavaScript/JSX syntax transforms passed for the app route, navigation, sidebar, top navbar, broker page, and broker page test.
- Local `GET /api/real-broker/status` returned HTTP 200 with `disconnected`; the route did not contact Upstox. The Vite root returned HTTP 200.
- Browser visual verification remains pending: the shared Chrome page at `localhost:5173/#real-broker` displayed a blank surface. UI tests passed, but no browser-render claim or screenshot is recorded.

No live broker call was made during implementation. The read-only module must not be described as a completed broker connection until the user's actual Upstox token, API permissions, static-IP allowlisting (where required), and successful live synchronization have been verified.

## Execution and regulatory boundary

This feature is read-only and is not SEBI certification, legal advice, or a compliance approval. The existing Paper Trading remains simulated, and the Compliant Execution Gate remains practice-only. Neither is connected to this data module.
