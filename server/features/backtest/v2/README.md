# Backtest v2 (QuantSentinel-AI)

Honest, validated backtesting. Nothing here changes LSTM, FinBERT, the frontend or the old backtester.

## Run it (from the project folder)

    node server/features/backtest/v2/test.js     # 15 tests, no internet, must all PASS
    node server/features/backtest/v2/run.js      # 30 stocks, 8 years, takes several minutes

Outputs: `backtest-v2.json` (for the dashboard), `backtest-v2-report.md`, `backtest-v2-report.html` (open in the browser: charts).
Candles are cached in `backtest-cache/`. Re-running uses the cache, so numbers are identical. Use `--refresh` to download again.

Options: `--symbols=RELIANCE,TCS`  `--years=8`  `--testYears=2`  `--valYears=2`  `--risk=0.02` (risk-based sizing)  `--out=name`

## What is different from the old backtester

- Same execution for strategies AND buy-and-hold (same dates, same costs): fee 0.1% + slippage 0.05% per side, signal at close, fill at next open.
- Intraday stop-loss and trailing stop (a gap below the stop fills at the open).
- Five strategies: baseline (your rules.js), trend, momentum breakout, mean reversion, regime-aware hybrid.
- Chronological split: train, validation, test (last 2 years). Parameters come from train + validation only.
  The test period is run exactly once, after selection. A test proves selection cannot see it.
- Extra metrics: Sortino, profit factor, average hold, average win/loss, exposure, buy-and-hold drawdown, sign test.

## Files

- `ind.js` causal indicators (SMA, EMA, RSI, ATR, ADX, breakout levels, ROC)
- `engine.js` execution engine and metrics
- `strategies.js` the five strategies and their small parameter grids
- `validate.js` split, market regime, parameter selection
- `pipeline.js` runs the whole experiment
- `report.js` statistics, markdown and HTML report
- `run.js` real-data runner (Upstox), `test.js` tests

## Rules for honest use

- Do not change the strategies after looking at the TEST table. If you do, say so in the paper.
- Report the result you get, including when it does not beat buy-and-hold.
