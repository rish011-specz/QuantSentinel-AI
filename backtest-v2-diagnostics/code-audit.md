# Backtest v2: code audit (written BEFORE looking at trade-level data)

Scope: engine.js, ind.js, strategies.js, pipeline.js, validate.js, report.js, run.js. Nothing was changed.
Evidence level: [CONFIRMED] = proven by code reading plus a probe or test. [HYPOTHESIS] = plausible, needs the diagnostic data.

## Confirmed: benchmark and metric definitions
1. [CONFIRMED] Buy-and-hold runs through the SAME function (runSegment) with the same segment indexes, capital, fee, slippage and forced end-of-segment sale as every strategy. Dates, costs and execution are identical by construction. diagnose.js re-checks this on your data.
2. [CONFIRMED] "Avg return" is the ARITHMETIC MEAN of per-stock returns (each stock traded alone with the full capital). Mathematically this equals the total return of a static equal-weight portfolio that is never rebalanced (probe: 0.066667 = 0.066667).
3. [CONFIRMED] "Sharpe" and "Max DD" in the summary table are MEANS OF PER-STOCK numbers, not portfolio numbers. A diversified portfolio has a shallower drawdown than the average single stock, so the reported buy-and-hold drawdown (-28.3%) overstates the drawdown of owning all the stocks together, and the same applies to every strategy.
4. [CONFIRMED] Profit factor, win rate, average hold are pooled over all trades of all stocks.

## Confirmed defects and weaknesses
5. [CONFIRMED DEFECT] Hybrid strategy, mean-reversion leg. In a sideways regime the hybrid opens mean-reversion trades but runs them with the TREND leg's settings: stop = trailAtr (3 or 4 ATR) instead of 2-3 ATR fixed, and NO 15-day time limit (hybrid.maxHold = null, standalone meanrev.maxHold = 15). Probe: hybrid.maxHold=null vs meanrev.maxHold=15; hybrid.stopAtr=4 vs 2.5. This makes the hybrid's sideways leg a different strategy from the one described, and its results should not be read as "trend + mean reversion".
6. [CONFIRMED VULNERABILITY] The market regime comes from an equal-weight index built from raw closes with no outlier filter. Probe: one unadjusted 10:1 split in ONE of 30 stocks changed the regime label on 64 of 599 days (11%). If any stock has an unadjusted corporate action in the data, regime-based decisions (hybrid) are corrupted. run.js flags only moves above 25% in dataWarnings and does not exclude them. Whether this happened in your data is unknown until diagnose.js checks it.
7. [CONFIRMED MODELLING CHOICE] Idle cash earns 0%. Buy-and-hold is always invested, so any strategy that is out of the market is penalised by the risk-free rate on the idle part. This is a mechanical drag, not a signal problem. Size depends on exposure (measured by diagnose.js).
8. [CONFIRMED] Round-trip cost is about 0.30% (0.10% fee + 0.05% slippage, both sides). A strategy that is always invested and trades 20 round trips a year pays about 6% a year. Whether this matters depends on trades per year (measured by diagnose.js).
9. [CONFIRMED] Sizing and allocation: each stock is traded alone, 100% of its own capital when in a position (riskPct is off by default). There is no portfolio-level capital allocation, no max-positions rule and no drawdown control. The summary therefore describes 30 independent all-in accounts.
10. [CONFIRMED] The held-out test window has now been LOOKED AT (aggregate results). Any design change inspired by those numbers contaminates it. It can still be used for diagnosis, not for selecting anything.
11. [CONFIRMED] backtest-v2.json stores only metrics, no trades. Trade-level forensics therefore needs a recomputation from backtest-cache/ with the stored parameters, which diagnose.js does.

## Checked and found correct (no defect found)
- Indicators are causal (prefix-invariance test). Strategies use no future data (future-mutation test). Selection never sees the test period (test with wildly different test prices).
- Signal at close, fill at next open; gap-through-stop fills at the open; intraday stop fills at the stop; trailing stop only ratchets up; cooldown after stop-outs.
- Segments are chronological and non-overlapping; indicators are warmed up on history before each segment.
- Not audited: server/features/signals/indicators.js and rules.js (not available to me). The baseline's internal look-ahead safety is assumed, not proven.

## Observation about your earlier "short trades lose, long trades win" statistic
[CONFIRMED, mechanical] On pure random-walk SYNTHETIC data the same pattern appears (short trades about 10-20% win rate, 90+ day trades near 100%). With stop/trailing/signal exits, a trade can only last long if price went up, and losing trades are cut short. So "long trades win more" is largely a survivorship-in-time effect of the exit rules, not evidence that holding longer creates profit. Do not design around it.

## Cannot conclude yet (needs diagnose.js output)
Entry quality, exit quality, stop frequency and whipsaw rate, cost drag in numbers, exposure, per-stock winners and losers, whether regime labels predict anything, whether data has corporate-action jumps, and whether the problem is overfitting (train/validation Sharpe high, test low) or no edge at all (low everywhere).
