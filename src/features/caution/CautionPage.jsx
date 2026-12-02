// src/features/caution/CautionPage.jsx
// Risk and data disclosures. Static text, no data is fetched.

import React from 'react';
import { Alert, Card, Typography } from 'antd';

const { Title, Paragraph } = Typography;

const SECTIONS = [
    {
        title: '1. Educational project, not advice',
        body: [
            'QuantSentinel-AI is a student project made for learning. It is not a broker, a bank or a licensed investment adviser.',
            'Nothing in this app, including signals, screens, risk numbers and Quanty\'s answers, is a recommendation to buy, sell or hold anything.',
        ],
    },
    {
        title: '2. Investing can lose money',
        body: [
            'Prices can fall and you can lose some or all of the money you invest. Past behaviour does not predict future results.',
            'Never invest money you cannot afford to lose. Consider speaking to a licensed financial adviser before making real decisions.',
        ],
    },
    {
        title: '3. The data has limits',
        body: [
            'Prices are end-of-day closes, not live. A price shown may be hours or days old, and every page shows its date.',
            'A price you typed by hand is labelled manual and may be out of date.',
            'Your records do not adjust for stock splits, bonus issues or dividends. After one of these, check your quantities and prices yourself.',
        ],
    },
    {
        title: '4. The calculations are simplified',
        body: [
            'Cost basis uses weighted-average cost. Taxes are not included, and brokerage counts only if you enter it.',
            'Risk numbers (volatility, drawdown, Sharpe ratio, beta) use limited history. They can change a lot with a few more days of data. The Sharpe ratio assumes a 6.5% yearly risk-free rate.',
            'Beta is measured against the NIFTY 50 index price, not a total-return index.',
        ],
    },
    {
        title: '5. Signals and screens are rules, not predictions',
        body: [
            'AI Signals and the Screener apply fixed technical rules (moving averages, RSI and similar) to past prices. They can be wrong, and the same signal has failed many times in the past.',
            'A stock appearing in a screen only means it matches the rules you chose.',
        ],
    },
    {
        title: '6. Quanty can make mistakes',
        body: [
            'Quanty is an AI assistant. It can misread a question or get a fact wrong. Check anything important against the pages and your own records.',
            'When you ask a question about your portfolio, a text summary of your holdings and amounts is sent to the AI service (Groq) so it can answer. Do not type passwords, bank details, OTPs or ID numbers into the chat.',
        ],
    },
    {
        title: '7. Your security and privacy',
        body: [
            'This app never asks for bank or broker logins, and you should never share them with any tool like it.',
            'Your portfolio is stored in a file on this computer. Do not share your database file, your .env file or any API token with anyone.',
        ],
    },
];

export default function CautionPage() {
    return (
        <div className="qs-content fade-in">
            <Title level={3} style={{ marginTop: 0 }}>
                Caution: please read before you use this app
            </Title>
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Educational information only. Not investment advice. Investing involves risk of loss."
                description="The app shows end-of-day data, simplified calculations and rule-based signals. Use it to learn and to understand your own records, not as the basis for a trade."
            />
            {SECTIONS.map((section) => (
                <Card key={section.title} title={section.title} size="small" style={{ marginBottom: 12 }}>
                    {section.body.map((text) => (
                        <Paragraph key={text} style={{ marginBottom: 8 }}>
                            {text}
                        </Paragraph>
                    ))}
                </Card>
            ))}
        </div>
    );
}