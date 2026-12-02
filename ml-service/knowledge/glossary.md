SMA (Simple Moving Average) is the average closing price over the last N days. A price above its SMA is often read as an uptrend and a price below it as a downtrend. It lags behind the market because it only uses past prices.

EMA (Exponential Moving Average) is like an SMA but gives more weight to recent days, so it reacts faster to new moves and also gives more false alarms.

RSI (Relative Strength Index) is a number from 0 to 100 that compares recent gains with recent losses. Readings above about 70 are often called overbought and below about 30 oversold. In a strong trend RSI can stay extreme for a long time, so it is not a sell or buy button.

MACD compares a fast EMA with a slow EMA. When the MACD line crosses above its signal line it is read as growing upward momentum, and below it as growing downward momentum.

Bollinger Bands are a moving average with a band above and below it based on recent volatility. Price near the upper band means it is high compared with its recent range, near the lower band means low. It does not predict the next move.

ATR (Average True Range) measures how much a stock typically moves in a day. A higher ATR means a more volatile stock. It is useful for thinking about risk and position size.

Maximum drawdown is the biggest fall from a peak to a later low, shown as a percentage. It answers the question: at the worst point, how much would I have been down from my highest value? It is a measure of pain, not of average risk.

Sharpe ratio is the average return divided by how much the returns bounce around, scaled to a year. Higher is better. Around 0 means the return did not compensate for the volatility.

Walk-forward validation means training a model only on the past and testing it on the next block of unseen days, then moving forward in time and repeating. It avoids cheating by looking at the future.

Buy and hold means buying a stock at the start and keeping it until the end, with no trading in between. It is the simple benchmark that any trading rule should be compared against.

Sentiment analysis here means a language model called FinBERT reads news headlines and labels each as positive, negative or neutral. It measures the mood of the news, not the future price.