// src/features/guide/GuidePage.jsx
// A plain-English guide for new users. No data is fetched here.

import React from 'react';
import { Alert, Button, Card, Col, Collapse, Row, Segmented, Tag, Typography } from 'antd';
import { useSettings } from '../../context/SettingsContext';

const { Title, Paragraph, Text } = Typography;

const QUICK_START = [
    {
        title: 'Record an investment',
        text: 'Open Portfolio and press Add Investment. Enter the stock symbol (for example TCS), the exchange, quantity, price, date and any charges.',
        page: 'portfolio',
        button: 'Open Portfolio',
    },
    {
        title: 'Get prices',
        text: 'On the Portfolio page press "Refresh prices (last close)". The first time can take a minute while the NSE stock list downloads.',
        page: 'portfolio',
        button: 'Open Portfolio',
    },
    {
        title: 'Read your numbers',
        text: 'Overview shows profit and loss. Allocation shows how your money is split. Performance, Risk and Analytics show how your portfolio moved.',
        page: 'analytics',
        button: 'Open Analytics',
    },
    {
        title: 'Set limits and goals',
        text: 'Risk Manager lets you set your own limits. The Goals and Alerts tabs on the Portfolio page track targets and warnings.',
        page: 'risk',
        button: 'Open Risk Manager',
    },
    {
        title: 'Ask Quanty',
        text: 'Open Quanty from the sidebar for general market education and help navigating the app. It does not give personalised investment advice.',
        page: 'assistant',
        button: 'Open Quanty',
    },
    {
        title: 'Learn the basics',
        text: 'Use the Trading Academy for beginner modules on markets, charts, indicators, order concepts, risk and simulated practice.',
        page: 'trading-academy',
        button: 'Open Trading Academy',
    },
];

const PAGES = [
    { key: 'dashboard', title: 'Dashboard', text: 'Your portfolio summary, the main Indian indices and an index chart.' },
    { key: 'stock-terminal', title: 'Professional Trading Terminal', text: 'Symbol lookup, actual EOD OHLCV history, chart ranges, technical indicators, stock comparison and news links.' },
    { key: 'markets', title: 'Markets', text: 'Index closes, plus a lookup for any NSE stock with its price history.' },
    { key: 'global', title: 'Global Markets', text: 'Honest global-market availability and unsupported-data disclosures. It does not fabricate global prices.' },
    { key: 'screener', title: 'Stock Screener', text: 'Screen supported NSE stocks, filter results, sort columns and open a professional stock-terminal context.' },
    { key: 'watchlist', title: 'Watchlist', text: 'Create browser-local named watchlists, add or remove symbols and use existing EOD lookup data.' },
    { key: 'news-sentiment', title: 'News & Sentiment', text: 'Read company-specific Google News headlines and existing FinBERT labels, counts and returned probabilities.' },
    { key: 'portfolio', title: 'Portfolio', text: 'Holdings, transactions, allocation, performance, risk, goals and alerts.' },
    { key: 'ai-signals', title: 'AI Signals', text: 'Rule-based technical signals (bullish, neutral or bearish bias) with the rules that fired.' },
    { key: 'consensus', title: 'Consensus', text: '5-node LangGraph consensus combining Rules, walk-forward-gated LSTM, FinBERT news sentiment, ChromaDB RAG, and an independent Risk Guardrail veto (R in {0, 1}).' },
    { key: 'review', title: 'Signal Review', text: 'Human-in-the-loop review queue to validate or reject signals, sync notes to ChromaDB, and run bounded consensus-weight adaptation.' },
    { key: 'prediction', title: 'AI Prediction', text: 'PyTorch next-day LSTM direction forecast shown alongside honest 10-stock 11-fold walk-forward baseline comparisons (50.64% vs 50.88% majority).' },
    { key: 'backtest-v2', title: 'Backtest V2', text: 'Zero-lookahead 30-stock historical backtest (2018-2026) comparing 5 rule strategies against equal-weight Buy & Hold with Train/Validation/Test splits.' },
    { key: 'execution', title: 'Compliant Execution', text: 'Practice-broker pre-trade gate running 13 controls, named human confirmation, a kill switch, and a hash-chained audit log (educational only; no live broker).' },
    { key: 'analytics', title: 'Analytics', text: 'Your portfolio against the NIFTY 50, month by month, with best and worst days.' },
    { key: 'risk', title: 'Risk Manager', text: 'Volatility, drawdown, your own limits, stress tests and a position-size calculator.' },
    { key: 'alerts', title: 'Alerts', text: 'Warnings checked against your latest prices when you open the page.' },
    { key: 'progress', title: 'Project Progress', text: 'Audit control centre showing verified module gates, test suite results, synopsis objectives, and remaining deliverables.' },
    { key: 'assistant', title: 'Quanty', text: 'Dedicated education and app-help chat with optional voice input. Not personalised financial advice.' },
    { key: 'trading-academy', title: 'Trading Academy', text: 'Twelve beginner/intermediate chapters covering market basics, companies, charts, patterns, indicators, valuation, risk, the Indian market and paper trading.' },
];

const GLOSSARY = [
    ['Realized P&L', 'Profit or loss you have locked in by selling. Example: you bought 10 shares at ₹100 and sold 5 at ₹130, so 5 × (130 − 100) = ₹150, before charges.'],
    ['Unrealized P&L', 'Paper profit or loss on shares you still hold: (current price − your average price) × shares. It changes with the price and is not real until you sell.'],
    ['Weighted-average cost', 'Your average buying price across all purchases, weighted by quantity. Buying 10 at ₹100 and 10 at ₹120 gives an average of ₹110.'],
    ['Return %', 'Profit or loss divided by the money you put in.'],
    ['Volatility', 'How much a value swings from day to day, shown as a yearly figure. Higher means a bumpier ride. It is not the same as "bad".'],
    ['Maximum drawdown', 'The biggest fall from a peak to a later low point. It shows how painful the worst stretch was.'],
    ['Sharpe ratio', 'Return per unit of risk, after subtracting a risk-free rate. Higher is generally better, but it depends on the rate you assume and the period measured.'],
    ['Beta', 'How strongly your portfolio moves with the NIFTY 50. About 1 moves with the index, above 1 moves more, below 1 moves less.'],
    ['Moving average (50-day, 200-day)', 'The average closing price over the last 50 or 200 trading days. A price above it is often read as an uptrend, but that is a convention, not a forecast.'],
    ['RSI (14)', 'A momentum gauge from 0 to 100. Above 70 is often called overbought and below 30 oversold. These are conventions, not predictions.'],
    ['Stop-loss', 'A price at which you plan to exit to limit a loss. A price can gap past it, so the real loss can be larger.'],
    ['Position size', 'How many shares to buy so that hitting your stop-loss costs only the percentage of capital you chose.'],
];

const FAQ = [
    [
        'Can I invest or trade from this app?',
        'No real-money orders are available. Paper Trading is a simulation using virtual funds; its trades do not reach an exchange. QuantSentinel-AI does not connect to a real-money broker.',
    ],
    [
        'Why are prices not live?',
        'The app uses end-of-day closing prices from Upstox\'s public data, which need no account or token. Live prices need a broker data account. Every page says which date its prices are from.',
    ],
    [
        'Why does something say "Unavailable"?',
        'The app shows "Unavailable" and the reason instead of guessing. Common reasons: fewer than 30 trading days of history, a stock with no price, or the backend not running.',
    ],
    [
        'Where is my data stored?',
        'In a database file on this computer (server/data). Your portfolio is not uploaded anywhere. The one exception: when you ask Quanty a portfolio question, a text summary of your holdings is sent to the AI service (Groq) so it can answer.',
    ],
    [
        'Is Quanty giving me financial advice?',
        'No. Quanty is for general education and app help. It does not provide personalised investment instructions and can make mistakes, so verify important information independently.',
    ],
];

const QUICK_COPY_HI = {
    'Record an investment': ['निवेश दर्ज करें', 'पोर्टफोलियो खोलें और Add Investment दबाएँ। सिंबल, एक्सचेंज, मात्रा, कीमत, तारीख और चार्ज दर्ज करें।'],
    'Get prices': ['कीमतें प्राप्त करें', 'पोर्टफोलियो में “Refresh prices (last close)” दबाएँ। पहली बार NSE सूची डाउनलोड होने में समय लग सकता है।'],
    'Read your numbers': ['अपने आँकड़े पढ़ें', 'Overview लाभ-हानि दिखाता है। Allocation वितरण दिखाता है। Performance, Risk और Analytics मूवमेंट बताते हैं।'],
    'Set limits and goals': ['सीमा और लक्ष्य सेट करें', 'Risk Manager में अपनी सीमा चुनें। Portfolio के Goals और Alerts टैब लक्ष्य और चेतावनी ट्रैक करते हैं।'],
    'Ask Quanty': ['Quanty से पूछें', 'सामान्य बाजार शिक्षा और ऐप नेविगेशन के लिए Quanty खोलें। यह व्यक्तिगत सलाह नहीं देता।'],
    'Learn the basics': ['मूल बातें सीखें', 'ट्रेडिंग अकादमी में बाजार, चार्ट, इंडिकेटर, ऑर्डर, जोखिम और सिमुलेटेड अभ्यास सीखें।'],
};

const PAGE_COPY_HI = {
    dashboard: ['डैशबोर्ड', 'आपका पोर्टफोलियो सारांश, प्रमुख भारतीय सूचकांक और इंडेक्स चार्ट।'],
    'stock-terminal': ['प्रोफेशनल ट्रेडिंग टर्मिनल', 'सिंबल खोज, वास्तविक EOD OHLCV इतिहास, रेंज, तकनीकी संकेतक, तुलना और समाचार लिंक।'],
    markets: ['मार्केट ओवरव्यू', 'सूचकांक के अंतिम क्लोज़ और उपलब्ध NSE स्टॉक का मूल्य इतिहास।'],
    global: ['ग्लोबल मार्केट्स', 'उपलब्ध वैश्विक डेटा की स्पष्ट स्थिति; बिना डेटा की असली कीमतें नहीं बनाई जातीं।'],
    screener: ['स्टॉक स्क्रीनर', 'समर्थित NSE स्टॉक स्क्रीन करें, फिल्टर करें, क्रमबद्ध करें और टर्मिनल खोलें।'],
    watchlist: ['वॉचलिस्ट', 'ब्राउज़र में नामित वॉचलिस्ट बनाएँ, शेयर जोड़ें या हटाएँ और EOD डेटा देखें।'],
    'news-sentiment': ['समाचार और सेंटीमेंट', 'कंपनी-विशिष्ट समाचार शीर्षक और मौजूदा FinBERT लेबल, गणना व संभावना देखें।'],
    portfolio: ['पोर्टफोलियो', 'होल्डिंग, लेनदेन, आवंटन, प्रदर्शन, जोखिम, लक्ष्य और अलर्ट।'],
    'ai-signals': ['AI सिग्नल्स', 'गणना किए गए तकनीकी नियम, लागू शर्तें और उपलब्ध EOD संदर्भ।'],
    consensus: ['AI कंसेंसस', 'LSTM, सेंटीमेंट, जोखिम, RAG और निर्णय नोड का संयुक्त परिणाम।'],
    review: ['सिग्नल समीक्षा', 'मानव समीक्षा, वेलिडेशन और निरंतर सीखने की मौजूदा स्थिति।'],
    prediction: ['AI प्रेडिक्शन', 'NSE LSTM दिशा अनुमान और पैदल चलकर सटीकता की सीमाएँ।'],
    'backtest-v2': ['बैकटेस्ट V2', 'ऐतिहासिक रणनीति रिपोर्ट, ट्रेन/वैलिडेशन/टेस्ट विभाजन और स्पष्ट सीमाएँ।'],
    execution: ['कंप्लायंट एग्ज़ीक्यूशन', 'सिमुलेटेड प्री-ट्रेड नियंत्रण, पुष्टि, किल स्विच और ऑडिट लॉग।'],
    analytics: ['एनालिटिक्स', 'पोर्टफोलियो बनाम NIFTY और दैनिक/मासिक परिणाम।'],
    risk: ['रिस्क मैनेजर', 'एक्सपोज़र, ड्रॉडाउन, सीमा और पोज़िशन साइज कैल्कुलेटर।'],
    alerts: ['अलर्ट', 'मौजूदा कीमतों पर कार्यशील अलर्ट और चेतावनी स्थिति।'],
    progress: ['प्रोजेक्ट प्रोग्रेस', 'मोबाइल, परीक्षण, API और मॉड्यूल गेट की प्रमाण-आधारित स्थिति।'],
    assistant: ['Quanty', 'शिक्षा, एप नेविगेशन और सामान्य बाजार प्रश्नों के लिए चैट।'],
    'trading-academy': ['ट्रेडिंग अकादमी', 'बाजार मूल बातें, चार्ट, पैटर्न, इंडिकेटर, जोखिम और पेपर ट्रेडिंग।'],
};

export default function GuidePage({ onNavigate }) {
    const { settings, updateSetting } = useSettings();
    const isHindi = settings.language === 'hi';
    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
                <Title level={3} style={{ margin: 0 }}>
                    {isHindi ? 'गाइड: QuantSentinel-AI कैसे काम करता है' : 'Guide: how QuantSentinel-AI works'}
                </Title>
                <Segmented
                    value={settings.language === 'hi' ? 'hi' : 'en'}
                    onChange={(value) => updateSetting('language', value)}
                    options={[
                        { label: 'English', value: 'en' },
                        { label: 'हिंदी', value: 'hi' },
                    ]}
                />
            </div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="New here? Start with the five steps below."
                description={
                    <span>
                        This is an educational app. It shows end-of-day data, explains your portfolio, and never places trades.{' '}
                        <Button type="link" size="small" style={{ padding: 0 }} onClick={() => onNavigate?.('caution')}>
                            Read the caution page
                        </Button>
                    </span>
                }
            />

            <Card title="Quick start" style={{ marginBottom: 16 }}>
                <Row gutter={[12, 12]}>
                    {QUICK_START.map((step, index) => (
                        <Col xs={24} md={12} xl={8} key={step.title}>
                            <Card size="small" style={{ height: '100%' }}>
                                <Tag color="blue">Step {index + 1}</Tag>
                                <Text strong>{isHindi && QUICK_COPY_HI[step.title] ? QUICK_COPY_HI[step.title][0] : step.title}</Text>
                                <Paragraph type="secondary" style={{ margin: '8px 0' }}>
                                    {isHindi && QUICK_COPY_HI[step.title] ? QUICK_COPY_HI[step.title][1] : step.text}
                                </Paragraph>
                                {step.page ? (
                                    <Button size="small" onClick={() => onNavigate?.(step.page)}>
                                        {step.button}
                                    </Button>
                                ) : null}
                            </Card>
                        </Col>
                    ))}
                </Row>
            </Card>

            <Card title="What each page does" style={{ marginBottom: 16 }}>
                <Row gutter={[12, 12]}>
                    {PAGES.map((page) => (
                        <Col xs={24} md={12} xl={6} key={page.key}>
                            <Card size="small" style={{ height: '100%' }}>
                                <Text strong>{isHindi && PAGE_COPY_HI[page.key] ? PAGE_COPY_HI[page.key][0] : page.title}</Text>
                                <Paragraph type="secondary" style={{ margin: '6px 0 8px' }}>
                                    {isHindi && PAGE_COPY_HI[page.key] ? PAGE_COPY_HI[page.key][1] : page.text}
                                </Paragraph>
                                <Button size="small" onClick={() => onNavigate?.(page.key)}>
                                    Open
                                </Button>
                            </Card>
                        </Col>
                    ))}
                </Row>
            </Card>

            <Card title="Where the numbers come from" style={{ marginBottom: 16 }}>
                <Paragraph>
                    <Text strong>Your records:</Text> holdings, profit and loss and allocation come from the transactions you enter.
                </Paragraph>
                <Paragraph>
                    <Text strong>Market prices:</Text> daily closing prices from Upstox's public data, end of day, not live. You can
                    also type a price by hand, and it is labelled "manual".
                </Paragraph>
                <Paragraph>
                    <Text strong>Backtest V2 Hybrid exit caveat:</Text> Standalone Mean Reversion enforces a 15-day maximum hold (<Text code>maxHold: 15</Text>) and fixed ATR stop, whereas the Regime-aware hybrid strategy inherits the trend leg's ATR trailing stop settings and sets <Text code>maxHold: null</Text> on <Text code>hybrid.build()</Text>, so sideways mean-reversion entries under Hybrid exit on RSI recovery, bear-regime flip, or ATR trail rather than a 15-day time cutoff.
                </Paragraph>
                <Paragraph style={{ marginBottom: 0 }}>
                    <Text strong>Nothing is invented.</Text> If data is missing, the app says so instead of filling in numbers.
                </Paragraph>
            </Card>

            <Card title="Glossary" style={{ marginBottom: 16 }}>
                <Collapse
                    items={GLOSSARY.map(([label, text]) => ({
                        key: label,
                        label,
                        children: <Paragraph style={{ margin: 0 }}>{text}</Paragraph>,
                    }))}
                />
            </Card>

            <Card title="Common questions">
                <Collapse
                    items={FAQ.map(([label, text]) => ({
                        key: label,
                        label,
                        children: <Paragraph style={{ margin: 0 }}>{text}</Paragraph>,
                    }))}
                />
            </Card>
        </div>
    );
}