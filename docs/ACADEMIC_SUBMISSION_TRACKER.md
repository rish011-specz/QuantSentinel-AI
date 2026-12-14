# QuantSentinel-AI — Academic Submission Tracker

**Target Deadline:** 10 December 2026  
**Authors:** Rishika Tiwari (2300101530115), Mohammad Zarque Shamshad (2300101530081), Arshil Abbas (2300101530034)  
**Mentors:** Dr. Dharmendra Kumar (Supervisor), Ms. Suchitra Dutta (Co-Mentor) — UCER Prayagraj / AKTU  

---

## 1. Readiness Snapshot

| Deliverable / Requirement | Status | Notes / Evidence |
|---|---|---|
| **Original B.Tech Synopsis Located & Audited** | **Complete** | Inspected `QuantSentinel_Synopsis_Filled.pdf` & `SRS.pdf`; documented in `SYNOPSIS_OBJECTIVE_AUDIT.md`. |
| **Verified Synopsis Objective Completion** | **80.0% strict verified** (`4/5` objectives verified; Objective 4 remains In Progress at 70%) | Objectives 1, 2, 3 and 5 are Verified Complete. Objective 4 has only a practice-broker Compliant Execution Gate; live broker execution and SEBI certification are not implemented. |
| **Core Backend & ML Implementation** | **Verified** | `23/23` Node/frontend test suites (`0` failures), `7/7` ML tests, ChromaDB (`38` chunks), and live E2E flows verified. |
| **Frontend Production Build (`vite build`)** | **Passing** | Built cleanly in `20.35s` (`3,671` modules; single JS chunk warning `2,019.07 kB` non-blocking). |
| **Backtest V2 Series & Dashboard Charts** | **Complete & Verified** | `backtest-v2-series.json` generated with 100% metric match to `backtest-v2.json`. |
| **IEEE Research Paper PDF** | **Complete — 5-page PDF compiled and inspected** | Optimized `paper/QuantSentinel-AI_IEEE_Paper.tex` compiled locally with MiKTeX pdfLaTeX 1.40.29 using IEEEtran conference format. The final `reports/IEEE_PDF/QuantSentinel-AI_IEEE_Paper.pdf` has 5 Letter pages; all pages, Figure 1, Tables I–III, citations and references 1–13 were inspected. No unresolved references, LaTeX warnings, or overfull boxes remain. See `reports/PHASE_16_1_IEEE_SIX_PAGE_OPTIMIZATION_REPORT.md`. |
| **Live Browser UI Walkthrough** | **Partially Verified** | 26 active routes rendered with 390px/mobile checks and key interactions; full mutation/theme/keyboard/provider walkthrough remains manual. |
| **Viva Presentation (editable PPTX)** | **Complete — 13-slide deck verified** | `reports/QuantSentinel-AI_Corrected_Viva_Deck.pptx` matches the editable source deck; content was cross-checked against the current IEEE PDF. It preserves LSTM 50.64% vs 50.88% majority baseline and Backtest V2 strategy returns -2.9% to -10.9% vs +5.8% Buy & Hold. Separate static synopsis DOCX/PDF copies were not refreshed. |

---

## 2. Work That Must Be Completed Before 10 December 2026

1. **[Priority 1 — Highest] Manual Chrome UI Verification (15–20 min):** Start Node (`:3001`), FastAPI (`:8000`), and Vite (`:5173`), then walk through every page in `PROJECT_STATUS.md` Section 3 (especially Backtest V2 Charts/Trades tabs, 4-card Consensus + Risk Guardrail, Signal Review, AI Prediction, Quanty, Notification Bell, and Light/Dark theme).
2. **[Priority 2] Compile Updated IEEE Paper PDF (10 min):** Upload `paper/QuantSentinel-AI_IEEE_Paper.tex` directly into Overleaf (now self-contained with native TikZ Fig. 1—no missing external PNG dependencies), compile to PDF, verify table/figure widths, and export the final IEEE PDF.
3. **[Priority 3] Sync Viva Presentation / Report Slides (30 min):** Ensure slides in `Downloads/Project QuantSentinel -AI Presentation 2.docx` match the exact implemented stack (`Upstox EOD`, `SQLite`, `Express`, `FastAPI`, `5-node LangGraph`, `ChromaDB HITL sync`) and real evaluation figures from `QUANTSENTINEL_IMPLEMENTATION_REPORT.md` and `SYNOPSIS_OBJECTIVE_AUDIT.md`.
4. **[Priority 4 — Optional Before Viva] Clean Git Working Tree:** Confirm with the team whether to remove temporary `.bak` backup files before committing/pushing changes to GitHub.
