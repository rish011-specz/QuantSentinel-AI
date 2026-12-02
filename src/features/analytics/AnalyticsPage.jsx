// src/features/analytics/AnalyticsPage.jsx
// Analytics: your portfolio vs the NIFTY 50, month by month, and best and worst days.
// Built from your transactions and real end-of-day closes. No sample data. Educational only.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Col, Empty, Row, Segmented, Skeleton, Table, Tag, Typography, theme } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import dayjs from 'dayjs';
import { fetchIndexHistory, fetchPortfolioAnalytics } from '../marketdata/dataApi';
import { chartSeries, comparePeriod, dailyStats, monthlyReturns } from './analyticsMath.js';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';
const BLUE = '#1677ff';
const ORANGE = '#fa8c16';
const OPTIONS = ['1M', '3M', '6M', '1Y', 'Since start'];

const pct = (value) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}%`);
const tone = (value) => (value === null || value === undefined || value === 0 ? undefined : value > 0 ? GREEN : RED);
const inr = (value) =>
    value === null || value === undefined
        ? '—'
        : `${value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Stat({ title, value, color, caption }) {
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 22, fontWeight: 700, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

export default function AnalyticsPage() {
    const { token } = theme.useToken();
    const [state, setState] = useState({ loading: true, error: null, analytics: null, candles: [], benchNote: null });
    const [option, setOption] = useState('3M');

    const load = useCallback(async () => {
        setState((previous) => ({ ...previous, loading: true, error: null }));
        try {
            const analytics = await fetchPortfolioAnalytics();
            let candles = [];
            let benchNote = null;
            try {
                candles = (await fetchIndexHistory('nifty50', '1Y')).candles;
            } catch (err) {
                benchNote = err.message;
            }
            setState({ loading: false, error: null, analytics, candles, benchNote });
        } catch (err) {
            setState({ loading: false, error: err.message, analytics: null, candles: [], benchNote: null });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const period = option === 'Since start' ? 'ALL' : option;
    const points = state.analytics?.series?.available ? state.analytics.series.points : null;

    const view = useMemo(() => {
        if (!points || points.length < 2) return null;
        return {
            compare: comparePeriod({ points, candles: state.candles, period }),
            series: chartSeries({ points, candles: state.candles, period }),
            monthly: monthlyReturns(points, state.candles),
            stats: dailyStats(points),
        };
    }, [points, state.candles, period]);

    const axisTick = { fill: token.colorTextSecondary, fontSize: 12 };

    let body;
    if (state.error) {
        body = (
            <Alert type="error" showIcon message="Could not load analytics" description={state.error} action={<Button size="small" onClick={load}>Retry</Button>} />
        );
    } else if (state.loading && !state.analytics) {
        body = (
            <Card>
                <Skeleton active paragraph={{ rows: 8 }} />
            </Card>
        );
    } else if (!state.analytics?.hasData) {
        body = (
            <Card>
                <Empty description={state.analytics?.reason ?? 'Record an investment on the Portfolio page to see analytics.'} />
            </Card>
        );
    } else if (!points) {
        body = (
            <Alert type="warning" showIcon message="Analytics cannot be calculated yet" description={state.analytics.series?.reason ?? 'No price history was found.'} />
        );
    } else if (!view) {
        body = (
            <Alert type="info" showIcon message="Not enough history yet" description="Analytics need at least two trading days of price data after your first record." />
        );
    } else {
        const { compare, series, monthly, stats } = view;
        const monthlyColumns = [
            { title: 'Month', dataIndex: 'month', render: (value, row) => <>{dayjs(`${value}-01`).format('MMM YYYY')}{row.partial ? <Tag style={{ marginLeft: 8 }}>partial</Tag> : null}</> },
            { title: 'Your portfolio', dataIndex: 'portfolio', align: 'right', render: (value) => <span style={{ color: tone(value) }}>{pct(value)}</span> },
            { title: 'NIFTY 50', dataIndex: 'benchmark', align: 'right', render: (value) => <span style={{ color: tone(value) }}>{pct(value)}</span> },
            {
                title: 'Difference',
                key: 'difference',
                align: 'right',
                render: (_, row) => {
                    const diff = row.benchmark === null ? null : Math.round((row.portfolio - row.benchmark) * 100) / 100;
                    return <span style={{ color: tone(diff) }}>{pct(diff)}</span>;
                },
            },
        ];

        body = (
            <>
                {compare.truncated ? (
                    <Alert type="info" showIcon style={{ marginBottom: 16 }} message={`Your history is shorter than ${option}, so the comparison starts at your first record (${dayjs(compare.from).format('DD MMM YYYY')}).`} />
                ) : null}
                {compare.benchmarkPercent === null ? (
                    <Alert
                        type="warning"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="NIFTY 50 comparison is not available for this period"
                        description={state.benchNote ?? 'NIFTY history covers about the last year, and your period starts before that.'}
                    />
                ) : null}

                <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                    <Col xs={24} sm={8}>
                        <Stat title="Your portfolio" value={pct(compare.portfolioPercent)} color={tone(compare.portfolioPercent)} caption={`${dayjs(compare.from).format('DD MMM YYYY')} to ${dayjs(compare.to).format('DD MMM YYYY')}`} />
                    </Col>
                    <Col xs={24} sm={8}>
                        <Stat title="NIFTY 50" value={pct(compare.benchmarkPercent)} color={tone(compare.benchmarkPercent)} caption="Index price, dividends excluded" />
                    </Col>
                    <Col xs={24} sm={8}>
                        <Stat title="Difference" value={pct(compare.excessPercent)} color={tone(compare.excessPercent)} caption="Positive means you did better than the index" />
                    </Col>
                </Row>

                <Card size="small" title="Your portfolio vs NIFTY 50 (both start at 0%)" style={{ marginBottom: 16 }}>
                    <div style={{ width: '100%', height: 300 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={series} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                                <XAxis dataKey="date" tickFormatter={(value) => dayjs(value).format('DD MMM')} tick={axisTick} stroke={token.colorBorderSecondary} minTickGap={30} />
                                <YAxis tickFormatter={(value) => `${value}%`} tick={axisTick} stroke={token.colorBorderSecondary} width={55} />
                                <Tooltip
                                    labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')}
                                    formatter={(value, name) => [value === null ? '—' : `${value}%`, name]}
                                    contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: 8 }}
                                    itemStyle={{ color: token.colorText }}
                                    labelStyle={{ color: token.colorText }}
                                />
                                <Legend />
                                <ReferenceLine y={0} stroke={token.colorTextSecondary} strokeDasharray="4 4" />
                                <Line type="monotone" dataKey="portfolio" name="Your portfolio" stroke={BLUE} strokeWidth={2} dot={false} />
                                <Line type="monotone" dataKey="benchmark" name="NIFTY 50" stroke={ORANGE} strokeWidth={2} dot={false} connectNulls={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Row gutter={[16, 16]}>
                    <Col xs={24} xl={14}>
                        <Card size="small" title="Month by month">
                            <Table rowKey="month" size="small" columns={monthlyColumns} dataSource={[...monthly].reverse()} pagination={{ pageSize: 12, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 500 }} />
                            <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                                The first and latest months may be partial. Monthly NIFTY figures are shown only where about a year of index history is available.
                            </Text>
                        </Card>
                    </Col>
                    <Col xs={24} xl={10}>
                        <Card size="small" title="Daily statistics (all history)">
                            {stats ? (
                                <Row gutter={[12, 12]}>
                                    <Col xs={12}>
                                        <Stat title="Best day" value={pct(stats.best.returnPercent)} color={GREEN} caption={`${dayjs(stats.best.date).format('DD MMM YYYY')} · ${inr(stats.best.pnl)}`} />
                                    </Col>
                                    <Col xs={12}>
                                        <Stat title="Worst day" value={pct(stats.worst.returnPercent)} color={RED} caption={`${dayjs(stats.worst.date).format('DD MMM YYYY')} · ${inr(stats.worst.pnl)}`} />
                                    </Col>
                                    <Col xs={12}>
                                        <Stat title="Positive days" value={`${stats.positiveDays} of ${stats.totalDays}`} caption={`${stats.winRatePercent}% of trading days`} />
                                    </Col>
                                </Row>
                            ) : (
                                <Empty description="Not enough days yet." />
                            )}
                        </Card>
                    </Col>
                </Row>
            </>
        );
    }

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <Title level={3} style={{ margin: 0 }}>
                    Analytics
                </Title>
                <Button icon={<ReloadOutlined />} onClick={load} loading={state.loading}>
                    Refresh
                </Button>
            </div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Returns use end-of-day closes and your recorded transactions. Nothing is simulated."
                description="Returns are measured on the shares you held at each previous close, so buying or selling does not distort them. Brokerage, taxes and dividends are ignored. Past behaviour is not a forecast. Educational information only, not investment advice."
            />
            <div style={{ marginBottom: 16 }}>
                <Segmented options={OPTIONS} value={option} onChange={setOption} />
            </div>
            {body}
        </div>
    );
}