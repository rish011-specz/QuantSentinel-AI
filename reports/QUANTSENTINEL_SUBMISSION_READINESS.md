# QuantSentinel-AI — Submission Readiness Report

**Audit date:** 3 December 2026
**Branch:** main
**Latest commit:** 6b6d029
**Status:** NOT YET SUBMISSION-READY — final academic and documentation checks remain.

## 1. Executive Summary

The application has passed the automated tests executed during this audit and its production frontend build succeeds.

However, the current ML evaluation does not demonstrate predictive improvement over the majority-class baseline. Backtest V2 strategies underperformed Buy & Hold on average during the untouched test period.

The IEEE paper, original seven-feature acceptance checklist, and final submission deadline have not yet been verified. These are outstanding requirements, not completed items.

## 2. Automated Test Results

**138/138 executed automated tests passed.**

Breakdown:

| Test group | Passed |
|---|---:|
| Seven backend feature suites | 70/70 |
| Frontend calculation and filter tests | 16/16 |
| Database, diagnostics, service and ML tests | 52/52 |
| **Total** | **138/138** |

Additional checks:
- Backtest V2 diagnostics: 9/9 passed.
- Legacy backtest checks: 5/5 passed.
- Python ML service tests: 3/3 passed.
- Git staged whitespace check: passed.
- `npm run build`: successful.

The production build still reports a large JavaScript chunk warning (approximately 1.97 MB before gzip). This is an optimization concern, not a build failure.

These results represent the test suites executed during this audit. They do not establish complete end-to-end validation of every production integration.

## 3. LSTM Evaluation

Evaluation script: `ml-service/lstm_eval.py`
Results file: `ml-service/lstm-results.json`

Configuration:
- 10 stocks.
- 11 chronological rolling folds per stock.
- 60 test observations per fold.
- 30-day input sequence.
- 15 training epochs.
- 42 fixed random seed.
- Training-only standardization.
- Comparison against majority-class and persistence baselines.

Average accuracy:

| Model | Average accuracy |
|---|---:|
| LSTM | 50.64% |
| Majority-class baseline | 50.88% |
| Persistence baseline | 48.55% |

Interpretation:
- LSTM underperformed the majority-class baseline by approximately 0.24 percentage points.
- It exceeded the persistence baseline by approximately 2.09 percentage points.
- These accuracy results do not establish profitability or trading usefulness.
- No confidence intervals or demonstrated statistical significance are available.

Reproducibility issue:
`lstm_eval.py` imports NumPy and pandas, but `ml-service/requirements.txt` does not currently list these dependencies. Verify and update the environment requirements before claiming reproducible installation.

## 4. Backtest V2 Evaluation

The V2 framework uses chronological train, validation and untouched test segments.

Data:
- 30 NSE stocks.
- 1,982 candles per stock.
- Period: 5 December 2018 to 2 December 2026.
- Train ends: 1 December 2022.
- Validation ends: 1 December 2024.
- Test ends: 2 December 2026.

Test-period average returns:

| Strategy | Average return | Buy & Hold | Sharpe | Profit factor |
|---|---:|---:|---:|---:|
| Baseline | -6.0% | 5.8% | -0.21 | 0.78 |
| Trend | -10.9% | 5.8% | -0.39 | 0.53 |
| Momentum | -9.6% | 5.8% | -0.42 | 0.43 |
| Mean reversion | -2.9% | 5.8% | -0.26 | 0.58 |
| Hybrid | -4.7% | 5.8% | -0.31 | 0.59 |

Interpretation:
- All five strategies had negative average test-period returns.
- All five had profit factors below 1.
- Buy & Hold returned an average of 5.8%.
- No strategy demonstrated superior average test-period performance over Buy & Hold.

The results must be presented honestly. Do not describe the strategies as profitable or claim that the system consistently beats the market.

Diagnostics:
- 9/9 diagnostic tests passed.
- 450 strategy-versus-Buy-and-Hold date/length checks passed.
- No date or length mismatches were found.
- Reproducibility and several accounting, cost and report-integrity checks passed.

Data-quality checks do not prove that every corporate action has been correctly adjusted. The current checks are not a substitute for independent data validation.

## 5. Dashboard Integration

The Backtest V2 dashboard integration has been committed.

The backend serves `backtest-v2.json` as the default metrics file.

Important limitation:
`backtest-v2-series.json` is currently absent. The API reports that equity curves, drawdown curves and trade history cannot be displayed without the series file.

The dashboard must not imply that these unavailable details are present.

## 6. Seven Feature Acceptance Checks

The original seven-item feature acceptance checklist has not been located in the project files searched during this audit.

Seven backend test suites were executed successfully, but these must not automatically be treated as the original seven acceptance checks.

**Status: NOT VERIFIED — original checklist required.**

## 7. IEEE Paper Review

The IEEE research paper was not available in the project files inspected during this audit. The files under `src/features/paper/` are application Paper Trading files, not the academic paper.

Outstanding:
- Review the actual paper against the implemented architecture.
- Verify all reported metrics against generated results.
- Correct claims that imply profitability or predictive superiority.
- Verify methodology, citations, limitations and reproducibility.
- Ensure figures and tables match the final experiment outputs.

**Status: PENDING — paper required.**

## 8. Submission Deadline

No explicit final submission date was found in the project documents searched.

**Status: USER INPUT REQUIRED.**

Do not assume a deadline.

## 9. Outstanding Work — Priority Order

### Critical
1. Confirm the actual submission deadline.
2. Locate and review the IEEE paper.
3. Obtain the original seven-feature acceptance checklist and verify each item.
4. Decide how to present the negative backtest and LSTM results honestly.
5. Resolve whether the missing backtest series file is required for the final demonstration.

### Important
6. Add missing NumPy and pandas dependencies to the ML requirements if they are required by the evaluation environment.
7. Verify data provenance, adjustment methodology and reproducibility.
8. Run a final application smoke test with the intended demonstration environment.

### Optional improvements
9. Reduce the production JavaScript bundle size.
10. Improve dashboard chart availability once valid series data is generated.

## 10. Git Status at Audit Time

Latest local commit:
`6b6d029 — Integrate backtest V2 dashboard and diagnostics`

The commit is one commit ahead of `origin/main` and has not yet been pushed.

The following untracked local artifacts were intentionally excluded from that commit:
- `backtest-v2-report.ORIGINAL.md`
- `backtest-v2-report.html`
- `backtest-v2.ORIGINAL.json`
- `schema-summary.mjs`

## Final Assessment

The software has substantial automated test evidence and a successful production build.

However, academic submission readiness is still conditional on reviewing the IEEE paper, confirming the original acceptance checklist, establishing the deadline, and resolving the demonstration-data limitation.

**Overall status: SOFTWARE TESTS PASSED; ACADEMIC SUBMISSION READINESS PENDING.**
