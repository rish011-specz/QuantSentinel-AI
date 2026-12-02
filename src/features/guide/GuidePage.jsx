// src/features/guide/GuidePage.jsx
// A plain-English guide for new users. No data is fetched here.

import React from 'react';
import { Alert, Button, Card, Col, Collapse, Row, Tag, Typography } from 'antd';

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
        text: 'Use the round assistant button at the bottom right to ask about your portfolio or about finance terms. It explains numbers. It does not predict prices.',
        page: null,
        button: null,
    },
];

const PAGES = [
    { key: 'dashboard', title: 'Dashboard', text: 'Your portfolio summary, the main Indian indices and an index chart.' },
    { key: 'markets', title: 'Markets', text: 'Index closes, plus a lookup for any NSE stock with its price history.' },
    { key: 'portfolio', title: 'Portfolio', text: 'Holdings, transactions, allocation, performance, risk, goals and alerts.' },
    { key: 'ai-signals', title: 'AI Signals', text: 'Rule-based technical signals (bullish, neutral or bearish bias) with the rules that fired.' },
    { key: 'analytics', title: 'Analytics', text: 'Your portfolio against the NIFTY 50, month by month, with best and worst days.' },
    { key: 'risk', title: 'Risk Manager', text: 'Volatility, drawdown, your own limits, stress tests and a position-size calculator.' },
    { key: 'screener', title: 'Stock Screener', text: 'Filter about 50 large NSE stocks by returns, trend, RSI and volume.' },
    { key: 'alerts', title: 'Alerts', text: 'Warnings checked against your latest prices when you open the page.' },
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
        'No. QuantSentinel-AI does not place orders, and it never asks for bank or broker passwords. Orders are placed in your own broker\'s app or website. Connecting a broker would need the broker\'s official login (OAuth), where you sign in on the broker\'s site and this app never sees your password. That is not set up.',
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
        'No. Quanty explains the numbers in your records and general finance ideas. It can make mistakes, so check anything important yourself.',
    ],
];

export default function GuidePage({ onNavigate }) {
    return (
        <div className="qs-content fade-in">
            <Title level={3} style={{ marginTop: 0 }}>
                Guide: how QuantSentinel-AI works
            </Title>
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
                                <Text strong>{step.title}</Text>
                                <Paragraph type="secondary" style={{ margin: '8px 0' }}>
                                    {step.text}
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
                                <Text strong>{page.title}</Text>
                                <Paragraph type="secondary" style={{ margin: '6px 0 8px' }}>
                                    {page.text}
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
                <Paragraph style={{ marginBottom: 0 }}>
                    <Text strong>Nothing is simulated.</Text> If data is missing, the app says so instead of filling in numbers.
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