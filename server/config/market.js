// What the Markets page tracks. Edit this file to change it.

// Index keys come from Upstox. They are case-sensitive and contain spaces.
export const INDICES = [
    { id: 'nifty50', label: 'NIFTY 50', instrumentKey: 'NSE_INDEX|Nifty 50' },
    { id: 'sensex', label: 'SENSEX', instrumentKey: 'BSE_INDEX|SENSEX' },
    { id: 'banknifty', label: 'BANK NIFTY', instrumentKey: 'NSE_INDEX|Nifty Bank' },
    { id: 'niftyit', label: 'NIFTY IT', instrumentKey: 'NSE_INDEX|Nifty IT' },
    { id: 'midcap', label: 'NIFTY MIDCAP 150', instrumentKey: 'NSE_INDEX|NIFTY MIDCAP 150' },
];

// NSE trading symbols of the large caps used for market breadth and movers.
// This is NOT an official index list. Symbols that Upstox cannot find are
// reported by /api/market/universe so you can fix or remove them.
export const UNIVERSE_SYMBOLS = [
    'RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY',
    'BHARTIARTL', 'ITC', 'SBIN', 'LT', 'HINDUNILVR',
    'KOTAKBANK', 'AXISBANK', 'BAJFINANCE', 'MARUTI', 'SUNPHARMA',
    'M&M', 'HCLTECH', 'NTPC', 'TITAN', 'ULTRACEMCO',
    'ASIANPAINT', 'ADANIPORTS', 'POWERGRID', 'TATASTEEL', 'WIPRO',
    'ONGC', 'COALINDIA', 'JSWSTEEL', 'NESTLEIND', 'BAJAJFINSV',
    'TECHM', 'HINDALCO', 'GRASIM', 'CIPLA', 'DRREDDY',
    'EICHERMOT', 'APOLLOHOSP', 'HEROMOTOCO', 'SHRIRAMFIN', 'ADANIENT',
    'BEL', 'INDUSINDBK', 'SBILIFE', 'HDFCLIFE', 'BPCL',
    'TATACONSUM', 'BRITANNIA', 'DIVISLAB', 'TRENT', 'JIOFIN',
];