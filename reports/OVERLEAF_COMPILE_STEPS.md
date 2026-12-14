# IEEE Paper Compilation and Verification (`REM-02`)

**Status: Complete for the current source and PDF.** The final PDF was compiled locally, not in Overleaf, from `paper/QuantSentinel-AI_IEEE_Paper.tex` using MiKTeX pdfLaTeX 1.40.29 and the IEEEtran conference class. Overleaf provenance is not claimed.

## Verified Deliverable

- PDF: `reports/IEEE_PDF/QuantSentinel-AI_IEEE_Paper.pdf`
- Length: **5 Letter pages** (maximum allowed: 6)
- Size: 262,392 bytes.
- SHA-256: `9F33B6B1E7EF33327665EE0F60E7D62B257FFB75656FFCC3BCD4A3EE4A2F2311`
- Compiler: MiKTeX-pdfTeX 4.27, pdfTeX 1.40.29
- Compile: two final pdfLaTeX passes with package installation disabled; no unresolved references, LaTeX warnings, or overfull boxes in the final log.
- Visual audit: all five pages rendered and inspected individually after the final abstract and backtest-table-caption edits. Figure 1, Tables I–III, citations and references 1–13 are present; no clipping or overlap was observed. IEEEtran 10-point conference layout, Letter paper, and standard margins are retained. The backtest caption defines “Beat B&H” as stocks with a higher test return than Buy & Hold.
- Results retained: LSTM 50.64% vs 50.88% majority and 48.55% persistence; Backtest V2 returns -2.9% to -10.9% vs +5.8% Buy & Hold; the 11-review HITL proposal remains rejected with no improvement claim.

## Optional Overleaf Reproduction

The current deliverable is already compiled and does not require a manual Overleaf step. To reproduce it there:

1. Create/open the Overleaf project and upload `paper/QuantSentinel-AI_IEEE_Paper.tex` as `main.tex`.
2. Select **pdfLaTeX** and compile until references resolve.
3. Confirm the output is no more than six pages; inspect all pages, Figure 1, Tables I–III, and references.
4. Download the PDF and copy it to `reports/IEEE_PDF/QuantSentinel-AI_IEEE_Paper.pdf` only after verifying it.

Any future source change requires a fresh compile, page count, and page-by-page visual check before replacing the canonical PDF.
