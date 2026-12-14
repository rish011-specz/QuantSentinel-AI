# Synopsis Objective 3 — HITL Continual Learning Completion Audit

**Audit Date:** 2026-12-11 (IST)  
**Target Synopsis Objective:** Objective 3 — *Human-in-the-loop continual learning*  
**Historical verdict at the initial audit snapshot:** **PARTIALLY COMPLETE**

> **Superseding status note (2026-12-13):** The counts and run outcomes below describe the earlier audit snapshot. Later project evidence records a run on 11 validated single-reviewer reviews (6 calibration, 5 holdout) that returned `REJECTED_NO_IMPROVEMENT`; agreement remained 70.0%, consistency remained 80.0%, and active weights stayed at v1. The workflow is considered **Verified Complete as an implemented and verified review/adaptation pipeline**, not as evidence that adaptation improves decisions. Neural-network retraining from human feedback remains unimplemented. See `PROJECT_PROGRESS.json` and `reports/VIVA_PRESENTATION_AUDIT.md` for the later result.

---

## Executive Summary

Objective 3's backend feedback validation, HITL weight-adaptation engine (`server/features/feedback/learner.js`), persistent audit trail, consensus integration, and unit tests are implemented and verified in isolated tests (`learningTest.js` 12/12, `feedback/test.js` 3/3, `consensus/test.js` 3/3 — already verified earlier and not re-run in this pass). However, end-to-end live verification against `server/data/feedback.db` and the browser UI remains incomplete:

1. **Zero learning-eligible reviews (`0 / 10`):** None of the 9 existing feedback records in `server/data/feedback.db` satisfy all eligibility criteria (`validation_status = 'validated'`, directional `verdict` in `agree`/`disagree`, directional `bias` in `bullish`/`bearish`, and non-null `agent_votes_json`).
2. **No live promoted learning cycle:** All 3 recorded runs (`id` 1, 2, 3) returned `REJECTED_INSUFFICIENT_DATA` with active weights unchanged at baseline `v1` (`rules: 0.4, lstm: 0.3, sentiment: 0.3`).
3. **Browser UI verification blocked:** No non-DevTools built-in browser tool exists in this harness, and Chrome DevTools remote debugging previously failed (`ENOENT` on `C:\Users\RISHIKA TIWARI\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). No UI screenshots were captured.

---

## Task 1 — Browser Verification (`http://localhost:5173`)

- **Status:** `BLOCKED`
- **Reason / Exact Error:** This agent environment has no separate non-DevTools built-in browser tool; only the `browser` subagent (`chrome_devtools` MCP) is available. Prior Chrome DevTools verification failed with:
  `ENOENT: no such file or directory, open 'C:\Users\RISHIKA TIWARI\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'`
- **Evidence Captured:** None (`reports/OBJECTIVE_3_FINAL_VERIFICATION/` contains `VERIFICATION_NOTES.md`, zero screenshots).

---

## Task 2 — Eligibility Audit (`server/data/feedback.db`, Read-Only)

Rules in `server/features/feedback/learner.js` require all of:
1. `validation_status === 'validated'`
2. Directional `verdict` (`'agree'` or `'disagree'`; `'uncertain'` excluded)
3. Directional `bias` (`'bullish'` or `'bearish'`)
4. Non-null `agent_votes_json` (parsed `agentVotes !== null`)
5. Chronological ordering key uses `signal_as_of` (falling back to `created_at` and `id`), with minimum `MIN_VALIDATED_SAMPLES = 10`.

| ID | Symbol | Bias | Verdict | `signal_id` | `signal_as_of` | Source | `agent_votes_json` | `validation_status` | Created At | Eligibility Result & Failing Requirement(s) |
|---:|---|---|---|---|---|---|---|---|---|---|
| 1 | `TCS` | `bearish` | `agree` | `null` | `null` | `manual` | `null` | `validated` | `2026-12-02 12:03:08` | **INELIGIBLE** — Fails `agent_votes_json` (`null`); also missing `signal_as_of` (`null`). |
| 2 | `HDFCBANK` | `bearish` | `disagree` | `null` | `null` | `manual` | `null` | `validated` | `2026-12-02 12:03:21` | **INELIGIBLE** — Fails `agent_votes_json` (`null`); also missing `signal_as_of` (`null`). |
| 3 | `TCS` | `bullish` | `disagree` | `null` | `null` | `feedback_page` | `null` | `validated` | `2026-12-06 13:40:45` | **INELIGIBLE** — Fails `agent_votes_json` (`null`); also missing `signal_as_of` (`null`). |
| 4 | `TCS` | `bullish` | `agree` | `null` | `null` | `feedback_page` | `null` | `validated` | `2026-12-06 13:40:46` | **INELIGIBLE** — Fails `agent_votes_json` (`null`); also missing `signal_as_of` (`null`). |
| 5 | `TCS` | `bullish` | `uncertain` | `null` | `null` | `feedback_page` | `null` | `validated` | `2026-12-06 13:40:49` | **INELIGIBLE** — Fails directional `verdict` (`"uncertain"`), `agent_votes_json` (`null`), and `signal_as_of` (`null`). |
| 6 | `ICICIBANK` | `bullish` | `agree` | `null` | `null` | `feedback_page` | `null` | `rejected` | `2026-12-06 13:42:28` | **INELIGIBLE** — Fails `validation_status` (`"rejected"`), `agent_votes_json` (`null`), and `signal_as_of` (`null`). |
| 7 | `ICICIBANK` | `bullish` | `disagree` | `null` | `null` | `feedback_page` | `null` | `rejected` | `2026-12-06 13:42:29` | **INELIGIBLE** — Fails `validation_status` (`"rejected"`), `agent_votes_json` (`null`), and `signal_as_of` (`null`). |
| 8 | `TCS` | `bullish` | `agree` | `TCS:2026-12-04` | `2026-12-04` | `consensus` | `{"rules":1,"lstm":null,"sentiment":-1,"riskApproved":true}` | `pending` | `2026-12-06 13:44:34` | **INELIGIBLE** — Fails `validation_status` (`"pending"`). Has valid provenance (`agent_votes_json`) and `signal_as_of`. |
| 9 | `TCS` | `bullish` | `disagree` | `TCS:2026-12-04` | `2026-12-04` | `consensus` | `{"rules":1,"lstm":null,"sentiment":-1,"riskApproved":true}` | `pending` | `2026-12-06 13:44:36` | **INELIGIBLE** — Fails `validation_status` (`"pending"`). Has valid provenance (`agent_votes_json`) and `signal_as_of`. |

**Why count is `0 / 10`:**
- Of the 9 total rows, 5 are `validated` (`1..5`), 2 are `rejected` (`6..7`), and 2 are `pending` (`8..9`).
- All 5 `validated` rows (`1..5`) were created either manually (`1..2`) or via `feedback_page` (`3..5`) without consensus `agent_votes_json` provenance (`null`), and row `5` is additionally `uncertain`.
- Rows `8` and `9` were submitted from `consensus` with valid `signal_as_of` (`2026-12-04`) and `agent_votes_json`, but remain in `pending` validation status.

---

## Task 3 — Live API Verification (`GET` Only, `http://127.0.0.1:3001`)

Verified via `GET /api/feedback` and `GET /api/feedback/learning/status` (no `POST /api/feedback/learning/run` executed):

- **Stats:** `total: 9`, `validated: 5`, `pending: 2`, `rejected: 2`, `uncertain: 1`, `eligibleForLearning: 0`, `minRequiredForLearning: 10`.
- **Active Weights (`consensus_weights`):**
  - `version: 1`, `isActive: true`, `source: "baseline"`, `createdAt: "2026-12-06 10:38:40"`
  - `rules: 0.4`, `lstm: 0.3`, `sentiment: 0.3`
  - `weightVersions` contains **only `v1`**, proving weights remained unchanged after all rejected runs.
- **Recorded Learning Runs (`learning_runs`):**
  - **Run #1 (`2026-12-06 13:43:28`):** `engineVersion: "hitl-learner-v1.0"`, `previousVersion: 1`, `totalFeedbackCount: 7`, `validatedFeedbackCount: 0`, `validationResult: "REJECTED_INSUFFICIENT_DATA"`, `applied: false`, `appliedVersion: null`
  - **Run #2 (`2026-12-06 13:43:31`):** `engineVersion: "hitl-learner-v1.0"`, `previousVersion: 1`, `totalFeedbackCount: 7`, `validatedFeedbackCount: 0`, `validationResult: "REJECTED_INSUFFICIENT_DATA"`, `applied: false`, `appliedVersion: null`
  - **Run #3 (`2026-12-06 13:43:32`):** `engineVersion: "hitl-learner-v1.0"`, `previousVersion: 1`, `totalFeedbackCount: 7`, `validatedFeedbackCount: 0`, `validationResult: "REJECTED_INSUFFICIENT_DATA"`, `applied: false`, `appliedVersion: null`
- **Audit Log Chain (`learning_audit_log`):**
  - **17 sequential entries (`id` 1 through 17, zero gaps):**
    - `id 1..3`: `SUBMIT` (rows `3..5`, `feedback_page`)
    - `id 4..8`: `VALIDATE` (rows `1..5`)
    - `id 9..10`: `SUBMIT` (rows `6..7`, `feedback_page`)
    - `id 11..12`: `REJECT_FEEDBACK` (rows `7`, `6`)
    - `id 13..15`: `LEARN_RUN` (`runId 1..3`, `REJECTED_INSUFFICIENT_DATA`, `eligible: 0`)
    - `id 16..17`: `SUBMIT` (rows `8..9`, `consensus`)
  - Rows `1..2` (`2026-12-02`) predate `learning_audit_log` creation, so their initial `SUBMIT` actions are absent while their `2026-12-06` `VALIDATE` actions (`id 4, 5`) are logged cleanly.

---

## Outstanding Blockers for Objective 3 `COMPLETE`

1. **Collect and validate at least 10 provenance-tagged directional reviews (`agent_votes_json` non-null, `signal_as_of` populated, `verdict` `agree`/`disagree`, `validation_status = 'validated'`)** via the real Consensus -> Signal Review workflow (currently `0 / 10`; validating existing rows `8` and `9` alone would yield `2 / 10`, still needing 8 more across distinct signals/symbols).
2. **Execute one real learning cycle (`POST /api/feedback/learning/run`) once `eligibleForLearning >= 10`** and capture the evaluation period (`evalPeriodStart` < `evalPeriodEnd`), promotion/rejection result, and active weight state.
3. **Complete UI verification in a working Chrome/browser session** covering Consensus agent provenance, feedback submission, Signal Review validation, matching `0 / 10` (and updated `x / 10`) counter, learning run trigger/gating, and save screenshots to `reports/OBJECTIVE_3_FINAL_VERIFICATION/`.
