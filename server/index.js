import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import Groq from 'groq-sdk';
import path from 'path';
import { fileURLToPath } from 'url';
import portfolioRoutes from './routes/portfolio.js';
import performanceRoutes from './routes/performance.js';
import goalsAlertsRoutes from './routes/goalsAlerts.js';
import db from './db/database.js';
import { buildPortfolioContext, formatPortfolioContext } from './services/portfolioContext.js';
import { createMarketDataRouter } from './features/marketdata/routes.js';
import { createAssistantRouter } from './features/assistant/routes.js';
import { addMessage, getProfile, getRecentMessages, redactSensitive } from './features/assistant/store.js';
import { buildPartnerPrompt } from './features/assistant/prompt.js';
import { createPaperRouter } from './features/paper/routes.js';
import mlServiceConfig from './config/mlService.cjs';
import { createMlServiceRouter } from './features/sentiment/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const { getMlServiceUrl } = mlServiceConfig;

const envPath = path.join(__dirname, '.env');
const envResult = dotenv.config({ path: envPath, override: true });
console.log('.env path:', envPath, '| loaded:', !envResult.error);
console.log('GROQ_API_KEY detected at startup:', Boolean(process.env.GROQ_API_KEY));

const MODEL = 'openai/gpt-oss-20b';
console.log('Using model:', MODEL);

// Questions matching this get a summary of the user's portfolio attached (a simple keyword check).
const PORTFOLIO_QUESTION =
    /portfolio|holding|my stocks?|my shares?|my investments?|invested|invest|p&l|pnl|profit|loss|diversif|allocation|sector|exposure|realized|unrealized|nifty|buy|sell|sip|rebalanc|risk|my money/i;

const QUANTY_RESPONSE_STYLE_RULES = `RESPONSE STYLE RULES
- Keep answers short and focused. For a specific question, answer in 1 to 2 short paragraphs.
- Use bullet points or a small table only when it makes the answer easier to scan.
- When explaining a finance term (for example quantity, average cost, unrealized P&L), give one short worked example with simple numbers, and clearly label it as an example, not the user's data.
- Use only the data provided in the context (portfolio, prices, market data). If data is missing, say "I don't have that information" instead of guessing. Never invent prices, returns, or news.
- Use consistent terms: "current price" (not "latest price"), "average cost", "unrealized P&L".
- End longer answers with one line starting with "Key point:".
- Do not give buy/sell advice. Remind the user that this is not investment advice when discussing decisions.`;

const QUANTY_LANGUAGE_RULE = `LANGUAGE RULE: Detect the language of the user's LATEST message and reply in that same language. Default is English. English message -> reply in English only. Hindi in Devanagari -> reply in simple Hindi. Hinglish in Roman letters -> reply in Hinglish. Ignore the language of earlier messages and of the conversation history; only the latest message decides. Use Hindi only if the latest message is in Hindi or the user clearly asks for Hindi. Keep financial terms (P&L, average cost, Sharpe ratio) in English. Never invent data.`;

function buildSystemPrompt(message) {
    let profile = null;
    try {
        profile = getProfile(db);
    } catch (error) {
        console.error('Quanty: could not read the profile:', error?.message || error);
    }

    let portfolioText = null;
    let usedPortfolioData = false;
    if (PORTFOLIO_QUESTION.test(message)) {
        try {
            portfolioText = formatPortfolioContext(buildPortfolioContext(db));
            usedPortfolioData = true;
        } catch (error) {
            console.error('Quanty: could not load portfolio data:', error?.message || error);
            portfolioText =
                "The user's portfolio data could not be loaded right now. If they ask about their portfolio, say you could not read it and do not guess any numbers.";
        }
    }

    return {
        prompt: `${buildPartnerPrompt({ profile, portfolioText })}\n\n${QUANTY_RESPONSE_STYLE_RULES}\n\n${QUANTY_LANGUAGE_RULE}`,
        usedPortfolioData,
        usedProfile: Boolean(profile)
    };
}

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/data', createMarketDataRouter({ db }));
app.use('/api/ml', createMlServiceRouter());
app.use('/api/portfolio/performance', performanceRoutes);
app.use('/api/portfolio', goalsAlertsRoutes);
app.use('/api/assistant', createAssistantRouter({ db }));
app.use('/api/portfolio', portfolioRoutes);

// REM-04: health route with a real Upstox end-of-day check (cached for 5 minutes)
let upstoxHealthCache = { at: 0, text: 'Not checked yet' };
app.get('/api/health', async (req, res) => {
  const now = Date.now();
  if (now - upstoxHealthCache.at > 5 * 60 * 1000) {
    try {
      const { fetchDailyCandles } = await import('./features/marketdata/upstoxHistory.js');
      const { todayIst, shiftDays } = await import('./features/marketdata/dates.js');
      const to = todayIst();
      const from = shiftDays(to, -10);
      const candles = await fetchDailyCandles('NSE_INDEX|Nifty 50', from, to);
      const list = Array.isArray(candles) ? candles : [];
      const dates = list
        .map((c) => {
          const raw = Array.isArray(c) ? c[0] : (c && (c.date || c.timestamp || c.time || c.ts));
          return raw ? String(raw).slice(0, 10) : null;
        })
        .filter(Boolean)
        .sort();
      if (dates.length > 0) {
        upstoxHealthCache = { at: now, text: 'OK - latest daily candle ' + dates[dates.length - 1] };
      } else {
        upstoxHealthCache = { at: now, text: 'Error - Upstox returned no candles' };
      }
    } catch (err) {
      upstoxHealthCache = { at: now, text: 'Error - ' + String(err && err.message ? err.message : err).slice(0, 120) };
    }
  }
  res.json({
    status: 'online',
    assistant: 'Quanty',
    message: 'Quanty backend is running!',
    upstoxEod: upstoxHealthCache.text
  });
});


// Practice trading (simulated money, real end-of-day prices). Quanty's review uses the same AI service as the chat.
async function askQuanty({ system, user }) {
    if (!process.env.GROQ_API_KEY) throw new Error('AI API key is not configured on the server.');
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const completion = await groq.chat.completions.create({
        messages: [
            { role: 'system', content: system },
            { role: 'user', content: user }
        ],
        model: MODEL,
        temperature: 0.5,
        max_tokens: 1500
    });
    const text = completion.choices[0]?.message?.content;
    if (!text) throw new Error('Quanty could not generate a response.');
    return text;
}
app.use('/api/paper', createPaperRouter({ db, askQuanty }));

// Compliant Execution Gate (practice only): pre-trade controls, human confirmation, tamper-evident audit log.
// Loaded safely so a problem here cannot stop the rest of the backend. Asking for a live broker is refused.
try {
    const { createExecutionRouter } = await import('./features/execution/routes.js');
    app.use('/api/execution', createExecutionRouter({ db }));
    console.log('Execution gate loaded at /api/execution (practice broker only)');
} catch (error) {
    console.error('Execution gate NOT loaded:', error?.message || error);
}

// Read-only broker account data is opt-in and isolated from the practice execution gate.
try {
    const { createRealBrokerRouter } = await import('./features/real-broker/routes.js');
    app.use('/api/real-broker', createRealBrokerRouter());
    console.log('Read-only broker data routes loaded at /api/real-broker');
} catch (error) {
    console.error('Read-only broker data routes NOT loaded:', error?.message || error);
}

// AI Signals: loaded safely so a problem here cannot stop the rest of the backend.
try {
    const { createSignalsRouter } = await import('./features/signals/routes.js');
    app.use('/api/signals', createSignalsRouter({ db }));
    console.log('Signals routes loaded at /api/signals');
} catch (error) {
    console.error('Signals routes NOT loaded:', error?.message || error);
}

// Screener: loaded safely so a problem here cannot stop the rest of the backend.
try {
    const { createScreenerRouter } = await import('./features/screener/routes.js');
    app.use('/api/screener', createScreenerRouter({ db }));
    console.log('Screener routes loaded at /api/screener');
} catch (error) {
    console.error('Screener routes NOT loaded:', error?.message || error);
}

// Backtest results: loaded safely so a problem here cannot stop the rest of the backend.
try {
    const { createBacktestRouter } = await import('./features/backtest/routes.js');
    app.use('/api/backtest', createBacktestRouter());
    console.log('Backtest routes loaded at /api/backtest');
} catch (error) {
    console.error('Backtest routes NOT loaded:', error?.message || error);
}

// Signal review (human in the loop): loaded safely so a problem here cannot stop the rest of the backend.
let feedbackRouter = null;
try {
    const { createFeedbackRouter } = await import('./features/feedback/routes.js');
    feedbackRouter = createFeedbackRouter();
    app.use('/api/feedback', feedbackRouter);
    console.log('Feedback routes loaded at /api/feedback');
} catch (error) {
    console.error('Feedback routes NOT loaded:', error?.message || error);
}

// Consensus (LangGraph in the ML service): loaded safely so a problem here cannot stop the rest of the backend.
try {
    const { createConsensusRouter } = await import('./features/consensus/routes.js');
    app.use('/api/consensus', createConsensusRouter({ getWeights: feedbackRouter?.getActiveWeights ?? null }));
    console.log('Consensus routes loaded at /api/consensus');
} catch (error) {
    console.error('Consensus routes NOT loaded:', error?.message || error);
}

// Backtest V2 results (read only). Loaded safely so a problem here cannot stop the rest of the backend.
try {
    const { createBacktestRouter } = await import('./features/backtest/routes.js');
    app.use('/api/backtest-v2', createBacktestRouter());
    console.log('Backtest V2 routes loaded at /api/backtest-v2');
} catch (error) {
    console.error('Backtest V2 routes NOT loaded:', error?.message || error);
}


// Backtest V2 dashboard data (read only). Serves backtest-v2-dashboard.json from the project root.
try {
    const { createBacktestV2Router } = await import('./features/backtest/v2/dashboardRoutes.js');
    app.use('/api/backtest-v2-results', createBacktestV2Router({ dir: path.join(__dirname, '..') }));
    console.log('Backtest V2 dashboard routes loaded at /api/backtest-v2-results');
} catch (error) {
    console.error('Backtest V2 dashboard routes NOT loaded:', error?.message || error);
}

// Project Progress tracker (read only). Serves PROJECT_PROGRESS.json with live computed rollups.
try {
    const { createProgressRouter } = await import('./features/progress/routes.js');
    app.use('/api/progress', createProgressRouter());
    console.log('Progress routes loaded at /api/progress');
} catch (error) {
    console.error('Progress routes NOT loaded:', error?.message || error);
}
// Legacy /api/market router retired: it imported server/services/marketOverview.js, which never existed in this repo (no git history),
// and it needed UPSTOX_ANALYTICS_TOKEN. Market data is served by /api/data (public Upstox candles, no token).

app.post('/api/chat', async (req, res) => {
    try {
        const { message } = req.body ?? {};

        if (!message || typeof message !== 'string') {
            return res.status(400).json({ error: 'Please provide a message.' });
        }
        if (message.length > 4000) {
            return res.status(400).json({ error: 'Message is too long (maximum 4000 characters).' });
        }
        if (!process.env.GROQ_API_KEY) {
            return res.status(500).json({
                error: 'AI API key is not configured on the server.'
            });
        }

        // Card numbers, PAN, IFSC, OTPs and passwords are masked before anything is saved or sent.
        const cleanMessage = redactSensitive(message).trim();

        const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
        const { prompt, usedPortfolioData, usedProfile } = buildSystemPrompt(cleanMessage);
        let ragText = '';
        let ragSources = [];
        let ragAvailable = false;
        const mlBaseUrl = getMlServiceUrl();
        try {
            const r = await fetch(`${mlBaseUrl}/rag/search?q=${encodeURIComponent(cleanMessage)}&k=3`, { signal: AbortSignal.timeout(3000) });
            if (r.ok) {
                ragAvailable = true;
                const { hits = [] } = await r.json();
                ragSources = [...new Set(hits.map((h) => h.source))];
                if (hits.length) {
                    ragText = '\n\nReference notes from the app knowledge base. Use them only if relevant, and say the source name when you use one:\n' + hits.map((h) => `[${h.source}] ${h.text}`).join('\n');
                }
            }
        } catch { /* ML service not running: Quanty works without it */ }

        let history = [];
        try {
            history = getRecentMessages(db, 12);
        } catch (error) {
            console.error('Quanty: could not read chat memory:', error?.message || error);
        }

        console.log(
            `Quanty: calling Groq AI (portfolio data: ${usedPortfolioData}, profile: ${usedProfile}, memory: ${history.length})...`
        );

        const completion = await groq.chat.completions.create({
            messages: [
                { role: 'system', content: prompt + ragText },
                ...history,
                { role: 'user', content: cleanMessage }
            ],
            model: MODEL,
            temperature: 0.6,
            max_tokens: 1500
        });

        const content = completion.choices[0]?.message?.content;
        const reply = (content || 'I could not generate a response.') + (content && ragSources.length ? `\n\nKnowledge-base notes consulted: ${ragSources.join(', ')}` : '');

        if (content) {
            try {
                addMessage(db, 'user', cleanMessage);
                addMessage(db, 'assistant', content);
            } catch (error) {
                console.error('Quanty: could not save chat memory:', error?.message || error);
            }
        }

        res.json({ reply, usedPortfolioData, usedProfile, ragSources, ragAvailable });
    } catch (error) {
        console.error('Quanty AI error:', error?.stack || error);

        res.status(500).json({
            error: 'Quanty could not get an AI response.',
            detail: error?.message || String(error)
        });
    }
});

app.listen(PORT, (error) => {
    if (error) {
        console.error('Server failed to start:', error.message);
        process.exit(1);
    }
    console.log(`Quanty backend running at http://localhost:${PORT}`);
    console.log(`Running file: ${__filename}`);
});