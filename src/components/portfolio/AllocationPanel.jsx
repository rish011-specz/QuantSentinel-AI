// src/components/portfolio/AllocationPanel.jsx
// Allocation donuts (stock, sector, exchange) and simple concentration flags.
// Uses only the holdings returned by the backend. Nothing here is sample data.

import React, { useMemo } from 'react';
import { Alert, Card, Col, Empty, Row, Typography, theme } from 'antd';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

const { Text } = Typography;

// Simple rule-of-thumb limits. They are shown on the page and are information only.
const STOCK_LIMIT_PERCENT = 25;
const SECTOR_LIMIT_PERCENT = 40;
const MIN_HOLDINGS = 5;

const PALETTE = [
    '#1677ff',
    '#00c853',
    '#fa8c16',
    '#722ed1',
    '#13c2c2',
    '#eb2f96',
    '#faad14',
    '#52c41a',
    '#2f54eb',
    '#a0d911',
];
const UNCLASSIFIED_COLOR = '#8c8c8c';

function formatInr(value) {
    return `₹${value.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function groupBy(holdings, keyOf, valueOf) {
    const totals = new Map();
    for (const holding of holdings) {
        const key = keyOf(holding);
        totals.set(key, (totals.get(key) ?? 0) + valueOf(holding));
    }
    return [...totals.entries()].map(([name, value]) => ({ name, value }));
}

function toSlices(items, total) {
    const sorted = [...items].sort((a, b) => b.value - a.value);
    let colorIndex = 0;
    return sorted.map((item) => {
        const color =
            item.name === 'Unclassified' ? UNCLASSIFIED_COLOR : PALETTE[colorIndex++ % PALETTE.length];
        return { ...item, color, percent: total > 0 ? (item.value / total) * 100 : 0 };
    });
}

function AllocationDonut({ title, slices, token }) {
    return (
        <Card size="small" title={title} style={{ height: '100%' }}>
            <div style={{ width: '100%', height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={slices}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={60}
                            outerRadius={95}
                            paddingAngle={slices.length > 1 ? 2 : 0}
                            stroke="none"
                        >
                            {slices.map((slice) => (
                                <Cell key={slice.name} fill={slice.color} />
                            ))}
                        </Pie>
                        <Tooltip
                            formatter={(value, name, item) => [
                                `${formatInr(value)} (${item.payload.percent.toFixed(1)}%)`,
                                name,
                            ]}
                            contentStyle={{
                                background: token.colorBgElevated,
                                border: `1px solid ${token.colorBorder}`,
                                borderRadius: 8,
                            }}
                            itemStyle={{ color: token.colorText }}
                            labelStyle={{ color: token.colorText }}
                        />
                    </PieChart>
                </ResponsiveContainer>
            </div>

            <div style={{ marginTop: 8 }}>
                {slices.map((slice) => (
                    <div
                        key={slice.name}
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '3px 0',
                            gap: 8,
                        }}
                    >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span
                                style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: '50%',
                                    background: slice.color,
                                    flexShrink: 0,
                                }}
                            />
                            <Text ellipsis>{slice.name}</Text>
                        </span>
                        <Text strong>{slice.percent.toFixed(1)}%</Text>
                    </div>
                ))}
            </div>
        </Card>
    );
}

export default function AllocationPanel({ holdings }) {
    const { token } = theme.useToken();

    const analysis = useMemo(() => {
        if (holdings.length === 0) return null;

        const allPriced = holdings.every((holding) => holding.currentValue !== null);
        const valueOf = (holding) => (allPriced ? holding.currentValue : holding.investedValue);
        const total = holdings.reduce((sum, holding) => sum + valueOf(holding), 0);
        if (total <= 0) return null;

        const stockSlices = toSlices(
            holdings.map((holding) => ({
                name: `${holding.symbol} · ${holding.exchange}`,
                value: valueOf(holding),
            })),
            total
        );
        const sectorSlices = toSlices(
            groupBy(holdings, (holding) => holding.sector || 'Unclassified', valueOf),
            total
        );
        const exchangeSlices = toSlices(
            groupBy(holdings, (holding) => holding.exchange, valueOf),
            total
        );

        const flags = [];
        for (const slice of stockSlices) {
            if (slice.percent > STOCK_LIMIT_PERCENT) {
                flags.push(`${slice.name} is ${slice.percent.toFixed(1)}% of your portfolio.`);
            }
        }
        for (const slice of sectorSlices) {
            if (slice.name !== 'Unclassified' && slice.percent > SECTOR_LIMIT_PERCENT) {
                flags.push(`The ${slice.name} sector is ${slice.percent.toFixed(1)}% of your portfolio.`);
            }
        }
        if (holdings.length < MIN_HOLDINGS) {
            flags.push(
                `You hold only ${holdings.length} stock${holdings.length === 1 ? '' : 's'}, so your portfolio is not spread widely.`
            );
        }
        const unclassified = sectorSlices.find((slice) => slice.name === 'Unclassified');

        return {
            allPriced,
            stockSlices,
            sectorSlices,
            exchangeSlices,
            flags,
            unclassifiedPercent: unclassified ? unclassified.percent : 0,
        };
    }, [holdings]);

    if (!analysis) {
        return (
            <Card>
                <Empty description="No holdings to analyse yet. Add an investment to see how it is spread." />
            </Card>
        );
    }

    return (
        <div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message={
                    analysis.allPriced
                        ? 'Percentages are based on the current value of your holdings.'
                        : 'Percentages are based on the amount you invested (cost).'
                }
                description={
                    analysis.allPriced
                        ? 'Current values use the manual prices you entered.'
                        : 'Some holdings have no current price yet. Use Update price on the Overview tab to see the split by current value.'
                }
            />

            {analysis.flags.length > 0 ? (
                <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Concentration flags"
                    description={
                        <div>
                            {analysis.flags.map((text) => (
                                <div key={text}>• {text}</div>
                            ))}
                        </div>
                    }
                />
            ) : (
                <Alert
                    type="success"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="No stock or sector crosses the limits below."
                    description="This does not mean your portfolio is low-risk. It only checks how it is split."
                />
            )}

            {analysis.unclassifiedPercent > 0 ? (
                <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message={`${analysis.unclassifiedPercent.toFixed(1)}% of your portfolio has no sector.`}
                    description="Use Edit on a holding to add its sector. Sectors are never guessed."
                />
            ) : null}

            <Row gutter={[16, 16]}>
                <Col xs={24} lg={12} xl={8}>
                    <AllocationDonut title="Stock-wise" slices={analysis.stockSlices} token={token} />
                </Col>
                <Col xs={24} lg={12} xl={8}>
                    <AllocationDonut title="Sector-wise" slices={analysis.sectorSlices} token={token} />
                </Col>
                <Col xs={24} lg={12} xl={8}>
                    <AllocationDonut title="Exchange-wise" slices={analysis.exchangeSlices} token={token} />
                </Col>
                <Col xs={24}>
                    <Card size="small" title="Cash vs invested">
                        <Text type="secondary">
                            Not available. Your cash balance is not tracked yet, so this split cannot be shown.
                        </Text>
                    </Card>
                </Col>
            </Row>

            <Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
                Flags use simple rule-of-thumb limits: a single stock above {STOCK_LIMIT_PERCENT}%, a single
                sector above {SECTOR_LIMIT_PERCENT}%, or fewer than {MIN_HOLDINGS} holdings. They are for
                information only and are not investment advice.
            </Text>
        </div>
    );
}