// src/features/global-markets/GlobalMarketsPage.jsx
// Honest placeholder: global market data is not connected, so nothing is shown instead of invented numbers.

import React from 'react';
import { Alert, Card, Typography } from 'antd';

const { Title, Paragraph, Text } = Typography;

export default function GlobalMarketsPage() {
    return (
        <div className="qs-content fade-in">
            <Title level={3} style={{ marginTop: 0 }}>
                Global Markets
            </Title>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Global market data is not connected yet."
                description="No global figures are shown here, because showing numbers without a real data source would mean inventing them."
            />
            <Card>
                <Paragraph>
                    QuantSentinel currently reads <Text strong>Indian (NSE) end-of-day prices</Text> from Upstox's public data. That
                    covers the Markets, Dashboard, Portfolio, Risk, Analytics and Screener pages, but it does not include US,
                    European or Asian indices, currencies, commodities or crypto.
                </Paragraph>
                <Paragraph>
                    To add this page later, a separate global data source is needed, and its terms and limits should be checked
                    first. When one is connected, this page can show real closes and charts in the same way as the Markets page.
                </Paragraph>
                <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                    For Indian indices (NIFTY 50, SENSEX, BANK NIFTY and others), open the Markets page.
                </Paragraph>
            </Card>
        </div>
    );
}