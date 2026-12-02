# Backtest v2 forensic diagnostics (read-only)

Generated 2026-12-02. 30 stocks. Nothing was optimised or changed. Decisions must use TRAIN/VALIDATION columns; TEST columns are for diagnosis only.

## 1. Reproduction and benchmark validation

- Baseline (rules.js): stored test avg return -6.03%, recomputed -6.03% -> MATCH
- Trend following: stored test avg return -10.92%, recomputed -10.92% -> MATCH
- Momentum breakout: stored test avg return -9.55%, recomputed -9.55% -> MATCH
- Mean reversion: stored test avg return -2.92%, recomputed -2.92% -> MATCH
- Regime-aware hybrid: stored test avg return -4.65%, recomputed -4.65% -> MATCH

Date/length checks strategy vs buy-and-hold: 450 checks, **0 mismatches**. Capital 100000, fee 0.10%, slippage 0.05% for all. Buy-and-hold enters at the first open of the segment (e.g. 2024-12-03); no strategy enters earlier: true.

### What "average return" means

Reported "Avg return" = arithmetic mean of each stock's own return (each stock traded alone with the full capital). That equals the total return of a STATIC equal-weight portfolio that is never rebalanced. Reported Sharpe and Max DD are means of per-stock numbers, NOT portfolio numbers (a portfolio is smoother because stocks do not move together).

| Series | Mean of stock returns | Median stock | Static equal-weight portfolio return | Portfolio Sharpe | Portfolio Max DD | Mean per-stock Sharpe | Mean per-stock Max DD |
|---|---|---|---|---|---|---|---|
| Buy & hold | 5.8% | 4.3% | 5.8% | 0.29 | -11.9% | 0.17 | -28.3% |
| Baseline (rules.js) | -6.0% | -6.7% | -6.0% | -0.46 | -10.2% | -0.21 | -22.9% |
| Trend following | -10.9% | -13.8% | -10.9% | -1.03 | -13.7% | -0.39 | -21.9% |
| Momentum breakout | -9.6% | -13.4% | -9.6% | -1.18 | -10.8% | -0.42 | -18.7% |
| Mean reversion | -2.9% | -3.4% | -2.9% | -1.16 | -3.6% | -0.26 | -7.7% |
| Regime-aware hybrid | -4.7% | -4.1% | -4.7% | -0.63 | -6.3% | -0.31 | -13.9% |

## 2. Stock-level performance (TEST period, total return)

Buy-and-hold: mean 5.8%, median 4.3%, mean without the top 3 stocks 0.4%, 19 of 30 stocks positive.

| Stock | Buy & hold | Baseline (rules.js) | Trend following | Momentum breakout | Mean reversion | Regime-aware hybrid |
|---|---|---|---|---|---|---|
| BAJFINANCE | 61.5% | 7.0% | -3.1% | 27.8% | 7.6% | -6.8% |
| ADANIPORTS | 54.5% | 13.5% | 0.4% | 15.4% | -8.4% | -14.3% |
| KOTAKBANK | 47.0% | 13.9% | 1.3% | -3.5% | 3.2% | -11.5% |
| TITAN | 39.0% | 5.3% | -13.9% | -8.2% | -6.4% | 11.4% |
| SBIN | 34.8% | 13.8% | -4.9% | -5.2% | -6.7% | 14.0% |
| JSWSTEEL | 32.4% | 7.3% | -28.8% | -26.3% | 14.6% | -7.8% |
| ICICIBANK | 26.0% | 6.6% | 4.0% | -13.2% | -3.3% | -20.5% |
| BHARTIARTL | 23.5% | -5.5% | 6.0% | -3.5% | 1.2% | -8.8% |
| AXISBANK | 22.7% | 22.2% | -15.5% | -8.5% | -1.5% | 5.4% |
| MARUTI | 18.8% | -3.3% | -2.8% | 2.1% | -7.8% | 7.0% |
| NESTLEIND | 13.4% | -11.8% | -9.2% | -15.8% | -16.8% | -4.2% |
| DRREDDY | 10.8% | -22.2% | -25.5% | -14.3% | -3.5% | -30.4% |
| LT | 9.8% | -18.5% | -13.7% | -16.6% | -14.0% | -12.3% |
| TATASTEEL | 9.6% | -6.9% | 3.1% | -29.1% | 1.8% | 10.8% |
| ULTRACEMCO | 5.5% | -4.5% | -17.0% | -17.1% | 4.6% | -7.9% |
| SUNPHARMA | 3.2% | -17.4% | -21.3% | -20.6% | 3.4% | -13.8% |
| ASIANPAINT | 2.9% | 13.6% | 7.5% | -0.8% | -9.6% | -1.6% |
| TECHM | 2.7% | -9.8% | -24.6% | -19.8% | -10.6% | -14.2% |
| RELIANCE | 2.1% | -6.5% | 3.1% | 8.5% | -8.4% | 3.7% |
| HDFCBANK | -6.1% | 2.4% | 2.9% | 6.5% | -3.6% | -9.3% |
| COALINDIA | -8.0% | -20.8% | -20.2% | -26.8% | 1.9% | 4.1% |
| NTPC | -9.7% | -6.9% | -18.4% | -13.9% | -1.9% | -3.4% |
| HINDUNILVR | -13.5% | -22.2% | -15.1% | -3.1% | -3.0% | -8.5% |
| ONGC | -15.4% | -22.9% | -9.2% | -13.6% | -5.3% | 3.7% |
| POWERGRID | -18.2% | -20.4% | -15.6% | -21.8% | -6.6% | -2.5% |
| HCLTECH | -25.7% | -1.0% | -27.5% | -19.7% | -7.2% | -3.4% |
| WIPRO | -34.8% | -26.9% | -18.4% | -27.6% | -8.6% | -4.1% |
| ITC | -35.0% | -7.1% | -3.5% | 0.0% | 0.0% | -4.0% |
| INFY | -38.2% | -22.0% | -21.9% | -16.3% | 6.4% | -2.2% |
| TCS | -41.5% | -29.8% | -25.8% | -1.7% | 0.7% | -8.0% |

## 3. Data quality

No suspected splits (moves below -35% or above +50%), OHLC errors or gaps over 7 days were found.

Candles per stock: 1982 to 1982. Zero-volume days total: 0. Days with |move| over 10% total: 121.

## 4. Costs, exposure and idle cash (TEST)

| Strategy | Net avg return | Gross (no fee/slippage) | Cost drag | Trades/stock/yr | Exposure | Net + idle cash at hypothetical yield (NOT a result, a what-if) |
|---|---|---|---|---|---|---|
| Baseline (rules.js) | -6.0% | -2.0% | 4.0% | 7.3 | 48% | 0.1% (at 6%/yr) |
| Trend following | -10.9% | -8.7% | 2.2% | 4.3 | 40% | -3.8% (at 6%/yr) |
| Momentum breakout | -9.6% | -8.3% | 1.3% | 2.5 | 29% | -1.2% (at 6%/yr) |
| Mean reversion | -2.9% | -1.9% | 1.0% | 1.6 | 5% | 8.3% (at 6%/yr) |
| Regime-aware hybrid | -4.7% | -3.3% | 1.4% | 2.5 | 21% | 4.7% (at 6%/yr) |

## 5. Trade analysis per strategy

### Baseline (rules.js)  params {"v":1}

| Part | Trades | Stops share | Avg winner | Avg loser | Avg MFE | Avg MAE | Losers that were up 3%+ | After stop: 20d fwd mean | Recovered after stop |
|---|---|---|---|---|---|---|---|---|---|
| train | 631 | 0% | 13.0% | -2.7% | 9.8% | -3.5% | 35% | 0.0% | 0% |
| val | 473 | 0% | 8.9% | -2.4% | 6.9% | -3.0% | 26% | 0.0% | 0% |
| test | 432 | 0% | 5.6% | -2.8% | 5.0% | -3.2% | 26% | 0.0% | 0% |

Exit reasons (TEST): signal 405 trades, win 26%, avg -0.8%, pnl -309569 | end 27 trades, win 81%, avg 5.4%, pnl 128722

Holding period (TEST): 1-5d: 120 trades, win 8%, avg -2.1% | 6-30d: 218 trades, win 20%, avg -1.9% | 31-90d: 69 trades, win 71%, avg 2.7% | 91d+: 25 trades, win 100%, avg 13.0%
Holding period (TRAIN): 1-5d: 178, win 8%, avg -1.9% | 6-30d: 251, win 15%, avg -2.1% | 31-90d: 144, win 69%, avg 3.5% | 91d+: 58, win 95%, avg 32.8%

Entry signal forward returns (from next open). Edge = signal mean minus all-days mean:

| Part | Horizon | Signal days | Signal mean | All-days mean | Edge | Signal hit rate | All-days hit rate |
|---|---|---|---|---|---|---|---|
| train | 5d | 12408 | 0.31% | 0.30% | 0.02% | 52% | 52% |
| train | 20d | 12408 | 1.24% | 1.62% | -0.39% | 54% | 57% |
| train | 60d | 12408 | 3.94% | 5.06% | -1.12% | 60% | 62% |
| val | 5d | 9323 | 0.20% | 0.23% | -0.04% | 52% | 53% |
| val | 20d | 9323 | 1.42% | 1.39% | 0.03% | 58% | 58% |
| val | 60d | 9323 | 4.20% | 4.44% | -0.24% | 64% | 65% |
| test | 5d | 6029 | -0.08% | 0.05% | -0.13% | 48% | 49% |
| test | 20d | 5750 | -0.67% | 0.31% | -0.98% | 47% | 50% |
| test | 60d | 5548 | -1.16% | 0.47% | -1.63% | 46% | 50% |

Random-entry control (same exits, stops and costs, entries at random days with the same frequency):
- train: actual 49.8% vs random mean 30.1% (5th-95th pct 19.9% to 41.7%); actual beats 100% of random runs
- val: actual 16.4% vs random mean 14.2% (5th-95th pct 10.9% to 18.3%); actual beats 83% of random runs
- test: actual -6.0% vs random mean -7.0% (5th-95th pct -9.7% to -3.9%); actual beats 67% of random runs

Best/worst entry conditions (train+validation, then test):
- [trainPlusVal] regimeAtEntry: bear n=58 win 62% avg 8.5%; bull n=950 win 30% avg 1.4%; side n=96 win 38% avg 3.2%
- [trainPlusVal] adx: ADX 20-30 n=388 win 34% avg 1.8%; ADX<20 n=622 win 32% avg 1.6%; ADX>30 n=94 win 34% avg 4.3%
- [trainPlusVal] rsi14: RSI 40-60 n=893 win 31% avg 1.4%; RSI<40 n=42 win 48% avg 0.1%; RSI>60 n=169 win 36% avg 4.9%
- [trainPlusVal] extensionAboveSma50: >5% above n=123 win 39% avg 5.5%; 0-5% above n=613 win 30% avg 1.6%; below SMA50 n=368 win 34% avg 1.1%
- [trainPlusVal] atrPercent: ATR 1.5-2.5% n=637 win 31% avg 1.2%; ATR<1.5% n=41 win 34% avg 0.9%; ATR>2.5% n=426 win 35% avg 3.1%
- [test] regimeAtEntry: bear n=153 win 36% avg -0.0%; bull n=188 win 23% avg -0.5%; side n=91 win 31% avg -0.8%
- [test] adx: ADX 20-30 n=172 win 33% avg -0.3%; ADX<20 n=219 win 27% avg -0.3%; ADX>30 n=41 win 27% avg -1.3%
- [test] rsi14: RSI 40-60 n=313 win 27% avg -0.1%; RSI<40 n=14 win 14% avg -0.5%; RSI>60 n=105 win 36% avg -1.1%
- [test] extensionAboveSma50: >5% above n=48 win 44% avg -0.3%; 0-5% above n=282 win 26% avg -0.5%; below SMA50 n=102 win 32% avg -0.1%
- [test] atrPercent: ATR 1.5-2.5% n=300 win 27% avg -0.4%; ATR<1.5% n=33 win 30% avg 0.3%; ATR>2.5% n=99 win 35% avg -0.6%

### Trend following  params {"trendLen":100,"adxMin":15,"trailAtr":3.5}

| Part | Trades | Stops share | Avg winner | Avg loser | Avg MFE | Avg MAE | Losers that were up 3%+ | After stop: 20d fwd mean | Recovered after stop |
|---|---|---|---|---|---|---|---|---|---|
| train | 416 | 76% | 12.5% | -4.8% | 12.7% | -4.6% | 49% | 0.6% | 54% |
| val | 301 | 75% | 9.7% | -3.5% | 8.7% | -3.7% | 42% | 1.6% | 59% |
| test | 252 | 71% | 5.5% | -4.2% | 6.0% | -4.2% | 40% | -0.2% | 44% |

Exit reasons (TEST): stop 150 trades, win 33%, avg -1.0%, pnl -147240 | signal 48 trades, win 4%, avg -3.2%, pnl -144879 | end 24 trades, win 71%, avg 3.8%, pnl 77105 | stop-gap 30 trades, win 20%, avg -3.9%, pnl -112438

Holding period (TEST): 1-5d: 17 trades, win 6%, avg -3.6% | 6-30d: 132 trades, win 11%, avg -3.7% | 31-90d: 89 trades, win 52%, avg 1.2% | 91d+: 14 trades, win 93%, avg 8.3%
Holding period (TRAIN): 1-5d: 25, win 12%, avg -2.9% | 6-30d: 176, win 11%, avg -4.5% | 31-90d: 173, win 69%, avg 4.6% | 91d+: 42, win 98%, avg 29.3%

Entry signal forward returns (from next open). Edge = signal mean minus all-days mean:

| Part | Horizon | Signal days | Signal mean | All-days mean | Edge | Signal hit rate | All-days hit rate |
|---|---|---|---|---|---|---|---|
| train | 5d | 12069 | 0.25% | 0.30% | -0.05% | 51% | 52% |
| train | 20d | 12069 | 1.36% | 1.62% | -0.27% | 54% | 57% |
| train | 60d | 12069 | 5.00% | 5.06% | -0.06% | 62% | 62% |
| val | 5d | 8442 | 0.21% | 0.23% | -0.02% | 52% | 53% |
| val | 20d | 8442 | 1.27% | 1.39% | -0.12% | 57% | 58% |
| val | 60d | 8442 | 4.19% | 4.44% | -0.26% | 63% | 65% |
| test | 5d | 5401 | -0.13% | 0.05% | -0.18% | 47% | 49% |
| test | 20d | 5124 | -0.85% | 0.31% | -1.16% | 46% | 50% |
| test | 60d | 4938 | -1.89% | 0.47% | -2.36% | 43% | 50% |

Random-entry control (same exits, stops and costs, entries at random days with the same frequency):
- train: actual 40.5% vs random mean 18.9% (5th-95th pct 11.7% to 26.7%); actual beats 100% of random runs
- val: actual 15.6% vs random mean 8.9% (5th-95th pct 4.9% to 13.0%); actual beats 100% of random runs
- test: actual -10.9% vs random mean -6.6% (5th-95th pct -9.3% to -4.0%); actual beats 0% of random runs

Best/worst entry conditions (train+validation, then test):
- [trainPlusVal] regimeAtEntry: bear n=48 win 63% avg 9.7%; bull n=613 win 41% avg 2.0%; side n=56 win 30% avg -1.9%
- [trainPlusVal] adx: ADX 20-30 n=324 win 42% avg 2.2%; ADX<20 n=317 win 43% avg 2.6%; ADX>30 n=76 win 34% avg 0.9%
- [trainPlusVal] rsi14: RSI 40-60 n=367 win 41% avg 2.2%; RSI<40 n=54 win 39% avg 1.7%; RSI>60 n=296 win 43% avg 2.4%
- [trainPlusVal] extensionAboveSma50: >5% above n=218 win 42% avg 2.5%; 0-5% above n=316 win 46% avg 3.1%; below SMA50 n=183 win 34% avg 0.5%
- [trainPlusVal] atrPercent: ATR 1.5-2.5% n=402 win 40% avg 1.6%; ATR<1.5% n=23 win 35% avg 1.6%; ATR>2.5% n=292 win 44% avg 3.1%
- [test] regimeAtEntry: bear n=78 win 28% avg -1.0%; bull n=115 win 30% avg -1.4%; side n=59 win 29% avg -1.5%
- [test] adx: ADX 20-30 n=113 win 29% avg -1.3%; ADX<20 n=115 win 27% avg -1.5%; ADX>30 n=24 win 42% avg -0.6%
- [test] rsi14: RSI 40-60 n=92 win 20% avg -1.6%; RSI<40 n=14 win 21% avg -1.9%; RSI>60 n=146 win 36% avg -1.1%
- [test] extensionAboveSma50: >5% above n=91 win 36% avg -1.4%; 0-5% above n=121 win 26% avg -1.4%; below SMA50 n=40 win 23% avg -0.8%
- [test] atrPercent: ATR 1.5-2.5% n=172 win 33% avg -0.9%; ATR<1.5% n=16 win 38% avg 0.9%; ATR>2.5% n=64 win 17% avg -3.1%

### Momentum breakout  params {"lookback":60,"breakout":55,"trailAtr":4}

| Part | Trades | Stops share | Avg winner | Avg loser | Avg MFE | Avg MAE | Losers that were up 3%+ | After stop: 20d fwd mean | Recovered after stop |
|---|---|---|---|---|---|---|---|---|---|
| train | 241 | 68% | 14.3% | -6.4% | 14.1% | -5.8% | 59% | 1.2% | 51% |
| val | 159 | 71% | 11.0% | -4.2% | 10.5% | -4.5% | 57% | 2.3% | 57% |
| test | 150 | 61% | 5.5% | -5.1% | 6.1% | -5.1% | 50% | 0.4% | 53% |

Exit reasons (TEST): stop 73 trades, win 33%, avg -2.1%, pnl -144658 | end 21 trades, win 57%, avg 2.2%, pnl 38756 | signal 37 trades, win 16%, avg -2.0%, pnl -66773 | stop-gap 19 trades, win 5%, avg -6.5%, pnl -113879

Holding period (TEST): 1-5d: 5 trades, win 0%, avg -5.0% | 6-30d: 59 trades, win 12%, avg -4.7% | 31-90d: 77 trades, win 36%, avg -1.0% | 91d+: 9 trades, win 89%, avg 8.3%
Holding period (TRAIN): 1-5d: 7, win 43%, avg -4.6% | 6-30d: 75, win 11%, avg -6.8% | 31-90d: 120, win 47%, avg 1.0% | 91d+: 39, win 97%, avg 27.3%

Entry signal forward returns (from next open). Edge = signal mean minus all-days mean:

| Part | Horizon | Signal days | Signal mean | All-days mean | Edge | Signal hit rate | All-days hit rate |
|---|---|---|---|---|---|---|---|
| train | 5d | 1370 | 0.27% | 0.30% | -0.03% | 50% | 52% |
| train | 20d | 1370 | 1.61% | 1.62% | -0.02% | 55% | 57% |
| train | 60d | 1370 | 5.29% | 5.06% | 0.23% | 63% | 62% |
| val | 5d | 930 | -0.24% | 0.23% | -0.47% | 46% | 53% |
| val | 20d | 930 | 0.93% | 1.39% | -0.46% | 55% | 58% |
| val | 60d | 930 | 4.01% | 4.44% | -0.43% | 62% | 65% |
| test | 5d | 577 | -0.41% | 0.05% | -0.45% | 43% | 49% |
| test | 20d | 527 | -0.81% | 0.31% | -1.12% | 45% | 50% |
| test | 60d | 510 | -2.17% | 0.47% | -2.63% | 44% | 50% |

Random-entry control (same exits, stops and costs, entries at random days with the same frequency):
- train: actual 21.8% vs random mean 29.6% (5th-95th pct 18.4% to 39.2%); actual beats 8% of random runs
- val: actual 8.4% vs random mean 10.5% (5th-95th pct 5.5% to 15.3%); actual beats 25% of random runs
- test: actual -9.6% vs random mean -4.1% (5th-95th pct -7.3% to -0.7%); actual beats 0% of random runs

Best/worst entry conditions (train+validation, then test):
- [trainPlusVal] regimeAtEntry: bear n=33 win 67% avg 10.5%; bull n=337 win 41% avg 1.8%; side n=30 win 23% avg -1.7%
- [trainPlusVal] adx: ADX 20-30 n=169 win 43% avg 2.4%; ADX<20 n=195 win 41% avg 2.0%; ADX>30 n=36 win 42% avg 2.8%
- [trainPlusVal] rsi14: RSI 40-60 n=6 win 33% avg 10.9%; RSI>60 n=394 win 42% avg 2.1%
- [trainPlusVal] extensionAboveSma50: >5% above n=329 win 42% avg 2.4%; 0-5% above n=71 win 41% avg 1.5%
- [trainPlusVal] atrPercent: ATR 1.5-2.5% n=233 win 42% avg 1.7%; ATR<1.5% n=19 win 42% avg 1.0%; ATR>2.5% n=148 win 41% avg 3.3%
- [test] regimeAtEntry: bear n=51 win 25% avg -2.7%; bull n=63 win 32% avg -1.6%; side n=36 win 28% avg -1.9%
- [test] adx: ADX 20-30 n=79 win 32% avg -1.9%; ADX<20 n=52 win 27% avg -1.9%; ADX>30 n=19 win 21% avg -2.9%
- [test] rsi14: RSI 40-60 n=1 win 0% avg -3.9%; RSI>60 n=149 win 29% avg -2.0%
- [test] extensionAboveSma50: >5% above n=120 win 31% avg -1.9%; 0-5% above n=30 win 20% avg -2.6%
- [test] atrPercent: ATR 1.5-2.5% n=105 win 30% avg -1.7%; ATR<1.5% n=14 win 29% avg -1.0%; ATR>2.5% n=31 win 26% avg -3.6%

### Mean reversion  params {"rsiEntry":20,"rsiExit":55,"stopAtr":3}

| Part | Trades | Stops share | Avg winner | Avg loser | Avg MFE | Avg MAE | Losers that were up 3%+ | After stop: 20d fwd mean | Recovered after stop |
|---|---|---|---|---|---|---|---|---|---|
| train | 191 | 16% | 3.3% | -5.6% | 4.2% | -4.3% | 21% | -3.2% | 45% |
| val | 153 | 14% | 2.6% | -3.6% | 3.0% | -3.2% | 7% | 1.3% | 52% |
| test | 95 | 27% | 2.5% | -4.5% | 2.8% | -3.7% | 9% | 3.3% | 58% |

Exit reasons (TEST): signal 69 trades, win 71%, avg 1.3%, pnl 85801 | stop 24 trades, win 0%, avg -6.4%, pnl -153443 | stop-gap 2 trades, win 0%, avg -10.2%, pnl -19918

Holding period (TEST): 1-5d: 12 trades, win 67%, avg -0.8% | 6-30d: 83 trades, win 49%, avg -0.9% | 31-90d: 0 trades, win 0%, avg 0.0% | 91d+: 0 trades, win 0%, avg 0.0%
Holding period (TRAIN): 1-5d: 41, win 66%, avg -0.3% | 6-30d: 150, win 68%, avg 0.6% | 31-90d: 0, win 0%, avg 0.0% | 91d+: 0, win 0%, avg 0.0%

Entry signal forward returns (from next open). Edge = signal mean minus all-days mean:

| Part | Horizon | Signal days | Signal mean | All-days mean | Edge | Signal hit rate | All-days hit rate |
|---|---|---|---|---|---|---|---|
| train | 5d | 427 | 0.51% | 0.30% | 0.21% | 60% | 52% |
| train | 20d | 427 | 0.92% | 1.62% | -0.71% | 55% | 57% |
| train | 60d | 427 | 4.36% | 5.06% | -0.69% | 66% | 62% |
| val | 5d | 371 | 0.52% | 0.23% | 0.29% | 59% | 53% |
| val | 20d | 371 | 0.80% | 1.39% | -0.59% | 57% | 58% |
| val | 60d | 371 | 4.47% | 4.44% | 0.02% | 63% | 65% |
| test | 5d | 228 | -0.21% | 0.05% | -0.26% | 44% | 49% |
| test | 20d | 225 | 0.45% | 0.31% | 0.14% | 49% | 50% |
| test | 60d | 213 | 0.25% | 0.47% | -0.22% | 49% | 50% |

Random-entry control (same exits, stops and costs, entries at random days with the same frequency):
- train: actual 2.5% vs random mean -0.2% (5th-95th pct -2.4% to 2.0%); actual beats 97% of random runs
- val: actual 2.0% vs random mean 0.2% (5th-95th pct -1.4% to 1.7%); actual beats 97% of random runs
- test: actual -2.9% vs random mean -0.6% (5th-95th pct -2.3% to 1.2%); actual beats 2% of random runs

Best/worst entry conditions (train+validation, then test):
- [trainPlusVal] regimeAtEntry: bear n=6 win 67% avg 0.7%; bull n=316 win 68% avg 0.7%; side n=22 win 36% avg -3.4%
- [trainPlusVal] adx: ADX 20-30 n=149 win 64% avg 0.4%; ADX<20 n=134 win 63% avg 0.1%; ADX>30 n=61 win 79% avg 1.1%
- [trainPlusVal] rsi14: RSI 40-60 n=118 win 66% avg 0.3%; RSI<40 n=226 win 66% avg 0.5%
- [trainPlusVal] extensionAboveSma50: >5% above n=6 win 100% avg 4.7%; 0-5% above n=70 win 69% avg 0.5%; below SMA50 n=268 win 65% avg 0.3%
- [trainPlusVal] atrPercent: ATR 1.5-2.5% n=196 win 65% avg 0.2%; ATR<1.5% n=2 win 100% avg 1.5%; ATR>2.5% n=146 win 68% avg 0.7%
- [test] regimeAtEntry: bear n=33 win 45% avg -1.3%; bull n=43 win 47% avg -1.4%; side n=19 win 74% avg 0.7%
- [test] adx: ADX 20-30 n=38 win 61% avg -0.7%; ADX<20 n=45 win 42% avg -1.2%; ADX>30 n=12 win 58% avg -0.5%
- [test] rsi14: RSI 40-60 n=43 win 58% avg -0.2%; RSI<40 n=52 win 46% avg -1.5%
- [test] extensionAboveSma50: >5% above n=2 win 0% avg -4.1%; 0-5% above n=22 win 68% avg 0.4%; below SMA50 n=71 win 48% avg -1.2%
- [test] atrPercent: ATR 1.5-2.5% n=68 win 51% avg -0.9%; ATR<1.5% n=7 win 57% avg 0.5%; ATR>2.5% n=20 win 50% avg -1.3%

### Regime-aware hybrid  params {"adxMin":15,"rsiEntry":25,"trailAtr":4}

| Part | Trades | Stops share | Avg winner | Avg loser | Avg MFE | Avg MAE | Losers that were up 3%+ | After stop: 20d fwd mean | Recovered after stop |
|---|---|---|---|---|---|---|---|---|---|
| train | 332 | 65% | 13.9% | -5.0% | 12.5% | -5.0% | 46% | 0.5% | 52% |
| val | 273 | 65% | 9.9% | -3.8% | 9.3% | -3.8% | 43% | 1.8% | 56% |
| test | 146 | 58% | 4.0% | -3.9% | 5.4% | -3.9% | 36% | 0.1% | 50% |

Exit reasons (TEST): stop 69 trades, win 41%, avg -0.9%, pnl -61522 | signal 61 trades, win 38%, avg -0.3%, pnl -18674 | stop-gap 15 trades, win 13%, avg -4.4%, pnl -60821 | end 1 trades, win 100%, avg 1.8%, pnl 1501

Holding period (TEST): 1-5d: 16 trades, win 31%, avg -1.5% | 6-30d: 72 trades, win 22%, avg -2.6% | 31-90d: 51 trades, win 51%, avg 0.2% | 91d+: 7 trades, win 100%, avg 7.9%
Holding period (TRAIN): 1-5d: 39, win 26%, avg -2.0% | 6-30d: 127, win 13%, avg -4.5% | 31-90d: 123, win 52%, avg 2.1% | 91d+: 43, win 95%, avg 27.9%

Entry signal forward returns (from next open). Edge = signal mean minus all-days mean:

| Part | Horizon | Signal days | Signal mean | All-days mean | Edge | Signal hit rate | All-days hit rate |
|---|---|---|---|---|---|---|---|
| train | 5d | 9747 | 0.19% | 0.30% | -0.11% | 50% | 52% |
| train | 20d | 9747 | 1.04% | 1.62% | -0.58% | 52% | 57% |
| train | 60d | 9747 | 4.00% | 5.06% | -1.06% | 59% | 62% |
| val | 5d | 8474 | 0.22% | 0.23% | -0.01% | 52% | 53% |
| val | 20d | 8474 | 1.25% | 1.39% | -0.14% | 57% | 58% |
| val | 60d | 8474 | 4.20% | 4.44% | -0.24% | 63% | 65% |
| test | 5d | 2667 | -0.14% | 0.05% | -0.19% | 49% | 49% |
| test | 20d | 2660 | -0.98% | 0.31% | -1.29% | 47% | 50% |
| test | 60d | 2660 | -1.59% | 0.47% | -2.06% | 46% | 50% |

Random-entry control (same exits, stops and costs, entries at random days with the same frequency):
- train: not computed for this strategy
- val: not computed for this strategy
- test: not computed for this strategy

Best/worst entry conditions (train+validation, then test):
- [trainPlusVal] regimeAtEntry: bull n=584 win 39% avg 2.2%; side n=21 win 52% avg -1.5%
- [trainPlusVal] adx: ADX 20-30 n=288 win 41% avg 2.0%; ADX<20 n=241 win 40% avg 2.6%; ADX>30 n=76 win 32% avg 0.7%
- [trainPlusVal] rsi14: RSI 40-60 n=276 win 41% avg 3.3%; RSI<40 n=74 win 42% avg -0.4%; RSI>60 n=255 win 38% avg 1.5%
- [trainPlusVal] extensionAboveSma50: >5% above n=180 win 32% avg 1.2%; 0-5% above n=236 win 48% avg 4.2%; below SMA50 n=189 win 37% avg 0.3%
- [trainPlusVal] atrPercent: ATR 1.5-2.5% n=349 win 38% avg 1.7%; ATR<1.5% n=22 win 41% avg 2.2%; ATR>2.5% n=234 win 43% avg 2.8%
- [test] regimeAtEntry: bull n=119 win 30% avg -1.6%; side n=27 win 67% avg 1.9%
- [test] adx: ADX 20-30 n=65 win 35% avg -1.2%; ADX<20 n=65 win 35% avg -0.8%; ADX>30 n=16 win 50% avg -0.7%
- [test] rsi14: RSI 40-60 n=64 win 34% avg -0.9%; RSI<40 n=22 win 50% avg 0.6%; RSI>60 n=60 win 35% avg -1.6%
- [test] extensionAboveSma50: >5% above n=26 win 35% avg -1.8%; 0-5% above n=81 win 35% avg -1.6%; below SMA50 n=39 win 44% avg 0.9%
- [test] atrPercent: ATR 1.5-2.5% n=108 win 33% avg -1.4%; ATR<1.5% n=20 win 35% avg -0.1%; ATR>2.5% n=18 win 61% avg 0.6%

## 6. Market regime classification

Does the regime label tell us anything about the next 20 days of the equal-weight market index?

| Part | Index return in part | Label | Days | Share | Mean next-20d index return | Hit rate |
|---|---|---|---|---|---|---|
| train | 112.8% | bull | 559 | 57% | 1.36% | 67% |
| train | 112.8% | side | 110 | 11% | -0.01% | 64% |
| train | 112.8% | bear | 120 | 12% | 5.80% | 89% |
| train | 112.8% | warm-up | 199 | 20% | 0.87% | 61% |
| val | 40.8% | bull | 488 | 98% | 1.50% | 68% |
| val | 40.8% | side | 8 | 2% | 4.45% | 100% |
| val | 40.8% | bear | 0 | 0% | 0.00% | 0% |
| val | 40.8% | warm-up | 0 | 0% | 0.00% | 0% |
| test | 7.3% | bull | 192 | 39% | -0.62% | 56% |
| test | 7.3% | side | 106 | 21% | 0.77% | 56% |
| test | 7.3% | bear | 199 | 40% | 1.06% | 58% |
| test | 7.3% | warm-up | 0 | 0% | 0.00% | 0% |

No suspected corporate-action jumps in the index inputs.

## 7. Train vs validation vs test Sharpe (overfitting or regime change?)

| Strategy | Train | Validation | Test |
|---|---|---|---|
| Baseline (rules.js) | 0.62 | 0.37 | -0.21 |
| Trend following | 0.52 | 0.33 | -0.39 |
| Momentum breakout | 0.29 | 0.26 | -0.42 |
| Mean reversion | 0.14 | 0.13 | -0.26 |
| Regime-aware hybrid | 0.36 | 0.32 | -0.31 |