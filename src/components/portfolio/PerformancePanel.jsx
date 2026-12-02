// src/components/portfolio/PerformancePanel.jsx
// Performance charts built ONLY from your recorded transactions (via /api/portfolio/performance).
// Portfolio value over time, daily P&L and return percentages are NOT shown, because they need
// historical prices that this app does not have. Nothing here is sample data.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Empty,
    Row,
    Segmented,
    Skeleton,
    Table,
    Typography,
    theme,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import {
    Area,
    AreaChart,
    CartesianGrid,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import dayjs from 'dayjs';
import { fetchPerformance } from '../../services/portfolioApi';

const { Text } = Typography;

const RANGES = ['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL'];
const GREEN = '#00c853';
const RED = '#ff3d5a';
const BLUE = '#1677ff';

const compactFormatter = new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    maximumFractionDigits: 1,
});

function formatInr(value) {
    if (value === null || value === undefined) return '—';
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatSignedInr(value) {
    if (value === null || value === undefined) return '—';
    return value > 0 ? `+${formatInr(value)}` : formatInr(value);
}

function formatCompact(value) {
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${compactFormatter.format(Math.abs(value))}`;
}

function pnlColor(value) {
    if (value === null || value === undefined || value === 0) return undefined;
    return value > 0 ? GREEN : RED;
}

function KpiCard({ title, value, color, caption }) {
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

function ChartCard({ title, caption, data, dataKey, color, area, zeroLine, token }) {
    const Chart = area ? AreaChart : LineChart;
    const axisTick = { fill: token.colorTextSecondary, fontSize: 12 };

    return (
        <Card size="small" title={title} style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                {caption}
            </Text>
            <div style={{ width: '100%', height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <Chart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                        <XAxis
                            dataKey="ts"
                            type="number"
                            scale="time"
                            domain={['dataMin', 'dataMax']}
                            tickFormatter={(value) => dayjs(value).format('DD MMM')}
                            tick={axisTick}
                            stroke={token.colorBorderSecondary}
                        />
                        <YAxis
                            tickFormatter={formatCompact}
                            tick={axisTick}
                            stroke={token.colorBorderSecondary}
                            width={70}
                        />
                        <Tooltip
                            labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')}
                            formatter={(value) => [formatInr(value), title]}
                            contentStyle={{
                                background: token.colorBgElevated,
                                border: `1px solid ${token.colorBorder}`,
                                borderRadius: 8,
                            }}
                            itemStyle={{ color: token.colorText }}
                            labelStyle={{ color: token.colorText }}
                        />
                        {zeroLine ? (
                            <ReferenceLine y={0} stroke={token.colorTextSecondary} strokeDasharray="4 4" />
                        ) : null}
                        {area ? (
                            <Area
                                type="stepAfter"
                                dataKey={dataKey}
                                stroke={color}
                                fill={color}
                                fillOpacity={0.15}
                                strokeWidth={2}
                                dot={{ r: 3 }}
                            />
                        ) : (
                            <Line
                                type="stepAfter"
                                dataKey={dataKey}
                                stroke={color}
                                strokeWidth={2}
                                dot={{ r: 3 }}
                            />
                        )}
                    </Chart>
                </ResponsiveContainer>
            </div>
        </Card>
    );
}

export default function PerformancePanel({ refreshKey, onAddInvestment }) {
    const { token } = theme.useToken();
    const [range, setRange] = useState('ALL');
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const latestRequest = useRef(0);

    const load = useCallback(async () => {
        const requestId = ++latestRequest.current;
        setLoading(true);
        setError(null);
        try {
            const result = await fetchPerformance(range);
            if (requestId !== latestRequest.current) return; // a newer request replaced this one
            setData(result);
        } catch (err) {
            if (requestId !== latestRequest.current) return;
            setError(err.message);
        } finally {
            if (requestId === latestRequest.current) setLoading(false);
        }
    }, [range]);

    useEffect(() => {
        load();
    }, [load, refreshKey]);

    const chartData = useMemo(
        () => (data?.points ?? []).map((point) => ({ ...point, ts: dayjs(point.date).valueOf() })),
        [data]
    );

    const monthlyRows = useMemo(() => [...(data?.monthly ?? [])].reverse(), [data]);

    const rangeSelector = (
        <div style={{ marginBottom: 16 }}>
            <Segmented options={RANGES} value={range} onChange={setRange} />
        </div>
    );

    if (error) {
        return (
            <div>
                {rangeSelector}
                <Alert
                    type="error"
                    showIcon
                    message="Could not load performance data"
                    description={error}
                    action={
                        <Button size="small" onClick={load}>
                            Retry
                        </Button>
                    }
                />
            </div>
        );
    }

    if (loading) {
        return (
            <div>
                {rangeSelector}
                <Card>
                    <Skeleton active paragraph={{ rows: 8 }} />
                </Card>
            </div>
        );
    }

    if (!data || !data.hasData) {
        return (
            <div>
                {rangeSelector}
                <Card>
                    <Empty description="No transactions yet. Record an investment to see how your invested capital and realized P&L change over time.">
                        <Button type="primary" icon={<PlusOutlined />} onClick={onAddInvestment}>
                            Add Investment
                        </Button>
                    </Empty>
                </Card>
            </div>
        );
    }

    const { summary, points } = data;
    const lastPoint = points[points.length - 1];

    const monthlyColumns = [
        {
            title: 'Month',
            dataIndex: 'month',
            render: (value) => dayjs(`${value}-01`).format('MMM YYYY'),
        },
        { title: 'Buys', dataIndex: 'buyCount', align: 'right' },
        { title: 'Sells', dataIndex: 'sellCount', align: 'right' },
        {
            title: 'Amount bought',
            dataIndex: 'bought',
            align: 'right',
            render: (value) => formatInr(value),
        },
        {
            title: 'Amount sold',
            dataIndex: 'sold',
            align: 'right',
            render: (value) => formatInr(value),
        },
    ];

    return (
        <div>
            {rangeSelector}

            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="What this tab shows, and what it cannot show yet"
                description={
                    <div>
                        <div>
                            These charts use your recorded transactions only. Invested capital is the cost of the
                            shares you hold on each date (weighted-average cost, including buying charges).
                            Realized P&L is the profit or loss from your sales, after charges.
                        </div>
                        <div style={{ marginTop: 8 }}>
                            Not available yet: portfolio value over time, daily P&L, cumulative return % and
                            monthly or yearly returns. These need historical prices for each stock. This app only
                            stores the latest manual price you enter, so showing them would mean making numbers
                            up. They become possible once a market-data provider is connected.
                        </div>
                    </div>
                }
            />

            <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                Period: {dayjs(summary.from).format('DD MMM YYYY')} to {dayjs(summary.to).format('DD MMM YYYY')}
            </Text>

            <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Invested capital (end of period)"
                        value={formatInr(summary.endInvestedCapital)}
                        caption="Cost of the shares you hold"
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Change in invested capital"
                        value={formatSignedInr(summary.investedChange)}
                        caption="End of period minus start of period"
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Realized P&L in this period"
                        value={formatSignedInr(summary.realizedInRange)}
                        color={pnlColor(summary.realizedInRange)}
                        caption="From sales within the period"
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Realized P&L to date"
                        value={formatSignedInr(lastPoint.realizedPnl)}
                        color={pnlColor(lastPoint.realizedPnl)}
                        caption="From all your sales so far"
                    />
                </Col>
            </Row>

            {points.length < 2 ? (
                <Alert
                    type="info"
                    showIcon
                    style={{ marginTop: 16 }}
                    message="Only one date is available in this period, so there is no line to draw yet."
                    description="Pick a longer range, or record more transactions on different dates."
                />
            ) : (
                <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col xs={24} xl={12}>
                        <ChartCard
                            title="Invested capital"
                            caption="Cost of the shares you hold, by date."
                            data={chartData}
                            dataKey="investedCapital"
                            color={BLUE}
                            area
                            token={token}
                        />
                    </Col>
                    <Col xs={24} xl={12}>
                        <ChartCard
                            title="Cumulative realized P&L"
                            caption="Running total of profit or loss from your sales."
                            data={chartData}
                            dataKey="realizedPnl"
                            color={lastPoint.realizedPnl < 0 ? RED : GREEN}
                            zeroLine
                            token={token}
                        />
                    </Col>
                </Row>
            )}

            <Card title="Monthly activity (all time)" size="small" style={{ marginTop: 16 }}>
                <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
                    How much you bought and sold each month. This is trading activity, not returns.
                </Text>
                <Table
                    rowKey="month"
                    size="small"
                    columns={monthlyColumns}
                    dataSource={monthlyRows}
                    pagination={{ pageSize: 12, hideOnSinglePage: true, showSizeChanger: false }}
                    scroll={{ x: 600 }}
                />
            </Card>
        </div>
    );
}