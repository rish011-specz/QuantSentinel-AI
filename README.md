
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
1. `npm install`
2. Copy `server/.env.example` to `server/.env` and add your own `GROQ_API_KEY`.
3. Run `npm run dev`. It starts or reuses the FastAPI ML service, Node API, and Vite frontend.
4. Open `http://localhost:5173`.

The development launcher uses `C:\venvs\qs-ml\Scripts\python.exe` for the existing `ml-service/main.py` on port 8000. It reuses a healthy service, reports port conflicts without terminating other processes, and starts the backend and frontend on ports 3001 and 5173. If ML is down while the backend/frontend remain up, run `npm run ml:start` to start or reuse only FastAPI. Run `npm run server` separately only when you want the backend without the full stack. `npm run dev:vite` runs Vite alone.

The Node backend reads `ML_SERVICE_URL` from `server/.env` (default `http://127.0.0.1:8000`) for its ML integrations. `VITE_API_URL` and `VITE_ML_URL` can still override frontend service hosts; News Sentiment uses the Node ML proxy.

## Tests
- Run the frontend: `npm run test:ui`
- Run the frontend build: `npm run build`
- Run backend suites directly with `node <test-file>`, for example:
  - `node --test server/features/sentiment/routes.test.js`
  - `node server/features/progress/test.js`
  - `node server/features/marketdata/test.js`
  - `node server/features/paper/test.js`
  - `node server/features/feedback/test.js`
  - `node server/features/feedback/learningTest.js`
- Run ML tests from the ML virtual environment:
  - `python -m pytest -q test_service.py` inside `ml-service/`

## Tech
React 18, Vite, Ant Design, Recharts, Node.js, Express, SQLite (node:sqlite), Groq SDK

# QuantSentinel-AI


<!-- QS-SCOPE -->
## What is built and what is not

**Built**
- React + Vite + Ant Design + Recharts frontend, Express + SQLite backend.
- End-of-day prices from Upstox daily candles. There is no live feed.
- Rule-based signals scored from SMA 50/200, RSI, MACD, Bollinger Bands, ATR and the 52-week range, each with a plain-English reason. Volume and the 20-day SMA are shown for context but do not change the score. This is an educational explainer, not a profitable strategy.
- Portfolio tracking, screener, risk math, goals, alerts, and practice trading (simulated money, 0.1% fee per side).
- Quanty, a Groq-powered assistant, with a small ChromaDB knowledge base (glossary, app limits, real backtest results). Answers list the notes they used.
- Backtester (`node server/features/backtest/run.js`): signal at close, trade at next open, 0.1% fee, long-only, no look-ahead. Results in `backtest-results.json` and on the Backtest page.
- FinBERT news sentiment (`ml-service/`): Google News headlines from roughly the last 7 days, scored by ProsusAI/finbert.
- LSTM next-day direction experiment with walk-forward validation, always shown next to simple baselines (`ml-service/lstm_eval.py`).
- Signal Review (human in the loop): agree/disagree reviews stored in a local SQLite file. Reviews are collected for study and do not change the rules.
- LangGraph consensus page: checks whether rule signal, LSTM and sentiment agree. The agreement itself has not been backtested.

**Not built (future work)**
TimescaleDB, Redis, Dhan API, tick-level real-time data, retraining the models from the review data, backtesting the consensus.

**Limitations**
10 large NSE stocks only, survivorship bias, one market phase, rules not tuned, sentiment covers only the last 7 days, buy-and-hold shown without fees. Not investment advice.

## Run it
1. `npm install`, then `npm run dev` to start or reuse the full local stack.
2. Build the knowledge base once: `Invoke-RestMethod -Method Post http://127.0.0.1:8000/rag/index`
3. Optional data for the LSTM: `node server/features/backtest/exportCandles.js`, then `python lstm_eval.py` inside `ml-service`.
