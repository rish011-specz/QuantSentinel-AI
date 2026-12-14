# Phase 14.1 - Bilingual User Guide and Stock Market Learning Centre

**Updated:** 2026-12-13 (IST)

## Summary

Phase 14.1 adds the bilingual User Guide and a 12-chapter Trading Academy to the existing QuantSentinel-AI frontend. It preserves existing routes, APIs, portfolio data, backtesting, HITL learning and Paper Trading behavior. No backend, ML, database, backtesting or backtest-v2 source was changed.

## Completed Features

### Application User Guide

- Expanded the dedicated [Guide page](/C:/Users/RISHIKA TIWARI/OneDrive/Documents/QUANTSENTINEL-AI/src/features/guide/GuidePage.jsx) to cover:
  - Dashboard
  - Professional Stock Terminal
  - Market Overview
  - Global Markets
  - Stock Screener
  - Watchlist
  - News and Sentiment
  - Portfolio
  - AI Signals
  - AI Consensus
  - Signal Review
  - AI Prediction
  - Backtest V2
  - Compliant Execution
  - Analytics
  - Risk Manager
  - Alerts
  - Project Progress
  - Quanty
  - Investing and Trading Information
  - Trading Academy
- Added quick-start steps, page purpose cards, data-source explanation, glossary and common questions.
- Added English/Hindi switching to the guide. Hindi page-title/page-card quick-start copy is available; not every historical glossary item has been translated yet.

### 12-Chapter Trading Academy

The [academy curriculum](/C:/Users/RISHIKA TIWARI/OneDrive/Documents/QUANTSENTINEL-AI/src/features/education/curriculum.js) now contains 12 chapters:

1. Understanding the Stock Market
2. Understanding Companies
3. How Stock Prices Move
4. Understanding Candlestick Charts
5. Candlestick Patterns
6. Understanding Charts
7. Technical Indicators
8. Fundamental Analysis
9. Order Types
10. Risk Management
11. Indian Stock Market
12. Learn Through Paper Trading

The academy includes:

- Beginner/intermediate level selection
- 12 selectable chapter cards
- Schematic candlestick demonstrations
- Candlestick-pattern diagrams
- Technical-indicator reference cards
- Searchable trading glossary
- Expandable lesson panels
- One bilingual knowledge-check quiz for every chapter
- Browser-local lesson completion
- Previous/next navigation
- Direct lesson hashes such as `#trading-academy/candlesticks`

### English and Hindi

- English remains the default.
- Hindi is available in the Academy, Guide and existing settings language selector.
- The selected language is stored in `qs_settings_v1`, the existing settings persistence mechanism.
- Browser verification confirmed Hindi loads after page reload.
- Module titles, summaries, several key lesson explanations and quiz copy are translated.

### Quanty and Contextual Help

- Quanty gains educational navigation commands for candlesticks, patterns, RSI/MACD/Bollinger, fundamental analysis, Paper Trading, risk and market basics.
- Quanty can open a chapter through the existing dedicated assistant route.
- Contextual Help buttons were added to Dashboard, Screener, Consensus, Risk, Paper Trading and News.
- Quanty suggestions include Hindi and English educational prompts where the selected language is Hindi.

### “Can I Invest?” Removal

- The standalone Investing/Trading page was identified as the renamed unwanted page.
- Its `investment-info` route and React component were removed completely.
- The sidebar entry, TopNavbar title mapping, Quanty navigation command and Guide links were removed.
- Direct `#investment-info` access falls back to Dashboard instead of rendering the removed page.

## Frontend Progress Audit

### What the specification cited

The attached specification described an existing frontend percentage of **79.3%**.

### What the project tracker showed before this phase

Before Phase 14.1 implementation, the live tracker computed:

- Overall project progress: **89.1%**
- Frontend progress: **81.7%**
- Backend: **100%**
- AI/ML: **100%**
- Integration: **95.5%**
- Testing: **75%**
- Documentation: **82.1%**

The 79.3% figure was not the currently computed live result in `PROJECT_PROGRESS.json`; it was an older or external reported status.

### Root causes of stale/reduced frontend status

1. Several completed modules still showed `Testing Required` instead of their verified browser status.
2. Browser verification evidence was often older or incomplete even though the route and component existed.
3. The frontend percentage is computed as an average of module gate values, not a manual progress value.
4. The 4-gate rubric gives browser verification 25%; modules without browser evidence remain only 75%.
5. Global Markets is intentionally `Not Started` because no global feed is connected, which should remain a true capability gap.
6. Some modules need dedicated browser action walkthroughs even if automated tests and builds pass.

### Current corrected result

After Phase 14.1 evidence was entered, the live tracker recalculated:

- Overall: **89.6%**
- Frontend: **82.7%**
- Backend: **100%**
- AI/ML: **100%**
- Integration: **95.5%**
- Testing: **75%**
- Documentation: **84.4%**

The increase reflects completed Academy/Guide implementation and browser evidence, not a formula rewrite or a manually changed frontend score.

## Verification

### Automated

- Production build passed: 3,706 modules transformed.
- Vitest + RTL: **21 files, 61/61 tests passed**.
- Navigation tests pass for direct lesson and symbol routes.
- Trading Academy tests pass for 12 modules and interactive glossary.
- Quanty navigation tests pass for existing route commands and the compatibility fix.
- Risk contextual Help tests pass.

### Browser

- Trading Academy loaded 12 chapter buttons.
- `#trading-academy/candlesticks` opened the Candlestick chapter.
- Hindi switch loaded Hindi title, module names, progress labels, quiz and lesson labels.
- Hindi preference persisted after browser reload.
- Guide loaded with no React duplicate-key warnings after the identified duplicate Screener entry was removed.
- Academy at 390px had `scrollWidth === clientWidth`.
- Dashboard, Screener, Consensus, Risk, Paper Trading and News all showed their contextual Help buttons.
- The sidebar no longer displays the Investing/Trading page name or “Can I Invest or Trade?”.
- No paper-trading order or other write action was submitted.

## Remaining Frontend Work

- Translate every pattern and indicator card, candle demo and disclaimer into natural Hindi.
- Translate all remaining lesson examples and Guide glossary/FAQ entries.
- Add a dedicated Guide test suite.
- Complete full theme-toggle, keyboard and route-specific action walkthroughs.
- Complete browser CRUD verification for modules still marked Testing Required.
- Preserve and disclose unsupported live/global/fundamentals/broker features.
- Existing Backtest V2 dev-origin API issue remains outside backtest-v2 source scope.

## Modified Areas

Major files changed:

- `src/features/education/curriculum.js`
- `src/features/education/bilingual.js`
- `src/features/education/TradingAcademyPage.jsx`
- `src/features/education/EducationHelpButton.jsx`
- `src/features/guide/GuidePage.jsx`
- `src/pages/settings/GeneralSettings.jsx`
- `src/components/Sidebar.jsx`
- `src/components/TopNavbar.jsx`
- `src/components/QuantyAssistant.jsx`
- `src/navigation.js`
- `src/App.jsx`
- `src/features/dashboard/DashboardPage.jsx`
- `src/features/screener/ScreenerPage.jsx`
- `src/features/consensus/ConsensusPage.jsx`
- `src/features/risk-manager/RiskManagerPage.jsx`
- `src/features/paper/PaperTradingPage.jsx`
- `src/features/news/NewsSentimentPage.jsx`
- `src/features/profile/ProfilePage.jsx`
- `PROJECT_PROGRESS.json`
