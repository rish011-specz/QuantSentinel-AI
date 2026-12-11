// src/features/dashboard/DashboardPage.jsx
// Dashboard built ONLY from your real portfolio and end-of-day index closes. No sample data.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Empty,
    Row,
    Segmented,
    Select,
    Skeleton,
    Space,
    Table,
    Typography,
    message,
    theme,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import dayjs from 'dayjs';
import { fetchHoldings } from '../../services/portfolioApi';
import { fetchIndexHistory, fetchIndices, fetchPortfolioAnalytics, refreshPrices } from '../marketdata/dataApi';
import NewsSentimentPanel from '../../components/NewsSentimentPanel';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';
const RANGES = ['1M', '3M', '6M', '1Y'];

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function formatNumber(value) {
    return Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatInr(value) {
    if (value === null || value === undefined) return '—';
    return `${value < 0 ? '-' : ''}₹${formatNumber(Math.abs(value))}`;
}

function formatSignedInr(value) {
    if (value === null || value === undefined) return '—';
    return value > 0 ? `+${formatInr(value)}` : formatInr(value);
}

function pnlColor(value) {
    if (value === null || value === undefined || value === 0) return undefined;
    return value > 0 ? GREEN : RED;
}

function KpiCard({ title, value, color, caption }) {
    return (
        <Card
            size="small"
            style={{
                height: '100%',
                borderLeft: `4px solid ${color || '#1677ff'}`,
                boxShadow: '0 4px 16px rgba(22,119,255,0.15)',
            }}
        >
            <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                {title}
            </Text>
            <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

function PortfolioSection({ holdingsState, analytics, refreshing, onRefreshPrices, onRetry }) {
    const { loading, error, holdings, summary } = holdingsState;

    const totals = useMemo(() => {
        const priced = holdings.filter((holding) => holding.currentValue !== null);
        const invested = holdings.reduce((sum, holding) => sum + holding.investedValue, 0);
        const allPriced = holdings.length > 0 && priced.length === holdings.length;
        return {
            invested: round2(invested),
            allPriced,
            currentValue: allPriced ? round2(priced.reduce((sum, holding) => sum + holding.currentValue, 0)) : null,
            unrealized: priced.length > 0 ? round2(priced.reduce((sum, holding) => sum + holding.unrealizedPnl, 0)) : null,
        };
    }, [holdings]);

    if (error) {
        return (
            <Alert
                type="error"
                showIcon
                message="Could not load your portfolio"
                description={error}
                action={onRetry ? <Button size="small" onClick={onRetry}>Retry</Button> : null}
            />
        );
    }
    if (loading) {
        return (
            <Card>
                <Skeleton active paragraph={{ rows: 3 }} />
            </Card>
        );
    }
    if (holdings.length === 0 && summary.totalRealizedPnl === 0) {
        return (
            <Card>
                <Empty description="Your portfolio is empty. Open the Portfolio page and record your first investment." />
            </Card>
        );
    }

    const session = analytics.data?.lastSession;
    let todayValue = 'Not available';
    let todayColor;
    let todayCaption = analytics.data?.series?.reason ?? 'Needs price history for your holdings.';
    if (analytics.loading) {
        todayValue = 'Loading…';
        todayCaption = 'Fetching price history';
    } else if (analytics.error) {
        todayCaption = analytics.error;
    } else if (session) {
        todayValue = formatSignedInr(session.pnl);
        todayColor = pnlColor(session.pnl);
        todayCaption = `${session.pnlPercent > 0 ? '+' : ''}${session.pnlPercent}% on ${dayjs(session.date).format('DD MMM')} (last session)`;
    }

    return (
        <div>
            <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Portfolio value"
                        value={formatInr(totals.currentValue)}
                        caption={totals.allPriced ? 'From your latest prices' : 'Some holdings have no price yet'}
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard title="Total invested" value={formatInr(totals.invested)} caption={`${holdings.length} holdings`} />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Unrealized P&L"
                        value={formatSignedInr(totals.unrealized)}
                        color={pnlColor(totals.unrealized)}
                        caption="On holdings that have a price"
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Realized P&L"
                        value={formatSignedInr(summary.totalRealizedPnl)}
                        color={pnlColor(summary.totalRealizedPnl)}
                        caption="From completed sales"
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard title="Last session P&L" value={todayValue} color={todayColor} caption={todayCaption} />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard title="Available cash" value="Not tracked" color="var(--text-muted)" caption="Cash is not recorded yet" />
                </Col>
            </Row>
            <div style={{ marginTop: 12 }}>
                <Button icon={<ReloadOutlined />} onClick={onRefreshPrices} loading={refreshing}>
                    Refresh prices (last close)
                </Button>
                <Text type="secondary" style={{ marginLeft: 12, fontSize: 12 }}>
                    The first refresh can take up to a minute while the NSE stock list downloads.
                </Text>
            </div>
        </div>
    );
}

function IndicesSection({ state, onRetry }) {
    if (state.loading) {
        return (
            <Card>
                <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
        );
    }
    if (state.error) {
        return (
            <Alert
                type="error"
                showIcon
                message="Could not load index data"
                description={state.error}
                action={onRetry ? <Button size="small" onClick={onRetry}>Retry</Button> : null}
            />
        );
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
                            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{formatNumber(index.close)}</div>
                            <div style={{ color: pnlColor(index.change), fontWeight: 600 }}>
                                {index.change > 0 ? '+' : ''}
                                {formatNumber(index.change)} ({index.changePercent > 0 ? '+' : ''}
                                {index.changePercent}%)
                            </div>
                            <Text type="secondary" style={{ fontSize: 11 }}>
                                Close · {dayjs(index.asOf).format('DD MMM YYYY')}
                            </Text>
                            {index.note ? (
                                <div>
                                    <Text type="warning" style={{ fontSize: 11 }}>
                                        {index.note}
                                    </Text>
                                </div>
                            ) : null}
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

function IndexChart({ indices }) {
    const { token } = theme.useToken();
    const options = useMemo(
        () => (indices ?? []).filter((index) => index.available).map((index) => ({ value: index.id, label: index.label })),
        [indices]
    );
    const [indexId, setIndexId] = useState(null);
    const [range, setRange] = useState('3M');
    const [state, setState] = useState({ loading: true, error: null, data: null });

    useEffect(() => {
        if (!indexId && options.length > 0) setIndexId(options[0].value);
    }, [options, indexId]);

    useEffect(() => {
        if (!indexId) return undefined;
        let cancelled = false;
        setState((previous) => ({ ...previous, loading: true, error: null }));
        fetchIndexHistory(indexId, range)
            .then((data) => {
                if (!cancelled) setState({ loading: false, error: null, data });
            })
            .catch((err) => {
                if (!cancelled) setState({ loading: false, error: err.message, data: null });
            });
        return () => {
            cancelled = true;
        };
    }, [indexId, range]);

    if (options.length === 0) {
        return (
            <Card>
                <Empty description="No index data is available right now." />
            </Card>
        );
    }

    const { data } = state;
    const color = data && data.changePercent < 0 ? RED : GREEN;
    const axisTick = { fill: token.colorTextSecondary, fontSize: 12 };

    return (
        <Card
            title="Index chart (daily closes)"
            extra={
                <Space wrap>
                    <Select value={indexId} onChange={setIndexId} options={options} style={{ width: 180 }} />
                    <Segmented options={RANGES} value={range} onChange={setRange} />
                </Space>
            }
        >
            {state.error ? (
                <Alert type="error" showIcon message="Could not load the chart" description={state.error} />
            ) : state.loading && !data ? (
                <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
                <>
                    <div style={{ marginBottom: 8 }}>
                        <Text strong style={{ fontSize: 18 }}>
                            {formatNumber(data.endClose)}
                        </Text>{' '}
                        <Text style={{ color, fontWeight: 600 }}>
                            {data.changePercent > 0 ? '+' : ''}
                            {data.changePercent}% over {range}
                        </Text>
                    </div>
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
                                    tickFormatter={(value) => Number(value).toLocaleString('en-IN')}
                                    tick={axisTick}
                                    stroke={token.colorBorderSecondary}
                                    width={70}
                                />
                                <Tooltip
                                    labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')}
                                    formatter={(value) => [formatNumber(value), 'Close']}
                                    contentStyle={{
                                        background: token.colorBgElevated,
                                        border: `1px solid ${token.colorBorder}`,
                                        borderRadius: 8,
                                    }}
                                    itemStyle={{ color: token.colorText }}
                                    labelStyle={{ color: token.colorText }}
                                />
                                <Area type="monotone" dataKey="close" stroke={color} fill={color} fillOpacity={0.15} strokeWidth={2} dot={false} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                    {data.note ? (
                        <Text type="warning" style={{ fontSize: 12 }}>
                            {data.note}
                        </Text>
                    ) : null}
                </>
            )}
        </Card>
    );
}

function TopHoldings({ holdingsState }) {
    const { loading, error, holdings } = holdingsState;
    const rows = useMemo(() => {
        const valueOf = (holding) => holding.currentValue ?? holding.investedValue;
        const total = holdings.reduce((sum, holding) => sum + valueOf(holding), 0);
        return [...holdings]
            .sort((a, b) => valueOf(b) - valueOf(a))
            .slice(0, 5)
            .map((holding) => ({ ...holding, value: valueOf(holding), weight: total > 0 ? (valueOf(holding) / total) * 100 : 0 }));
    }, [holdings]);

    if (loading || error || holdings.length === 0) return null;

    const columns = [
        {
            title: 'Stock',
            key: 'stock',
            render: (_, row) => (
                <div>
                    <Text strong>{row.symbol}</Text>
                    <div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {row.companyName}
                        </Text>
                    </div>
                </div>
            ),
        },
        { title: 'Value', dataIndex: 'value', align: 'right', render: (value) => formatInr(value) },
        { title: 'Weight', dataIndex: 'weight', align: 'right', render: (value) => `${value.toFixed(1)}%` },
        {
            title: 'P&L',
            dataIndex: 'unrealizedPnl',
            align: 'right',
            render: (value) => <span style={{ color: pnlColor(value) }}>{formatSignedInr(value)}</span>,
        },
    ];

    return (
        <Card title="Top holdings" size="small">
            <Table rowKey="stockId" size="small" columns={columns} dataSource={rows} pagination={false} scroll={{ x: 500 }} />
        </Card>
    );
}

function FeaturedSection({ title, subtitle, children }) {
    const { token } = theme.useToken();
    return (
        <div
            style={{
                marginBottom: 24,
                padding: 2,
                borderRadius: 16,
                background: 'linear-gradient(135deg, #1677ff, #00d4ff, #7c4dff)',
                boxShadow: '0 8px 32px rgba(22,119,255,0.3)',
            }}
        >
            <div style={{ borderRadius: 14, padding: 20, background: token.colorBgContainer }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Title level={4} style={{ margin: 0 }}>
                        {title}
                    </Title>
                    <span
                        style={{
                            padding: '2px 10px',
                            borderRadius: 999,
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#fff',
                            background: 'linear-gradient(90deg, #1677ff, #7c4dff)',
                        }}
                    >
                        AI · FinBERT
                    </span>
                </div>
                <Text type="secondary" style={{ display: 'block', margin: '4px 0 12px', fontSize: 13 }}>
                    {subtitle}
                </Text>
                {children}
            </div>
        </div>
    );
}

export default function DashboardPage() {
    const [holdingsState, setHoldingsState] = useState({
        loading: true,
        error: null,
        holdings: [],
        summary: { totalRealizedPnl: 0 },
    });
    const [analytics, setAnalytics] = useState({ loading: true, error: null, data: null });
    const [indicesState, setIndicesState] = useState({ loading: true, error: null, data: null });
    const [refreshing, setRefreshing] = useState(false);

    const loadHoldings = useCallback(async () => {
        try {
            const data = await fetchHoldings();
            setHoldingsState({ loading: false, error: null, holdings: data.holdings, summary: data.summary });
        } catch (err) {
            setHoldingsState({ loading: false, error: err.message, holdings: [], summary: { totalRealizedPnl: 0 } });
        }
    }, []);

    const loadAnalytics = useCallback(async () => {
        setAnalytics((previous) => ({ ...previous, loading: true, error: null }));
        try {
            setAnalytics({ loading: false, error: null, data: await fetchPortfolioAnalytics() });
        } catch (err) {
            setAnalytics({ loading: false, error: err.message, data: null });
        }
    }, []);

    const loadIndices = useCallback(async () => {
        try {
            setIndicesState({ loading: false, error: null, data: await fetchIndices() });
        } catch (err) {
            setIndicesState({ loading: false, error: err.message, data: null });
        }
    }, []);

    useEffect(() => {
        loadHoldings();
        loadAnalytics();
        loadIndices();
    }, [loadHoldings, loadAnalytics, loadIndices]);

    const handleRefreshPrices = async () => {
        setRefreshing(true);
        try {
            const result = await refreshPrices();
            message.success(`Updated ${result.updated.length} price(s) to the last close.`);
            if (result.skipped.length > 0) {
                message.warning(result.skipped.map((item) => `${item.symbol}: ${item.reason}`).join(' | '), 8);
            }
            await loadHoldings();
            loadAnalytics();
        } catch (err) {
            message.error(err.message);
        } finally {
            setRefreshing(false);
        }
    };

    return (
        <div className="qs-content fade-in">
            <div style={{ marginBottom: 16 }}>
                <Title
                    level={2}
                    style={{
                        margin: 0,
                        background: 'linear-gradient(90deg, #1677ff, #00d4ff)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                    }}
                >
                    Dashboard
                </Title>
                <Text type="secondary">Your portfolio, market closes and AI news sentiment in one place</Text>
            </div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Prices here are end-of-day closes from Upstox's public data. There is no live feed."
                description="Everything on this page comes from your own portfolio records and real index closes. Nothing is simulated."
            />

            <FeaturedSection
                title="📰 AI News Sentiment"
                subtitle="Latest Google News headlines scored by FinBERT. Pick a company to see the mood."
            >
                <NewsSentimentPanel />
            </FeaturedSection>

            <div style={{ marginBottom: 20 }}>
                <PortfolioSection
                    holdingsState={holdingsState}
                    analytics={analytics}
                    refreshing={refreshing}
                    onRefreshPrices={handleRefreshPrices}
                    onRetry={() => { loadHoldings(); loadAnalytics(); }}
                />
            </div>

            <div style={{ marginBottom: 20 }}>
                <Title level={5}>Market indices (last close)</Title>
                <IndicesSection state={indicesState} onRetry={loadIndices} />
            </div>

            <Row gutter={[16, 16]}>
                <Col xs={24} xl={14}>
                    <IndexChart indices={indicesState.data?.indices} />
                </Col>
                <Col xs={24} xl={10}>
                    <TopHoldings holdingsState={holdingsState} />
                </Col>
            </Row>

            <Text type="secondary" style={{ display: 'block', marginTop: 24, fontSize: 12 }}>
                Educational information only. This is not investment advice. Prices: Upstox daily candles, end of day. News sentiment: Google News headlines scored by FinBERT (last 7 days).
            </Text>
        </div>
    );
}