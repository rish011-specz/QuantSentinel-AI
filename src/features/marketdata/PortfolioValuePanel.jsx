// src/features/marketdata/PortfolioValuePanel.jsx
// Portfolio value over time, daily P&L and cumulative return, from your transactions and end-of-day closes.

import React, { useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Row, Segmented, Skeleton, Typography, theme } from 'antd';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import dayjs from 'dayjs';

const { Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';
const BLUE = '#1677ff';
const RANGES = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, ALL: null };

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

function formatInr(value) {
    return `${value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function signedInr(value) {
    return value > 0 ? `+${formatInr(value)}` : formatInr(value);
}

function color(value) {
    return value === 0 ? undefined : value > 0 ? GREEN : RED;
}

function ChartCard({ title, caption, children }) {
    return (
        <Card size="small" title={title} style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                {caption}
            </Text>
            <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                    {children}
                </ResponsiveContainer>
            </div>
        </Card>
    );
}

export default function PortfolioValuePanel({ analytics }) {
    const { token } = theme.useToken();
    const [range, setRange] = useState('3M');

    const view = useMemo(() => {
        const points = analytics.data?.series?.points;
        if (!analytics.data?.series?.available || !points || points.length === 0) return null;

        const months = RANGES[range];
        const lastDate = points[points.length - 1].date;
        const cutoff = months === null ? '0000-01-01' : dayjs(lastDate).subtract(months, 'month').format('YYYY-MM-DD');
        const startIndex = Math.max(points.findIndex((point) => point.date >= cutoff), 0);
        const base = startIndex > 0 ? points[startIndex - 1].cumReturn : 0;

        const rows = points.slice(startIndex).map((point) => ({
            date: point.date,
            value: point.value,
            pnl: point.dailyPnl ?? 0,
            ret: ((1 + point.cumReturn) / (1 + base) - 1) * 100,
        }));

        return {
            rows,
            periodPnl: Math.round(rows.reduce((sum, row) => sum + row.pnl, 0) * 100) / 100,
            periodReturn: Math.round(rows[rows.length - 1].ret * 100) / 100,
            lastValue: rows[rows.length - 1].value,
        };
    }, [analytics.data, range]);

    const axisTick = { fill: token.colorTextSecondary, fontSize: 12 };
    const tooltipStyle = {
        contentStyle: { background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: 8 },
        itemStyle: { color: token.colorText },
        labelStyle: { color: token.colorText },
        labelFormatter: (value) => dayjs(value).format('DD MMM YYYY'),
    };
    const xAxis = (
        <XAxis
            dataKey="date"
            tickFormatter={(value) => dayjs(value).format('DD MMM')}
            tick={axisTick}
            stroke={token.colorBorderSecondary}
            minTickGap={30}
        />
    );

    if (analytics.loading && !analytics.data) {
        return (
            <Card style={{ marginBottom: 16 }}>
                <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
        );
    }

    if (analytics.error) {
        return (
            <Alert
                type="error"
                showIcon
                style={{ marginBottom: 16 }}
                message="Could not load price-based performance"
                description={analytics.error}
                action={
                    <Button size="small" onClick={analytics.reload}>
                        Retry
                    </Button>
                }
            />
        );
    }

    if (!analytics.data?.hasData) {
        return (
            <Card style={{ marginBottom: 16 }}>
                <Empty description={analytics.data?.reason ?? 'No data yet.'} />
            </Card>
        );
    }

    if (!view) {
        return (
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Portfolio value over time cannot be shown yet"
                description={analytics.data.series?.reason ?? 'No price history was found.'}
            />
        );
    }

    return (
        <div style={{ marginBottom: 16 }}>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message={`Based on end-of-day closes (${analytics.data.source}) and your recorded transactions.`}
                description="Daily returns are measured on the shares you held at the previous close, so buying or selling never distorts them. Brokerage, taxes and dividends are ignored. This is not a live feed."
            />

            <div style={{ marginBottom: 16 }}>
                <Segmented options={Object.keys(RANGES)} value={range} onChange={setRange} />
            </div>

            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                <Col xs={24} sm={8}>
                    <Card size="small">
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Market P&L in this period
                        </Text>
                        <div style={{ fontSize: 22, fontWeight: 700, color: color(view.periodPnl) }}>{signedInr(view.periodPnl)}</div>
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card size="small">
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Return in this period
                        </Text>
                        <div style={{ fontSize: 22, fontWeight: 700, color: color(view.periodReturn) }}>
                            {view.periodReturn > 0 ? '+' : ''}
                            {view.periodReturn}%
                        </div>
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card size="small">
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Latest portfolio value
                        </Text>
                        <div style={{ fontSize: 22, fontWeight: 700 }}>{view.lastValue === null ? '—' : formatInr(view.lastValue)}</div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Close of {dayjs(analytics.data.asOf).format('DD MMM YYYY')}
                        </Text>
                    </Card>
                </Col>
            </Row>

            <Row gutter={[16, 16]}>
                <Col xs={24} xl={12}>
                    <ChartCard title="Portfolio value over time" caption="Value of the shares you held, at each daily close. It also moves when you buy or sell.">
                        <AreaChart data={view.rows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                            {xAxis}
                            <YAxis
                                domain={['auto', 'auto']}
                                tickFormatter={(value) => `₹${compact.format(value)}`}
                                tick={axisTick}
                                stroke={token.colorBorderSecondary}
                                width={70}
                            />
                            <Tooltip {...tooltipStyle} formatter={(value) => [formatInr(value), 'Value']} />
                            <Area type="monotone" dataKey="value" stroke={BLUE} fill={BLUE} fillOpacity={0.15} strokeWidth={2} dot={false} />
                        </AreaChart>
                    </ChartCard>
                </Col>
                <Col xs={24} xl={12}>
                    <ChartCard title="Cumulative return" caption="Return of the money invested, from the start of the selected period. Excludes the effect of adding or withdrawing money.">
                        <LineChart data={view.rows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                            {xAxis}
                            <YAxis
                                tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
                                tick={axisTick}
                                stroke={token.colorBorderSecondary}
                                width={55}
                            />
                            <Tooltip {...tooltipStyle} formatter={(value) => [`${Number(value).toFixed(2)}%`, 'Return']} />
                            <ReferenceLine y={0} stroke={token.colorTextSecondary} strokeDasharray="4 4" />
                            <Line type="monotone" dataKey="ret" stroke={view.periodReturn < 0 ? RED : GREEN} strokeWidth={2} dot={false} />
                        </LineChart>
                    </ChartCard>
                </Col>
                <Col xs={24}>
                    <ChartCard title="Daily P&L" caption="Profit or loss from price movement on the shares you held at the previous close.">
                        <BarChart data={view.rows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                            {xAxis}
                            <YAxis
                                tickFormatter={(value) => `₹${compact.format(value)}`}
                                tick={axisTick}
                                stroke={token.colorBorderSecondary}
                                width={70}
                            />
                            <Tooltip {...tooltipStyle} formatter={(value) => [signedInr(value), 'P&L']} />
                            <ReferenceLine y={0} stroke={token.colorTextSecondary} />
                            <Bar dataKey="pnl">
                                {view.rows.map((row) => (
                                    <Cell key={row.date} fill={row.pnl < 0 ? RED : GREEN} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ChartCard>
                </Col>
            </Row>
        </div>
    );
}