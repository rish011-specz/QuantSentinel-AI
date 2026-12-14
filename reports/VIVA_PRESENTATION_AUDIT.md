# REM-03 — Viva Presentation Audit

**Date:** 2026-12-13  
**Status:** Source PowerPoint synchronized and structurally verified; exported PDF/DOCX and native slide rendering remain pending.

## Presentation Files Inspected

| File | Inspection result |
|---|---|
| `Downloads/Project PPT (2) (2).pptx` | Existing 8-slide viva source; outdated prediction, real-time-data and feedback-retraining claims. Synchronized in place to 13 slides. |
| `reports/QuantSentinel-AI_Corrected_Viva_Deck.pptx` | Existing repository copy; synchronized to match the source PowerPoint. SHA-256 hashes match. |
| `Downloads/New Microsoft PowerPoint Presentation.pptx` | Zero-byte file; not a readable presentation and not used as a source. |
| `Downloads/Project QuantSentinel -AI Presentation 2.docx` | Separate synopsis document, not the editable source deck; left unchanged. |
| `Downloads/QuantSentinel_AI_12Slides (1).pdf` | Static PDF; left unchanged because no presentation export/rendering application is available. |

The original PowerPoint is backed up at `Downloads/Project PPT (2) (2).REM03-backup.pptx`. The previous repository copy is retained at `reports/QuantSentinel-AI_Corrected_Viva_Deck.pre-REM03.pptx`.

## Corrections Completed

- Replaced the generic stock-prediction title and broad prediction claims with the implemented research, risk-gated evaluation and practice-execution scope.
- Added problem statement, research gap, literature context and the verified five-objective status. Objectives 1, 2, 3 and 5 are Verified Complete; Objective 4 remains In Progress at 70%.
- Added a three-tier architecture diagram and actual technology stack.
- Added the five-node LangGraph workflow: `lstm → sentiment → risk → rag → decide`.
- Added LSTM and FinBERT methodology, rule-based signals, the deterministic Risk Guardrail, HITL/RAG process and the actual learning-run outcome.
- Added Backtest V2 chronology, next-open execution/cost assumptions and a native results table.
- Added recorded software verification, practice execution limitations, future scope and selected references from the IEEE manuscript.
- Retained clear statements that live broker execution, SEBI certification and neural-network retraining from human feedback are not implemented.

## Evidence Cross-Check

The presentation uses the manuscript and project evidence reviewed for this task:

The current manuscript export used for the cross-check is `reports/IEEE_PDF/QuantSentinel-AI_IEEE_Paper.pdf`. It is a seven-page PDF; although its layout and contents were inspected, the stated six-page limit remains unmet, so REM-02 is still Partial.

- **LSTM:** 50.64% average accuracy; majority baseline 50.88%; persistence baseline 48.55%. The manuscript says no demonstrable edge.
- **Backtest V2:** mean test returns range from -2.9% to -10.9%; equal-weight Buy & Hold mean is +5.8%.
- **HITL:** 11 single-reviewer reviews (6 calibration, 5 holdout). The proposal was `REJECTED_NO_IMPROVEMENT`; agreement remained 70.0%, consistency remained 80.0%, and active weights remained at v1.
- **Objective 4 / execution:** practice-broker gate only, at 70% In Progress; no live broker and no SEBI certification.
- **Software verification:** the recorded Phase 15.5 evidence reports 25 Vitest files and 67 tests passed, plus a successful Vite build with 3,705 modules transformed. The slides explicitly limit these figures to that recorded verification scope.

Structural validation of the saved PPTX confirmed 13 slides, the required workflow and result claims, no out-of-bounds shapes, and no unsupported claim that the system continuously improves or is SEBI-certified. The slides explicitly state that certification is absent. The native result table contains all five strategy rows and the Buy & Hold row. The source and repository copies are both 2,535,342 bytes with SHA-256 `c0563fd5690c9d88cefc27621252eddb8e37a7111ebef06a5ffdcaa54dab5867`.

## Unresolved Items

- PowerPoint, LibreOffice and PowerPoint COM automation were unavailable in this environment. Therefore the updated deck could not be opened and visually rendered in a native slide viewer; verification was structural and text-based, not a rendered slide-by-slide visual review.
- The static PDF and synopsis DOCX were not re-exported or edited. If those are submission requirements, regenerate/update them from the synchronized PPTX using the institution’s presentation tooling.
- The bibliography entries were aligned to the manuscript; external URL availability and institutional formatting requirements were not independently checked.
- No source code, environment files, databases, IEEE paper files, or protected backend/ML/HITL/backtesting logic were changed. No progress percentages or objective statuses were altered.

## REM-03 Verdict

**Done for the editable source presentation:** the existing source PPTX and existing repository PPTX copy are synchronized and structurally verified. Do not interpret this as completion of the separate PDF/DOCX exports or as a change to overall project completion.
