import React from 'react';
import { Alert, Button, Card, Tag, Typography } from 'antd';
import {
    ArrowRightOutlined,
    BarChartOutlined,
    DollarOutlined,
    GlobalOutlined,
    LineChartOutlined,
} from '@ant-design/icons';
import '../markets/markets.css';

const { Title, Text } = Typography;

const coverage = [
    {
        title: 'Americas',
        subtitle: 'United States market indices',
        icon: <BarChartOutlined />,
        detail: 'US index prices and historical series are not available in the connected integrations.',
    },
    {
        title: 'Europe',
        subtitle: 'Major European indices',
        icon: <LineChartOutlined />,
        detail: 'European index prices and historical series are not available in the connected integrations.',
    },
    {
        title: 'Asia-Pacific',
        subtitle: 'Major Asian indices',
        icon: <GlobalOutlined />,
        detail: 'Non-Indian Asian market data is not available in the connected integrations.',
    },
    {
        title: 'Currency markets',
        subtitle: 'Major currency pairs',
        icon: <DollarOutlined />,
        detail: 'Currency rates and historical series are not available in the connected integrations.',
    },
    {
        title: 'Commodities',
        subtitle: 'Major commodity benchmarks',
        icon: <LineChartOutlined />,
        detail: 'Commodity prices and historical series are not available in the connected integrations.',
    },
];

function CoverageCard({ item }) {
    return (
        <Card className="qs-global-coverage-card">
            <div className="qs-global-coverage-heading">
                <span className="qs-global-coverage-icon" aria-hidden="true">{item.icon}</span>
                <Tag>Not connected</Tag>
            </div>
            <Title level={4}>{item.title}</Title>
            <Text className="qs-global-coverage-subtitle" type="secondary">{item.subtitle}</Text>
            <div className="qs-global-unavailable">
                <span className="qs-global-status-dot" />
                <Text type="secondary">No verified data feed</Text>
            </div>
            <Text className="qs-global-coverage-detail" type="secondary">{item.detail}</Text>
        </Card>
    );
}

export default function GlobalMarketsPage({ onNavigate }) {
    return (
        <div className="qs-content qs-global-markets-page fade-in">
            <header className="qs-market-page-header">
                <div>
                    <Title level={2}>Global Markets</Title>
                    <Text type="secondary">Market coverage by region and asset class</Text>
                </div>
                <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => onNavigate?.('markets')}>
                    View Indian Markets
                </Button>
            </header>

            <Card className="qs-global-status-card">
                <div className="qs-global-status-icon" aria-hidden="true"><GlobalOutlined /></div>
                <div className="qs-global-status-copy">
                    <Tag color="gold">Data coverage limited</Tag>
                    <Title level={4}>No global market feed is connected</Title>
                    <Text type="secondary">
                        The current integration provides Indian end-of-day index and NSE stock data only. No global
                        prices or charts are shown until a verified source is configured.
                    </Text>
                </div>
            </Card>

            <Alert
                className="qs-market-disclosure"
                type="info"
                showIcon
                message="No market values are being estimated or simulated"
                description="US, European and non-Indian Asian indices, currency pairs and commodity benchmarks require separate data integrations. This page will show real values only after a supported feed is connected."
            />

            <section className="qs-market-section">
                <div className="qs-market-section-heading">
                    <Title level={4}>Coverage status</Title>
                    <Text type="secondary">Transparent availability for supported asset groups</Text>
                </div>
                <div className="qs-global-coverage-grid">
                    {coverage.map((item) => <CoverageCard key={item.title} item={item} />)}
                </div>
            </section>
        </div>
    );
}
