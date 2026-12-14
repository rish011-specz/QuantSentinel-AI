# IEEE Paper Final Audit

**Updated:** 2026-12-13

## Audit Result

**Academic status:** **Final PDF gate verified** (local five-page IEEE conference PDF; this is not a claim of external acceptance).

The manuscript is aligned with the implemented system and reports negative and unsupported findings honestly. Phase 16.1 shortened repeated prose while retaining the methodology, core implementation details, results, limitations, and references. The optimized source compiled locally to a five-page PDF and all five pages were rendered and inspected.

## Verified Technical Claims

| Manuscript Claim | Repository Evidence | Result |
|---|---|---|
| React 18 / Ant Design frontend | Vite build, lazy routes, browser route audit | Accurate |
| Node/Express/SQLite backend | 22 Node suite files passed, live API probes | Accurate |
| FastAPI/PyTorch/FinBERT/ChromaDB | 7 ML tests passed and live health/sentiment/LSTM endpoints responded | Accurate |
| Five-node LangGraph pipeline | `ml-service/consensus.py`, `server/features/consensus/routes.js`, live TCS consensus | Accurate |
| Daily OHLCV and EOD-only market data | Upstox cache, market-data tests, live TCS OHLCV | Accurate |
| Bounded HITL weight adaptation | `learner.js`, 12 learning tests, live learning status | Accurate |
| Practice broker without live broker | Execution and Paper Trading tests; live UI disclosures | Accurate |
| Backtest V2 negative test-period findings | Stored results and diagnostics suites passed | Accurate |
| 50.64% LSTM average vs 50.88% majority | `ml-service/lstm-results.json` and paper table | Accurate |

## Corrections Applied

1. Updated the implemented frontend architecture description to include the Professional Stock Terminal, Global Markets, News Sentiment, Trading Academy, Bilingual Guide and dedicated Quanty route.
2. Replaced stale software-verification totals for the 11 December run with evidence from the 13 December run:
   - 22 Node suite files checked and passing.
   - 21 Vitest files / 61 tests passing.
   - 7 Python ML tests passing.
   - Vite build passed with 3,706 transformed modules.
   - Browser route audit rendered 19 major routes and found no blank route or console error.
3. The manuscript already correctly distinguishes a research/decision-support prototype from autonomous trading.
4. The manuscript already separates implemented features from unbuilt Dhan broker, intraday, TimescaleDB/Redis/Airflow and neural retraining scope.

## Phase 16.1 Final Checks

- Compiled twice with MiKTeX pdfLaTeX 1.40.29 using `IEEEtran` conference class; the final log has no unresolved references, LaTeX warnings, or overfull boxes.
- Confirmed 5 Letter pages, all 13 bibliography entries, and all in-text citation/reference keys.
- Rendered and inspected each page. The title/authors, abstract, architecture diagram, Tables I–III, equations, and references fit without observed clipping or overlap.
- Confirmed the documented key findings remain unchanged: LSTM 50.64% vs 50.88% majority and 48.55% persistence; Backtest V2 -2.9% to -10.9% vs +5.8% Buy & Hold; HITL holdout tie rejected.
- Reference URLs are formatted and displayed; external URL availability was not tested.

## Formatting

The final PDF uses IEEE conference structure, IEEEtran, native TikZ architecture, and standard bibliography entries. It has:

- Abstract and keywords
- Introduction
- Related work
- Problem formulation
- Architecture
- Module methodology
- Experimental results
- Limitations
- Conclusion
- Bibliography
- Architecture figure and result tables

The verified PDF is `reports/IEEE_PDF/QuantSentinel-AI_IEEE_Paper.pdf` (5 pages). Recompile and re-inspect after any future source change.

## Data and Claims That Must Stay Explicit

- LSTM accuracy is near baseline and does not imply profitability.
- Backtest strategies underperformed Buy & Hold in the untouched test period.
- Daily market data is end-of-day, not live.
- Global markets and complete fundamentals remain outside the connected providers.
- Real-money and broker execution are not implemented.
- One-reviewer HITL evidence is insufficient to claim adaptation improvement.
