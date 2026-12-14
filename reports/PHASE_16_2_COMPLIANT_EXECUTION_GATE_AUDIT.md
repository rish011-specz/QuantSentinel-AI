# Phase 16.2 — Compliant Execution Gate Audit

**Audit date:** 2026-12-13  
**Synopsis Objective 4:** **In Progress — 70% retained**  
**Conclusion:** A practice-only execution-gate flow and its 13 checks are implemented and covered by focused automated tests. This is not a SEBI-compliance implementation or certification. The 70% value is an informal progress estimate, not a reproducible score: no objective-level weighting rubric was found.

## Executive Findings

1. **The gate does not mediate every practice fill.** The server mounts both `/api/execution` and `/api/paper`; the latter exposes a direct `/order` handler that calls the paper `executeOrder` without invoking `evaluateControls`. A proposal rejected by the execution gate cannot be confirmed through that proposal, but practice orders can be placed through a separate route without the 13 gate checks. This is a material limitation of any claim that rejected orders cannot bypass the gate.
2. **Two BUY safeguards are configurable off.** `requireStopLossOnBuy` and `requireGuardrailForBuy` default to `true`, but are accepted settings. With either false, the corresponding check can pass without enforcing the stop-loss or Risk Guardrail. The settings route has no authentication middleware in the server setup; `confirmedBy` is also a supplied name, not an authenticated identity.
3. **Expiry has a bounded-sweep gap.** Expiry processing scans only the 200 newest proposals and uses strict `<` comparison. Confirmation does not independently compare the proposal expiry with the current time. Thus an overdue proposal outside that scan can remain `PENDING`; the exact-expiry instant is also not expired by the strict comparison.
4. **Fill and audit persistence are not atomic.** The practice fill commits before the proposal update and `ORDER_EXECUTED` audit append. An audit-write failure can therefore leave a practice fill without its matching audit event. No failure-injection test covers this sequence.
5. **The audit chain is tamper-evident, not tamper-proof.** SQLite triggers block ordinary UPDATE/DELETE and the verifier recomputes the chain, but a database-file operator can remove the triggers and rebuild it. Removing only the tail is detectable only if a trusted prior head hash was retained externally; no such anchoring is implemented.
6. **Unknown holding prices do not fail closed.** When a held symbol cannot be priced, the paper engine omits it from the post-trade account-value estimate and adds an informational warning, not a blocking error. This can overstate the estimated cash percentage and allow a BUY that violates the configured cash-buffer floor.
7. **Objective 4 remains incomplete.** Live broker execution, authenticated/verified reviewer identity, legal and regulatory review, and SEBI certification are not implemented. No evidence supports raising the percentage.

## Thirteen Pre-Trade Controls

The controls below are evaluated by `evaluateControls()` in [`controls.js`](../server/features/execution/controls.js#L67). For BUY proposals, the default path produces 13 checks; BUY-only safeguards are reported as not applicable for SELL orders.

| # | Control | Source verification | Audit result |
|---:|---|---|---|
| 1 | Kill switch | `KILL_SWITCH` check reads settings at the start of each assessment. | Implemented on the gate path and rechecked at confirmation. Because assessment awaits price/guardrail work before filling, a concurrent halt after the settings read may go unnoticed; no final atomic check is coupled to the fill. |
| 2 | Order validity | `ORDER_VALID` fails when `paper/engine.js` returns a blocked preview. | Implemented on the gate path for its preview checks. |
| 3 | Maximum quantity | `MAX_QUANTITY` compares quantity with the configured limit. | Implemented; limit is configurable. |
| 4 | Maximum order value | `MAX_ORDER_VALUE` compares preview value with the configured limit. | Implemented; limit is configurable. |
| 5 | Price freshness | `PRICE_FRESH` rejects an unreadable date and dates older than the configured maximum. | Implemented for stale/unreadable dates. A future price date produces a negative age and is not explicitly rejected. |
| 6 | Daily order limit | `DAILY_ORDER_COUNT` uses execution-gate proposal statistics. | Implemented for gate fills. Direct `/api/paper/order` fills are not included in those statistics. |
| 7 | Daily turnover limit | `DAILY_TURNOVER` uses gate proposal turnover. | Implemented for gate fills; it does not account for direct paper-route fills. |
| 8 | Duplicate order guard | `DUPLICATE` checks recent matching proposals at proposal time. | Implemented for sequential proposals. Confirmation intentionally skips the duplicate query, and simultaneous identical proposals can race before either proposal is stored; these cases are not covered by the suite. |
| 9 | Single-stock exposure | `POSITION_LIMIT` checks estimated post-BUY position percentage. | Implemented for BUYs on the gate path, using available end-of-day prices. |
| 10 | Cash buffer | `CASH_BUFFER` checks estimated post-BUY cash percentage. | Implemented for BUYs on the gate path, but missing prices for existing holdings are informational only; those holdings are omitted from the denominator, which can overstate cash percentage. |
| 11 | Stop-loss requirement | `STOP_LOSS_REQUIRED` fails for a BUY without a stop when enabled. | Default is enabled, but the setting can be disabled through the settings API. |
| 12 | Loss at stop-loss | `TRADE_RISK` estimates loss including charges and compares it with `riskPerTradePercent`. | Implemented when a stop is present. If stop-loss enforcement is disabled and no stop is supplied, the risk check passes as “No stop-loss to measure.” |
| 13 | Risk Guardrail `R = 1` | `RISK_GUARDRAIL` requires `approved === true`; unavailable, missing, or vetoed results fail closed. | Fail-closed behavior is implemented and tested when required. `requireGuardrailForBuy` can be disabled, so it is not unconditional. |

These are real code checks, but they are not globally enforced across the application because the separate paper-order endpoint can execute independently.

## Additional Gate Controls

- **Named confirmation:** `POST /proposals/:id/confirm` requires a non-empty `confirmedBy` string and stores it as the decision actor. It does not authenticate that person or bind the name to a user account.
- **Confirmation revalidation:** the route calls `assess()` again before execution, refreshing price, settings, daily gate statistics, and the BUY guardrail. Tests verify a kill switch enabled after proposal blocks confirmation. The decision and fill are not a single atomic operation.
- **Proposal expiry:** normal overdue proposals are expired and the suite verifies confirmation 11 minutes after a 10-minute TTL is refused. The bounded 200-proposal scan and missing direct expiry check described above leave an untested edge case.
- **Cancellation and concurrent confirmation:** status transitions prevent a cancelled proposal from being confirmed, and an atomic `PENDING -> CONFIRMING` claim prevents two simultaneous confirmations of the same proposal from creating two fills.
- **Audit log:** `auditLog.js` creates UPDATE/DELETE-blocking triggers, hashes each entry with the previous hash using SHA-256, and `verifyChain()` recomputes all stored rows from the genesis hash. The API exposes the server-side verifier, but its audit-list endpoint is capped at 500 rows and has no pagination; independently recomputing larger histories requires direct database access or another export. It is an application-level, local-database tamper-evidence mechanism, not independently anchored or tamper-proof.
- **Failure handling:** price/guardrail failures before fill refuse the order. However, the paper order transaction commits inside `executeOrder()` before proposal finalization and the execution audit append. A later database/audit failure can leave an inconsistent fill/proposal/audit state.

## Practice Versus Live Execution

[`broker.js`](../server/features/execution/broker.js) implements only `createPaperBroker()`. `resolveBroker()` throws `LiveBrokerNotImplemented` for any mode other than `paper`; tests assert live/Dhan modes are rejected. The execution route records `mode: "PAPER"` and the server advertises simulated execution. No live brokerage adapter, live account connection, real-money order, certified SEBI rules engine, or regulatory approval was found or exercised.

The existing practice simulator is separately mounted at `/api/paper`. Its `/order` handler performs the paper engine preview and then directly calls `executeOrder()`; it does not use the execution gate. Existing paper tests confirm that this direct practice-order flow is functional. This does not create live-trading capability, but it means the gate is not a mandatory application-wide precondition for practice fills.

## Tests and Evidence

Freshly run in this audit:

| Command | Result | Scope |
|---|---:|---|
| `node server/features/execution/test.js` | **9/9 passed** | Individual controls, guardrail fail-closed behavior, audit append-only/tamper detection, proposal/confirmation, rejection, kill switch, recheck, normal expiry, cancellation, settings validation, one-proposal concurrent confirmation, and no-live-broker behavior. |
| `node server/features/paper/test.js` | **11/11 passed** | Practice account and direct paper order integration, order validation, preview warnings, balances, sells, and review flow. |

Both suites use in-memory SQLite. Execution tests use fake prices, a fake clock and a fake guardrail; the adapter test uses mocked fetch responses. They do not prove live broker behavior, authentication, browser behavior, failure atomicity, direct-route gate enforcement, missing-holding-price handling, the expiry scan-boundary cases, simultaneous identical proposals, or kill-switch changes during an in-flight confirmation. No test or source file was modified.

Historical real-stack evidence is recorded in [`OBJECTIVE_4_EXECUTION_AUDIT.md`](./OBJECTIVE_4_EXECUTION_AUDIT.md): a practice BUY reportedly passed all 13 checks, was confirmed by a named reviewer, and produced a nine-entry chain that verified. That report also records browser verification as blocked. `PROJECT_PROGRESS.json` separately records a manual browser walkthrough as verified; this audit did not rerun either the real stack or browser, so the browser-status conflict remains unresolved.

### Evidence Paths

- Controls: [`server/features/execution/controls.js`](../server/features/execution/controls.js)
- Gate routes and confirmation flow: [`server/features/execution/routes.js`](../server/features/execution/routes.js)
- Gate storage and proposal state: [`server/features/execution/store.js`](../server/features/execution/store.js)
- Broker separation: [`server/features/execution/broker.js`](../server/features/execution/broker.js)
- Guardrail adapter: [`server/features/execution/guardrail.js`](../server/features/execution/guardrail.js)
- Audit log and verifier: [`server/features/execution/auditLog.js`](../server/features/execution/auditLog.js)
- Gate tests: [`server/features/execution/test.js`](../server/features/execution/test.js)
- Separate practice order route and tests: [`server/features/paper/routes.js`](../server/features/paper/routes.js), [`server/features/paper/test.js`](../server/features/paper/test.js)
- Practice valuation and fill storage: [`server/features/paper/engine.js`](../server/features/paper/engine.js), [`server/features/paper/store.js`](../server/features/paper/store.js)
- Route mounting: [`server/index.js`](../server/index.js)
- Current synopsis objective record: [`PROJECT_PROGRESS.json`](../PROJECT_PROGRESS.json), [`docs/SYNOPSIS_OBJECTIVE_AUDIT.md`](../docs/SYNOPSIS_OBJECTIVE_AUDIT.md)

## Objective 4 Status Recommendation

**Keep Objective 4 at `In Progress`, 70%; do not increase or mark complete.** The existing percentage is directionally plausible as an informal estimate of the implemented educational practice gate, but it is not reproducible from a documented scoring rubric and must not be presented as “70% SEBI compliance.” The gate’s separate-route bypass, optional safeguards, expiry boundary, lack of authenticated reviewer identity, and non-atomic audit/fill sequence further limit claims about complete enforcement.

Before any completion claim, the project would need, at minimum:

1. A clear decision whether all practice fills must pass the gate; if so, remove/route around the direct practice-order path or explicitly isolate it from the gated workflow.
2. Enforced mandatory BUY controls and authorized changes to safety settings; authenticate and verify reviewer identity.
3. Complete expiry enforcement at confirmation, without a bounded sweep being the sole protection.
4. Atomic or recoverable coordination between a fill, proposal status, and audit record; externally anchor audit heads if independent tamper evidence is required.
5. Tests for the identified bypass, setting changes, expiry boundary/old proposals, missing-price cash-buffer behavior, simultaneous duplicate proposals, in-flight kill-switch changes, and audit-write failures.
6. Separate live-broker implementation, legal/regulatory review, and actual SEBI certification/approval before claiming the original objective.

These are future tasks only; no live trading or regulatory certification was attempted. The audit did not modify source code, tests, execution settings, databases, backtesting, ML, or HITL functionality. No commit or push was made.
