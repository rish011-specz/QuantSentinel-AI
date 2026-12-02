<<<<<<< HEAD
# QuantSentinel-AI

Educational web app for Indian (NSE) stock analysis: portfolio tracking, risk analysis, screener, rule-based signals, an AI assistant (Quanty) and a simulated practice-trading account.

## Important limits
- Prices are end-of-day closes from the public Upstox candle data. There is no live feed.
- Practice Trading uses simulated money. No real orders are placed and no bank or broker login is requested.
- For learning only. Not investment advice.

## Requirements
- Node.js 24 or newer
- A free Groq API key for the Quanty assistant (the rest of the app works without it)

## Setup
1. npm install
2. Copy server/.env.example to server/.env and put your own GROQ_API_KEY in it
3. Terminal 1: npm run server
4. Terminal 2: npm run dev
5. Open the address printed by npm run dev (usually http://localhost:5173)

## Tests
- node server/services/testCalculator.js
- node server/services/testPerformance.js
- node server/services/testGoalsAlerts.js
- node server/features/marketdata/test.js
- node server/features/screener/test.js
- node server/features/assistant/test.js
- node server/features/paper/test.js
- node src/features/risk-manager/riskMath.test.js
- node src/features/screener/filters.test.js
- node src/features/analytics/analyticsMath.test.js

## Tech
React 18, Vite, Ant Design, Recharts, Node.js, Express, SQLite (node:sqlite), Groq SDK
=======
# QuantSentinel-AI
>>>>>>> e557baea8a8849500292dadabb5ae5bb862a3080
