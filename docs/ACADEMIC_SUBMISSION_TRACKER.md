# QuantSentinel-AI — Academic Submission Tracker

**Target Deadline:** 10 December 2026  
**Authors:** Rishika Tiwari (2300101530115), Mohammad Zarque Shamshad (2300101530081), Arshil Abbas (2300101530034)  
**Mentors:** Dr. Dharmendra Kumar (Supervisor), Ms. Suchitra Dutta (Co-Mentor) — UCER Prayagraj / AKTU  

---

## 1. Readiness Snapshot

| Deliverable / Requirement | Status | Notes / Evidence |
|---|---|---|
| **Original B.Tech Synopsis Located & Audited** | **Complete** | Inspected `QuantSentinel_Synopsis_Filled.pdf` & `SRS.pdf`; documented in `SYNOPSIS_OBJECTIVE_AUDIT.md`. |
| **Verified Synopsis Objective Completion** | **60.0%** (`3/5` achieved & verified; `1/5` partial HITL contextual loop; `1/5` unimplemented live broker) | Risk Guardrail (`R in {0,1}`) and HITL-to-ChromaDB RAG sync wired and verified; partial/unbuilt scope documented honestly. |
| **Core Backend & ML Implementation** | **Verified** | `23/23` Node/frontend test suites (`0` failures), `7/7` ML tests, ChromaDB (`38` chunks), and live E2E flows verified. |
| **Frontend Production Build (`vite build`)** | **Passing** | Built cleanly in `20.35s` (`3,671` modules; single JS chunk warning `2,019.07 kB` non-blocking). |
| **Backtest V2 Series & Dashboard Charts** | **Complete & Verified** | `backtest-v2-series.json` generated with 100% metric match to `backtest-v2.json`. |
| **IEEE Research Paper LaTeX Updated** | **Updated & Self-Contained (needs PDF compile)** | Saved at `paper/QuantSentinel-AI_IEEE_Paper.tex` with native TikZ architecture figure (`\ref{fig:arch}`), 5-node consensus, and HITL-to-RAG details; upload directly to Overleaf to compile PDF. |
| **Live Browser UI Walkthrough** | **Pending (Manual)** | Browser automation blocked by tool quota (`429`); must be visually checked in Chrome before viva. |
| **Presentation Slides (`Project QuantSentinel -AI Presentation 2.docx` / PDF)** | **Needs Sync** | Update slides to match verified metrics (`50.64%` LSTM, Backtest V2 `-2.9%` to `-10.9%`, Upstox EOD data). |

---

## 2. Work That Must Be Completed Before 10 December 2026

1. **[Priority 1 — Highest] Manual Chrome UI Verification (15–20 min):** Start Node (`:3001`), FastAPI (`:8000`), and Vite (`:5173`), then walk through every page in `PROJECT_STATUS.md` Section 3 (especially Backtest V2 Charts/Trades tabs, 4-card Consensus + Risk Guardrail, Signal Review, AI Prediction, Quanty, Notification Bell, and Light/Dark theme).
2. **[Priority 2] Compile Updated IEEE Paper PDF (10 min):** Upload `paper/QuantSentinel-AI_IEEE_Paper.tex` directly into Overleaf (now self-contained with native TikZ Fig. 1—no missing external PNG dependencies), compile to PDF, verify table/figure widths, and export the final IEEE PDF.
3. **[Priority 3] Sync Viva Presentation / Report Slides (30 min):** Ensure slides in `Downloads/Project QuantSentinel -AI Presentation 2.docx` match the exact implemented stack (`Upstox EOD`, `SQLite`, `Express`, `FastAPI`, `5-node LangGraph`, `ChromaDB HITL sync`) and real evaluation figures from `QUANTSENTINEL_IMPLEMENTATION_REPORT.md` and `SYNOPSIS_OBJECTIVE_AUDIT.md`.
4. **[Priority 4 — Optional Before Viva] Clean Git Working Tree:** Confirm with the team whether to remove temporary `.bak` backup files before committing/pushing changes to GitHub.
