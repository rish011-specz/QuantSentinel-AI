// src/components/portfolio/RiskPanel.jsx
// Risk metrics from real daily closes (volatility, drawdown, Sharpe, beta, risk contribution),
// plus concentration from your holdings. A metric that cannot be calculated shows why. Nothing is invented.

import React, { useMemo } from 'react';
import { Alert, Button, Card, Col, Empty, Progress, Row, Skeleton, Table, Tag, Typography } from 'antd';
import dayjs from 'dayjs';

const { Text } = Typography;

function formatInr(value) {
    return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function concentrationLevel(hhi) {
    if (hhi < 0.15) return { label: 'Well spread', color: 'green' };
    if (hhi <= 0.25) return { label: 'Moderately concentrated', color: 'orange' };
    return { label: 'Highly concentrated', color: 'red' };
}

function StatCard({ title, value, caption, tag }) {
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{value}</div>
            {tag ? <Tag color={tag.color}>{tag.label}</Tag> : null}
            {caption ? (
                <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {caption}
                    </Text>
                </div>
            ) : null}
        </Card>
    );
}

function MetricCard({ name, meaning, metric, show }) {
    const available = Boolean(metric?.available);
    const shown = available ? show(metric) : null;
    return (
        <Card size="small" style={{ height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <Text strong>{name}</Text>
                {available ? null : <Tag>Unavailable</Tag>}
            </div>
            {available ? <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{shown.value}</div> : null}
            <div style={{ marginTop: 4 }}>
                <Text>{meaning}</Text>
            </div>
            <div style={{ marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                    {available ? shown.caption : metric?.reason ?? 'Not available.'}
                </Text>
            </div>
        </Card>
    );
}

function RealMetrics({ analytics }) {
    if (analytics.loading && !analytics.data) {
        return (
            <Card size="small" style={{ marginBottom: 16 }}>
                <Skeleton active paragraph={{ rows: 4 }} />
            </Card>
        );
    }
    if (analytics.error) {
        return (
            <Alert
                type="error"
                showIcon
                style={{ marginBottom: 16 }}
                message="Could not load risk metrics"
                description={analytics.error}
                action={
                    <Button size="small" onClick={analytics.reload}>
                        Retry
                    </Button>
                }
            />
        );
    }

    const data = analytics.data;
    if (!data?.hasData) {
        return (
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Risk metrics need transactions and price history"
                description={data?.reason ?? 'Record an investment first.'}
            />
        );
    }

    const risk = data.risk;
    if (!risk.available) {
        return (
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Risk metrics cannot be calculated yet"
                description={risk.reason}
            />
        );
    }

    const columns = [
        {
            title: 'Stock',
            key: 'stock',
            render: (_, row) => (
                <Text strong>
                    {row.symbol} · {row.exchange}
                </Text>
            ),
        },
        {
            title: 'Share of portfolio risk',
            dataIndex: 'percent',
            width: 280,
            render: (value) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Progress percent={Math.max(0, Math.min(100, value))} showInfo={false} style={{ flex: 1, margin: 0 }} />
                    <Text strong style={{ minWidth: 56, textAlign: 'right' }}>
                        {value.toFixed(1)}%
                    </Text>
                </div>
            ),
        },
    ];
    const contributions = risk.contributions;

    return (
        <Card
            size="small"
            title={`Risk metrics from real daily closes (${risk.observations} trading days)`}
            style={{ marginBottom: 16 }}
        >
            <Row gutter={[16, 16]}>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Portfolio volatility"
                        meaning="How much your portfolio's value tends to swing from day to day, shown as a yearly figure. Higher means bumpier."
                        metric={risk.volatility}
                        show={(m) => ({ value: `${m.annualPercent}%`, caption: `Annualised from ${risk.observations} daily returns.` })}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Maximum drawdown"
                        meaning="The biggest fall from a peak to a later low point in this period."
                        metric={risk.maxDrawdown}
                        show={(m) => ({
                            value: `${m.percent}%`,
                            caption: `From ${dayjs(m.peakDate).format('DD MMM YYYY')} to ${dayjs(m.troughDate).format('DD MMM YYYY')}.`,
                        })}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Sharpe ratio"
                        meaning="Return earned per unit of risk taken. It depends on the risk-free rate you assume."
                        metric={risk.sharpe}
                        show={(m) => ({ value: String(m.value), caption: `Assumes a ${m.assumedRiskFreePercent}% yearly risk-free rate.` })}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Beta vs NIFTY 50"
                        meaning="How strongly your portfolio tends to move with the NIFTY 50. Around 1 moves with the index, above 1 moves more, below 1 moves less."
                        metric={risk.beta}
                        show={(m) => ({ value: String(m.value), caption: `Based on ${m.observations} days that overlap with NIFTY 50.` })}
                    />
                </Col>
            </Row>

            <Card size="small" title="Risk contribution by stock" style={{ marginTop: 16 }}>
                {contributions.available ? (
                    <>
                        <Table
                            rowKey="id"
                            size="small"
                            columns={columns}
                            dataSource={[...contributions.items].sort((a, b) => b.percent - a.percent)}
                            pagination={false}
                            scroll={{ x: 500 }}
                        />
                        <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                            Share of your portfolio's day-to-day swings that comes from each stock, using today's holdings over the last
                            {' '}
                            {contributions.observations} trading days. It can differ a lot from the share of money invested.
                        </Text>
                    </>
                ) : (
                    <Alert type="info" showIcon message="Unavailable" description={contributions.reason} />
                )}
            </Card>

            <Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
                {risk.assumptions.note} Past behaviour is not a forecast. Educational information only, not investment advice.
            </Text>
        </Card>
    );
}

export default function RiskPanel({ holdings, analytics }) {
    const analysis = useMemo(() => {
        if (holdings.length === 0) return null;

        const allPriced = holdings.every((holding) => holding.currentValue !== null);
        const valueOf = (holding) => (allPriced ? holding.currentValue : holding.investedValue);
        const total = holdings.reduce((sum, holding) => sum + valueOf(holding), 0);
        if (total <= 0) return null;

        const rows = holdings
            .map((holding) => ({
                key: holding.stockId,
                symbol: holding.symbol,
                exchange: holding.exchange,
                companyName: holding.companyName,
                value: valueOf(holding),
                weight: (valueOf(holding) / total) * 100,
            }))
            .sort((a, b) => b.value - a.value);

        const hhi = rows.reduce((sum, row) => sum + (row.weight / 100) ** 2, 0);
        const top3 = rows.slice(0, 3).reduce((sum, row) => sum + row.weight, 0);

        const sectorWeights = new Map();
        for (const holding of holdings) {
            const sector = holding.sector || 'Unclassified';
            sectorWeights.set(sector, (sectorWeights.get(sector) ?? 0) + (valueOf(holding) / total) * 100);
        }
        let largestSector = null;
        for (const [name, weight] of sectorWeights.entries()) {
            if (name === 'Unclassified') continue;
            if (!largestSector || weight > largestSector.weight) largestSector = { name, weight };
        }

        return {
            allPriced,
            rows,
            hhi,
            effectiveStocks: 1 / hhi,
            top3,
            largest: rows[0],
            largestSector,
            unclassified: sectorWeights.get('Unclassified') ?? 0,
            level: concentrationLevel(hhi),
        };
    }, [holdings]);

    const columns = [
        {
            title: 'Stock',
            key: 'stock',
            render: (_, row) => (
                <div>
                    <div style={{ fontWeight: 600 }}>{row.companyName}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {row.symbol} · {row.exchange}
                    </Text>
                </div>
            ),
        },
        { title: 'Value used', dataIndex: 'value', align: 'right', render: (value) => formatInr(value) },
        {
            title: 'Weight in portfolio',
            dataIndex: 'weight',
            width: 260,
            render: (value) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Progress percent={Number(value.toFixed(1))} showInfo={false} style={{ flex: 1, margin: 0 }} />
                    <Text strong style={{ minWidth: 52, textAlign: 'right' }}>
                        {value.toFixed(1)}%
                    </Text>
                </div>
            ),
        },
    ];

    return (
        <div>
            <RealMetrics analytics={analytics} />

            {analysis ? (
                <>
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message={
                            analysis.allPriced
                                ? 'Weights are based on the current value of your holdings.'
                                : 'Weights are based on the amount you invested (cost).'
                        }
                        description={
                            analysis.allPriced
                                ? 'Current values use your latest prices (last close or manual).'
                                : 'Some holdings have no current price yet. Use Refresh prices or Update price to see weights by current value.'
                        }
                    />

                    <Card size="small" title="Concentration and diversification (from your holdings)" style={{ marginBottom: 16 }}>
                        <Row gutter={[16, 16]}>
                            <Col xs={24} sm={12} xl={8}>
                                <StatCard
                                    title="Concentration level"
                                    value={analysis.level.label}
                                    caption={`Herfindahl index ${analysis.hhi.toFixed(2)} (1.00 means a single stock)`}
                                    tag={analysis.level}
                                />
                            </Col>
                            <Col xs={24} sm={12} xl={8}>
                                <StatCard
                                    title="Effective number of stocks"
                                    value={analysis.effectiveStocks.toFixed(2)}
                                    caption={`You hold ${holdings.length}, but the weights make it behave like this many equal-sized stocks`}
                                />
                            </Col>
                            <Col xs={24} sm={12} xl={8}>
                                <StatCard
                                    title="Largest holding"
                                    value={`${analysis.largest.weight.toFixed(1)}%`}
                                    caption={`${analysis.largest.symbol} · ${analysis.largest.exchange}`}
                                />
                            </Col>
                            <Col xs={24} sm={12} xl={8}>
                                <StatCard
                                    title="Top 3 holdings together"
                                    value={`${analysis.top3.toFixed(1)}%`}
                                    caption="Share of your portfolio in your three biggest stocks"
                                />
                            </Col>
                            <Col xs={24} sm={12} xl={8}>
                                <StatCard
                                    title="Largest sector"
                                    value={analysis.largestSector ? `${analysis.largestSector.weight.toFixed(1)}%` : '—'}
                                    caption={analysis.largestSector ? analysis.largestSector.name : 'No sectors entered yet. Use Edit on a holding.'}
                                />
                            </Col>
                            <Col xs={24} sm={12} xl={8}>
                                <StatCard
                                    title="Unclassified (no sector)"
                                    value={`${analysis.unclassified.toFixed(1)}%`}
                                    caption="Sectors are never guessed"
                                />
                            </Col>
                        </Row>
                        <Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
                            Rule of thumb on the Herfindahl index (sum of each weight squared): below 0.15 is well spread, up to 0.25
                            moderate, above 0.25 highly concentrated. This describes how your money is split, not price risk.
                        </Text>
                    </Card>

                    <Card size="small" title="Weight by stock">
                        <Table size="small" columns={columns} dataSource={analysis.rows} pagination={false} scroll={{ x: 600 }} />
                    </Card>
                </>
            ) : (
                <Card>
                    <Empty description="No holdings to analyse yet. Add an investment to see how concentrated your portfolio is." />
                </Card>
            )}
        </div>
    );
}