# REM-03 Viva Presentation Synchronization

**Status:** Complete for the editable PowerPoint source; cross-checked against the current compiled IEEE PDF.  
**Updated:** 2026-12-13  
**Canonical source deck:** `C:\Users\RISHIKA TIWARI\Downloads\Project PPT (2) (2).pptx`  
**Repository copy:** `reports/QuantSentinel-AI_Corrected_Viva_Deck.pptx`

The existing 8-slide source deck was synchronized in place and expanded to 13 slides. The original source and repository copy now have matching SHA-256 hashes. The original deck backup is `C:\Users\RISHIKA TIWARI\Downloads\Project PPT (2) (2).REM03-backup.pptx`; the prior repository copy is retained as `reports/QuantSentinel-AI_Corrected_Viva_Deck.pre-REM03.pptx`.

## Synchronized Slide Map

1. **Title:** Updated to describe an NSE research, risk-gated evaluation and practice-execution platform; retained author and supervisor names.
2. **Research problem, gap and objectives:** Describes the research motivation and literature context. Objectives 1, 2, 3 and 5 are Verified Complete; Objective 4 is In Progress at 70%.
3. **Architecture and technology stack:** React/Vite/Ant Design/Recharts; Node/Express/SQLite; FastAPI/PyTorch/FinBERT/LangGraph/ChromaDB; EOD and RSS data flow.
4. **Five-node LangGraph workflow:** `lstm → sentiment → risk → rag → decide`, including the post-vote risk veto.
5. **Signal methodology:** Daily LSTM, FinBERT and explainable rule signals, with the LSTM's measured baselines.
6. **Risk Guardrail:** ATR ≤ 3.5%, 30-day annualized volatility ≤ 35%, and 60-day maximum drawdown ≥ -15%; veto cannot be bypassed.
7. **RAG and HITL:** SQLite review provenance, ChromaDB context and the 11-review learning run. Proposed weights were rejected; weights remained at v1; no neural retraining.
8. **Backtest V2 methodology:** 30-stock chronological train/validation/untouched-test periods, next-open execution and stated fees/slippage.
9. **Measured results:** Native PowerPoint table for all five negative strategy returns and the +5.8% Buy & Hold mean; LSTM baseline comparison.
10. **Software verification:** Recorded Vitest result (25 files / 67 tests) and Vite build result (3,705 modules), with scope limitations stated.
11. **Practice execution:** Simulated flow, 13 educational controls and explicit absence of a live broker or SEBI certification.
12. **Limitations and future work:** EOD-only scope, no demonstrated LSTM edge, negative strategy results, single-reviewer HITL limitation, and future evaluation needs.
13. **Selected references:** Literature and evaluation references aligned with the IEEE manuscript bibliography.

## Preserved Verified Findings

- LSTM accuracy: **50.64%**; majority baseline: **50.88%**; persistence: **48.55%**.
- Backtest V2 strategy mean test returns: **-2.9% to -10.9%**; equal-weight Buy & Hold mean: **+5.8%**.
- HITL adaptation: `REJECTED_NO_IMPROVEMENT`; holdout agreement **70.0% → 70.0%**, consistency **80.0% → 80.0%**; proposed weights not promoted, active weights remained at v1.
- Practice Trading and Compliant Execution are simulated only. **No live broker**, **no SEBI certification**, and **no neural-network retraining from human feedback**.

## Final Cross-Check

The 13-slide editable source and repository copy were reopened after the current PDF export was added. The native PowerPoint results table contains all five strategy rows, with returns from -2.9% to -10.9% and Buy & Hold at +5.8%. LSTM accuracy and both baselines match the paper (50.64%, 50.88%, 48.55%). HITL outcome and simulated-only execution claims are consistent with the paper's limitations. The copies are byte-identical and all slide shapes remain within slide boundaries.

## Remaining Presentation Exports

The existing DOCX synopsis and `Downloads/QuantSentinel_AI_12Slides (1).pdf` were not edited or re-exported. They are separate static/document artifacts; use the synchronized PPTX as the current viva presentation. Refreshing those artifacts is a separate manual export/edit task if they are required for submission.
