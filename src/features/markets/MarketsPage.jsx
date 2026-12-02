// src/features/markets/MarketsPage.jsx
// Markets: real index closes plus a lookup for any NSE stock (daily closes, end of day, not live).

import React, { useEffect, useState } from 'react';
import { Alert, Card, Col, Empty, Input, Row, Segmented, Skeleton, Space, Tag, Typography, theme } from 'antd';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import dayjs from 'dayjs';
import { fetchHoldings } from '../../services/portfolioApi';
import { fetchIndices, fetchStock } from '../marketdata/dataApi';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';
const RANGES = ['1M', '3M', '6M', '1Y'];
const QUICK = ['RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'SBIN', 'ITC', 'LT'];

const number = (value) =>
    Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedColor = (value) => (value === null || value === 0 ? undefined : value > 0 ? GREEN : RED);
const percent = (value) => (value === null ? '—' : `${value > 0 ? '+' : ''}${value}%`);

function Stat({ title, value, color, caption }) {
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 11 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

function IndexCards() {
    const [state, setState] = useState({ loading: true, error: null, data: null });

    useEffect(() => {
        let cancelled = false;
        fetchIndices()
            .then((data) => !cancelled && setState({ loading: false, error: null, data }))
            .catch((err) => !cancelled && setState({ loading: false, error: err.message, data: null }));
        return () => {
            cancelled = true;
        };
    }, []);

    if (state.loading) {
        return (
            <Card>
                <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
        );
    }
    if (state.error) {
        return <Alert type="error" showIcon message="Could not load index data" description={state.error} />;
    }

    return (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
            {state.data.indices.map((index) => (
                <Card size="small" key={index.id}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {index.label}
                    </Text>
                    {index.available ? (
                        <>
                            <div style={{ fontSize: 22, fontWeight: 700 }}>{number(index.close)}</div>
                            <div style={{ color: signedColor(index.change), fontWeight: 600 }}>
                                {index.change > 0 ? '+' : ''}
                                {number(index.change)} ({percent(index.changePercent)})
                            </div>
                            <Text type="secondary" style={{ fontSize: 11 }}>
                                Close · {dayjs(index.asOf).format('DD MMM YYYY')}
                            </Text>
                        </>
                    ) : (
                        <div style={{ marginTop: 6 }}>
                            <Text strong>Unavailable</Text>
                            <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    {index.reason}
                                </Text>
                            </div>
                        </div>
                    )}
                </Card>
            ))}
        </div>
    );
}

function StockExplorer() {
    const { token } = theme.useToken();
    const [symbol, setSymbol] = useState(null);
    const [range, setRange] = useState('3M');
    const [own, setOwn] = useState([]);
    const [state, setState] = useState({ loading: false, error: null, data: null });

    useEffect(() => {
        fetchHoldings()
            .then((data) => setOwn(data.holdings.filter((holding) => holding.exchange === 'NSE').map((holding) => holding.symbol)))
            .catch(() => setOwn([]));
    }, []);

    useEffect(() => {
        if (!symbol) return undefined;
        let cancelled = false;
        setState((previous) => ({ ...previous, loading: true, error: null }));
        fetchStock(symbol, range)
            .then((data) => !cancelled && setState({ loading: false, error: null, data }))
            .catch((err) => !cancelled && setState({ loading: false, error: err.message, data: null }));
        return () => {
            cancelled = true;
        };
    }, [symbol, range]);

    const chips = [...new Set([...own, ...QUICK])];
    const { data } = state;
    const stats = data?.stats;
    const axisTick = { fill: token.colorTextSecondary, fontSize: 12 };
    const lineColor = stats && stats.change < 0 ? RED : GREEN;

    return (
        <Card title="Stock lookup (NSE)">
            <Space direction="vertical" style={{ width: '100%' }} size={12}>
                <Input.Search
                    placeholder="NSE symbol, for example TCS"
                    enterButton="Show"
                    allowClear
                    style={{ maxWidth: 420 }}
                    onSearch={(value) => {
                        const clean = value.trim().toUpperCase();
                        if (clean) setSymbol(clean);
                    }}
                />
                <div>
                    {chips.map((chip) => (
                        <Tag.CheckableTag key={chip} checked={chip === symbol} onChange={() => setSymbol(chip)}>
                            {chip}
                        </Tag.CheckableTag>
                    ))}
                </div>

                {!symbol ? (
                    <Empty description="Pick a symbol above to see its daily price history. The first lookup can take a minute while the NSE stock list downloads." />
                ) : state.error ? (
                    <Alert type="error" showIcon message={`Could not load ${symbol}`} description={state.error} />
                ) : state.loading && !data ? (
                    <Skeleton active paragraph={{ rows: 8 }} />
                ) : data ? (
                    <>
                        <div>
                            <Text strong style={{ fontSize: 18 }}>
                                {data.name}
                            </Text>{' '}
                            <Text type="secondary">{data.symbol} · NSE</Text>
                            <div>
                                <Text strong style={{ fontSize: 24 }}>
                                    ₹{number(stats.lastClose)}
                                </Text>{' '}
                                <Text style={{ color: signedColor(stats.change), fontWeight: 600 }}>
                                    {stats.change > 0 ? '+' : ''}
                                    {number(stats.change)} ({percent(stats.changePercent)})
                                </Text>
                                <div>
                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                        Close of {dayjs(stats.asOf).format('DD MMM YYYY')} · end of day, not live
                                    </Text>
                                </div>
                            </div>
                        </div>

                        <Segmented options={RANGES} value={range} onChange={setRange} />

                        <div style={{ width: '100%', height: 280 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={data.candles} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                                    <XAxis
                                        dataKey="date"
                                        tickFormatter={(value) => dayjs(value).format('DD MMM')}
                                        tick={axisTick}
                                        stroke={token.colorBorderSecondary}
                                        minTickGap={30}
                                    />
                                    <YAxis
                                        domain={['auto', 'auto']}
                                        tickFormatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`}
                                        tick={axisTick}
                                        stroke={token.colorBorderSecondary}
                                        width={80}
                                    />
                                    <Tooltip
                                        labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')}
                                        formatter={(value) => [`₹${number(value)}`, 'Close']}
                                        contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: 8 }}
                                        itemStyle={{ color: token.colorText }}
                                        labelStyle={{ color: token.colorText }}
                                    />
                                    <Area type="monotone" dataKey="close" stroke={lineColor} fill={lineColor} fillOpacity={0.15} strokeWidth={2} dot={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>

                        <Row gutter={[12, 12]}>
                            {['1M', '3M', '6M', '1Y'].map((label) => (
                                <Col xs={12} md={6} key={label}>
                                    <Stat
                                        title={`${label} return`}
                                        value={percent(stats.returns[label])}
                                        color={signedColor(stats.returns[label])}
                                        caption={stats.returns[label] === null ? 'Not enough history' : undefined}
                                    />
                                </Col>
                            ))}
                            <Col xs={12} md={6}>
                                <Stat
                                    title="52-week high"
                                    value={`₹${number(stats.high52)}`}
                                    caption={stats.fullYear ? undefined : `Since ${dayjs(stats.windowStart).format('DD MMM YYYY')} (less than a year of data)`}
                                />
                            </Col>
                            <Col xs={12} md={6}>
                                <Stat title="52-week low" value={`₹${number(stats.low52)}`} />
                            </Col>
                            <Col xs={12} md={6}>
                                <Stat
                                    title="Average volume (20 days)"
                                    value={stats.avgVolume20 === null ? '—' : stats.avgVolume20.toLocaleString('en-IN')}
                                />
                            </Col>
                        </Row>

                        {data.note ? <Text type="warning">{data.note}</Text> : null}
                    </>
                ) : null}
            </Space>
        </Card>
    );
}

export default function MarketsPage() {
    return (
        <div className="qs-content fade-in">
            <Title level={3} style={{ marginTop: 0 }}>
                Markets
            </Title>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="End-of-day prices from Upstox's public data. There is no live feed."
                description="Everything here is real daily data. Nothing is simulated. Educational information only, not investment advice."
            />
            <div style={{ marginBottom: 20 }}>
                <IndexCards />
            </div>
            <StockExplorer />
        </div>
    );
}