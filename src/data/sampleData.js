/**
 * QuantSentinel-AI — Sample Data
 * ⚠️ ALL DATA IS SIMULATED FOR DEMONSTRATION PURPOSES.
 * This is NOT live market data. Do not use for real trading decisions.
 */

// ── Market Overview Metrics ──
export const marketMetrics = [
  {
    id: 'sp500',
    label: 'S&P 500',
    value: '4,892.37',
    change: '+1.24%',
    changeAbs: '+59.82',
    direction: 'up',
    icon: '📈',
    subLabel: 'US Large Cap Index',
  },
  {
    id: 'nasdaq',
    label: 'NASDAQ',
    value: '15,341.09',
    change: '+1.87%',
    changeAbs: '+281.63',
    direction: 'up',
    icon: '💹',
    subLabel: 'Tech Heavy Index',
  },
  {
    id: 'vix',
    label: 'VIX (Fear Index)',
    value: '14.23',
    change: '-0.82%',
    changeAbs: '-0.12',
    direction: 'down',
    icon: '⚡',
    subLabel: 'Volatility Index',
  },
  {
    id: 'dxy',
    label: 'DXY (Dollar)',
    value: '103.47',
    change: '-0.34%',
    changeAbs: '-0.35',
    direction: 'down',
    icon: '💵',
    subLabel: 'US Dollar Index',
  },
  {
    id: 'btc',
    label: 'Bitcoin',
    value: '$67,420',
    change: '+3.12%',
    changeAbs: '+2,043',
    direction: 'up',
    icon: '₿',
    subLabel: 'Crypto Bellwether',
  },
  {
    id: 'gold',
    label: 'Gold',
    value: '$2,341',
    change: '+0.56%',
    changeAbs: '+13.05',
    direction: 'up',
    icon: '🥇',
    subLabel: 'Safe Haven Asset',
  },
];

// ── Ticker Strip ──
export const tickerData = [
  { symbol: 'AAPL', price: '192.53', change: '+0.84%', up: true },
  { symbol: 'MSFT', price: '421.18', change: '+1.12%', up: true },
  { symbol: 'NVDA', price: '875.39', change: '+2.34%', up: true },
  { symbol: 'TSLA', price: '241.07', change: '-1.23%', up: false },
  { symbol: 'AMZN', price: '192.10', change: '+0.67%', up: true },
  { symbol: 'GOOGL', price: '176.85', change: '+0.45%', up: true },
];

// ── Watchlist ──
export const watchlistData = [
  { symbol: 'AAPL', name: 'Apple Inc.', price: '192.53', change: '+0.84%', changeDir: 'up', volume: '52.3M', spark: [70, 72, 68, 75, 74, 78, 80, 76, 82, 85] },
  { symbol: 'MSFT', name: 'Microsoft Corp.', price: '421.18', change: '+1.12%', changeDir: 'up', volume: '21.8M', spark: [60, 63, 62, 66, 65, 68, 70, 69, 72, 75] },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', price: '875.39', change: '+2.34%', changeDir: 'up', volume: '44.1M', spark: [50, 52, 54, 51, 57, 60, 58, 63, 67, 70] },
  { symbol: 'TSLA', name: 'Tesla Inc.', price: '241.07', change: '-1.23%', changeDir: 'down', volume: '88.6M', spark: [80, 78, 82, 79, 76, 74, 77, 73, 70, 68] },
  { symbol: 'META', name: 'Meta Platforms', price: '512.34', change: '+0.92%', changeDir: 'up', volume: '15.2M', spark: [55, 57, 56, 59, 61, 60, 63, 65, 64, 67] },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', price: '192.10', change: '+0.67%', changeDir: 'up', volume: '30.4M', spark: [62, 64, 63, 66, 65, 67, 66, 69, 70, 72] },
  { symbol: 'JPM', name: 'JPMorgan Chase', price: '198.75', change: '-0.41%', changeDir: 'down', volume: '8.9M', spark: [70, 72, 71, 70, 68, 67, 69, 68, 67, 66] },
];

// ── Chart Data ── (Sample OHLCV with date labels)
const generateChartData = (days, basePrice, volatility) => {
  const data = [];
  let price = basePrice;
  const now = new Date('2024-10-28');
  for (let i = days; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const change = (Math.random() - 0.47) * volatility;
    price = Math.max(price + change, basePrice * 0.5);
    data.push({
      date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      price: parseFloat(price.toFixed(2)),
      volume: Math.floor(Math.random() * 80e6 + 20e6),
      sma20: parseFloat((price * (1 + (Math.random() - 0.5) * 0.01)).toFixed(2)),
      sma50: parseFloat((price * (1 + (Math.random() - 0.5) * 0.02)).toFixed(2)),
    });
  }
  return data;
};

export const chartDataSets = {
  AAPL: generateChartData(90, 175, 3.5),
  MSFT: generateChartData(90, 400, 5.2),
  NVDA: generateChartData(90, 800, 18),
  TSLA: generateChartData(90, 230, 12),
  META: generateChartData(90, 490, 9),
};

// ── AI Predictions ── (⚠️ Simulated signals, NOT financial advice)
export const aiPredictions = [
  { symbol: 'AAPL', action: 'buy', confidence: 78, target: '$198.50', timeframe: '5D', reason: 'Bullish momentum + earnings catalyst' },
  { symbol: 'NVDA', action: 'buy', confidence: 85, target: '$920.00', timeframe: '10D', reason: 'Strong AI chip demand signals' },
  { symbol: 'TSLA', action: 'sell', confidence: 71, target: '$225.00', timeframe: '7D', reason: 'Bearish divergence on RSI' },
  { symbol: 'META', action: 'hold', confidence: 64, target: '$515.00', timeframe: '5D', reason: 'Consolidation phase detected' },
  { symbol: 'MSFT', action: 'buy', confidence: 82, target: '$435.00', timeframe: '14D', reason: 'Cloud growth + AI integration' },
  { symbol: 'JPM', action: 'hold', confidence: 59, target: '$200.00', timeframe: '5D', reason: 'Rate sensitivity watch' },
];

// ── News Sentiment ──
export const newsData = [
  {
    id: 1,
    sentiment: 'positive',
    ticker: 'NVDA',
    headline: 'NVIDIA reports record Q3 revenue driven by data center AI demand',
    source: 'Reuters',
    time: '2h ago',
    score: 0.89,
  },
  {
    id: 2,
    sentiment: 'positive',
    ticker: 'AAPL',
    headline: 'Apple Intelligence features drive upgrade cycle optimism among analysts',
    source: 'Bloomberg',
    time: '3h ago',
    score: 0.74,
  },
  {
    id: 3,
    sentiment: 'negative',
    ticker: 'TSLA',
    headline: 'Tesla misses delivery estimates for third consecutive quarter',
    source: 'WSJ',
    time: '4h ago',
    score: -0.68,
  },
  {
    id: 4,
    sentiment: 'neutral',
    ticker: 'JPM',
    headline: 'Fed signals cautious approach to rate cuts amid inflation persistence',
    source: 'CNBC',
    time: '5h ago',
    score: 0.05,
  },
  {
    id: 5,
    sentiment: 'positive',
    ticker: 'MSFT',
    headline: 'Microsoft Azure revenue surges 33% on AI services demand',
    source: 'FT',
    time: '6h ago',
    score: 0.82,
  },
  {
    id: 6,
    sentiment: 'negative',
    ticker: 'AMZN',
    headline: 'Antitrust scrutiny intensifies for Amazon marketplace practices',
    source: 'The Verge',
    time: '8h ago',
    score: -0.52,
  },
];

// ── Risk Indicators ──
export const riskData = [
  { label: 'Portfolio Beta', value: 1.24, max: 2, color: 'medium', display: '1.24' },
  { label: 'Value at Risk (95%)', value: 3.8, max: 10, color: 'low', display: '3.8%' },
  { label: 'Sharpe Ratio', value: 1.87, max: 3, color: 'low', display: '1.87' },
  { label: 'Max Drawdown', value: 12.4, max: 30, color: 'medium', display: '-12.4%' },
  { label: 'Correlation Risk', value: 0.72, max: 1, color: 'high', display: '0.72' },
  { label: 'Liquidity Risk', value: 0.18, max: 1, color: 'low', display: 'Low' },
];

// ── Sector Performance ──
export const sectorData = [
  { sector: 'Technology', change: 2.14, color: '#00e676' },
  { sector: 'Healthcare', change: 0.87, color: '#00d4ff' },
  { sector: 'Financials', change: -0.42, color: '#ff3d5a' },
  { sector: 'Energy', change: 1.23, color: '#ffd700' },
  { sector: 'Consumer Disc.', change: 0.56, color: '#1677ff' },
  { sector: 'Industrials', change: -0.18, color: '#ff9800' },
];

// ── Portfolio Summary ──
export const portfolioStats = {
  totalValue: '$284,731.50',
  dayPnL: '+$3,241.80',
  dayPnLPct: '+1.15%',
  totalReturn: '+$47,831',
  totalReturnPct: '+20.2%',
  positions: 12,
  cashBalance: '$18,450',
};
