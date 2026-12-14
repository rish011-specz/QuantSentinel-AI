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
import {
    ArrowDownOutlined,
    ArrowRightOutlined,
    ArrowUpOutlined,
    MessageOutlined,
    ReloadOutlined,
} from '@ant-design/icons';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import dayjs from 'dayjs';
import { fetchHoldings, fetchTransactions } from '../../services/portfolioApi';
import { fetchIndexHistory, fetchIndices, fetchPortfolioAnalytics, refreshPrices } from '../marketdata/dataApi';
import NewsSentimentPanel from '../../components/NewsSentimentPanel';
import EducationHelpButton from '../education/EducationHelpButton';

const { Title, Text } = Typography;

const GREEN = 'var(--accent-green)';
const RED = 'var(--accent-red)';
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
            className="qs-kpi-card"
            style={{
                height: '100%',
                borderLeft: `3px solid ${color || 'var(--border-active)'}`,
            }}
        >
            <Text className="qs-kpi-label" type="secondary">
                {title}
            </Text>
            <div className="qs-kpi-value" style={{ color }}>{value}</div>
            {caption ? (
                <Text className="qs-kpi-caption" type="secondary">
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
        <div className="qs-dashboard-portfolio">
            <Row gutter={[12, 12]}>
                <Col xs={24} sm={12} md={8} xl={4}>
                    <KpiCard
                        title="Portfolio value"
                        value={formatInr(totals.currentValue)}
                        caption={totals.allPriced ? 'From your latest prices' : 'Some holdings have no price yet'}
                    />
                </Col>
                <Col xs={24} sm={12} md={8} xl={4}>
                    <KpiCard title="Total invested" value={formatInr(totals.invested)} caption={`${holdings.length} holdings`} />
                </Col>
                <Col xs={24} sm={12} md={8} xl={4}>
                    <KpiCard
                        title="Unrealized P&L"
                        value={formatSignedInr(totals.unrealized)}
                        color={pnlColor(totals.unrealized)}
                        caption="On holdings that have a price"
                    />
                </Col>
                <Col xs={24} sm={12} md={8} xl={4}>
                    <KpiCard
                        title="Realized P&L"
                        value={formatSignedInr(summary.totalRealizedPnl)}
                        color={pnlColor(summary.totalRealizedPnl)}
                        caption="From completed sales"
                    />
                </Col>
                <Col xs={24} sm={12} md={8} xl={4}>
                    <KpiCard title="Last session P&L" value={todayValue} color={todayColor} caption={todayCaption} />
                </Col>
                <Col xs={24} sm={12} md={8} xl={4}>
                    <KpiCard title="Available cash" value="Not tracked" color="var(--text-muted)" caption="Cash is not recorded yet" />
                </Col>
            </Row>
            <div className="qs-dashboard-refresh">
                <Button icon={<ReloadOutlined />} onClick={onRefreshPrices} loading={refreshing}>
                    Refresh prices (last close)
                </Button>
                <Text type="secondary">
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
        <div className="qs-dashboard-index-grid">
            {state.data.indices.map((index) => (
                <Card size="small" key={index.id} className="qs-index-card">
                    <Text className="qs-index-label" type="secondary">
                        {index.label}
                    </Text>
                    {index.available ? (
                        <>
                            <div className="qs-index-value">{formatNumber(index.close)}</div>
                            <div
                                className={`qs-index-change ${
                                    index.change > 0 ? 'is-positive' : index.change < 0 ? 'is-negative' : 'is-neutral'
                                }`}
                                style={{ color: pnlColor(index.change) }}
                            >
                                {index.change > 0 ? <ArrowUpOutlined aria-hidden="true" /> : null}
                                {index.change < 0 ? <ArrowDownOutlined aria-hidden="true" /> : null}
                                {index.change > 0 ? '+' : ''}
                                {formatNumber(index.change)} ({index.changePercent > 0 ? '+' : ''}
                                {index.changePercent}%)
                            </div>
                            <Text className="qs-index-date" type="secondary">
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
            className="qs-dashboard-card qs-index-chart-card"
            title="Index chart (daily closes)"
            extra={
                <Space className="qs-index-chart-controls" wrap>
                    <Select value={indexId} onChange={setIndexId} options={options} />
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
                    <div className="qs-index-chart-plot">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={data.candles} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                <CartesianGrid vertical={false} strokeDasharray="3 4" stroke={token.colorBorderSecondary} />
                                <XAxis
                                    dataKey="date"
                                    tickFormatter={(value) => dayjs(value).format('DD MMM')}
                                    tick={axisTick}
                                    stroke={token.colorBorderSecondary}
                                    minTickGap={30}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <YAxis
                                    domain={['auto', 'auto']}
                                    tickFormatter={(value) => Number(value).toLocaleString('en-IN')}
                                    tick={axisTick}
                                    stroke={token.colorBorderSecondary}
                                    width={70}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')}
                                    formatter={(value) => [formatNumber(value), 'Close']}
                                    cursor={{ stroke: token.colorBorderSecondary, strokeDasharray: '3 3' }}
                                    contentStyle={{
                                        background: token.colorBgElevated,
                                        border: `1px solid ${token.colorBorder}`,
                                        borderRadius: 10,
                                        boxShadow: 'var(--shadow-card)',
                                    }}
                                    itemStyle={{ color: token.colorText }}
                                    labelStyle={{ color: token.colorText }}
                                />
                                <Area
                                    type="monotone"
                                    dataKey="close"
                                    stroke={color}
                                    fill={color}
                                    fillOpacity={0.12}
                                    strokeWidth={2.25}
                                    dot={false}
                                    activeDot={{ r: 4, strokeWidth: 2, stroke: token.colorBgContainer }}
                                />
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
        <Card title="Top holdings" size="small" className="qs-dashboard-card">
            <Table rowKey="stockId" size="small" columns={columns} dataSource={rows} pagination={false} scroll={{ x: 500 }} />
        </Card>
    );
}

function WatchlistSection({ holdingsState, onNavigate }) {
    const { loading, error, holdings } = holdingsState;

    if (loading) {
        return (
            <Card title="Watchlist" size="small">
                <Skeleton active paragraph={{ rows: 4 }} />
            </Card>
        );
    }

    if (error) {
        return (
            <Card title="Watchlist" size="small">
                <Alert type="error" showIcon message="Could not load watchlist" description={error} />
            </Card>
        );
    }

    return (
        <Card
            id="dashboard-watchlist"
            title="Watchlist"
            size="small"
            className="qs-dashboard-card"
            extra={<Button type="link" size="small" onClick={() => onNavigate?.('portfolio')}>Manage holdings</Button>}
        >
            {holdings.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No holdings yet. Add an investment from the Portfolio page." />
            ) : (
                <div>
                    {holdings.slice(0, 6).map((holding) => (
                        <div
                            key={holding.stockId}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(120px, 1fr) auto',
                                gap: 12,
                                alignItems: 'center',
                                padding: '10px 0',
                                borderBottom: '1px solid var(--border-subtle)',
                            }}
                        >
                            <div>
                                <Text strong>{holding.symbol}</Text>
                                <div><Text type="secondary" style={{ fontSize: 12 }}>{holding.companyName}</Text></div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontWeight: 700 }}>{formatInr(holding.currentValue ?? holding.avgPrice)}</div>
                                <Text type={holding.currentValue === null ? 'secondary' : undefined} style={{ fontSize: 11 }}>
                                    {holding.currentValue === null ? 'Last close unavailable' : 'Latest value'}
                                </Text>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );
}

function RiskOverview({ analytics, onNavigate }) {
    const risk = analytics.data?.risk;
    const available = Boolean(risk?.available);
    const metrics = [
        { label: 'Annual volatility', data: risk?.volatility, value: (data) => `${data.annualPercent}%` },
        { label: 'Sharpe ratio', data: risk?.sharpe, value: (data) => data.value },
        { label: 'Max drawdown', data: risk?.maxDrawdown, value: (data) => `${data.percent}%` },
        { label: 'Market beta', data: risk?.beta, value: (data) => data.value },
    ];
    return (
        <Card
            title="Risk overview"
            size="small"
            className="qs-dashboard-card"
            extra={<Button type="link" size="small" onClick={() => onNavigate?.('risk')}>Open Risk Manager</Button>}
        >
            {analytics.loading ? (
                <Skeleton active paragraph={{ rows: 3 }} />
            ) : analytics.error ? (
                <Alert type="error" showIcon message="Could not load risk analytics" description={analytics.error} />
            ) : available ? (
                <div className="qs-risk-metrics">
                    {metrics.map((metric) => (
                        <div className="qs-risk-metric" key={metric.label}>
                            <Text type="secondary">{metric.label}</Text>
                            <Text strong>{metric.data?.available ? metric.value(metric.data) : '—'}</Text>
                            {!metric.data?.available && metric.data?.reason ? (
                                <Text className="qs-risk-reason" type="secondary">{metric.data.reason}</Text>
                            ) : null}
                        </div>
                    ))}
                </div>
            ) : (
                <Alert
                    type="info"
                    showIcon
                    message="Risk metrics unavailable"
                    description={risk?.reason ?? 'Risk data requires enough valid price history.'}
                />
            )}
        </Card>
    );
}

function MarketInsights({ indicesState, holdingsState, onNavigate }) {
    const availableIndices = indicesState.data?.indices?.filter((index) => index.available) ?? [];
    const gaining = availableIndices.filter((index) => index.changePercent > 0).length;
    const declining = availableIndices.filter((index) => index.changePercent < 0).length;
    const unpriced = holdingsState.holdings.filter((holding) => holding.currentValue === null).length;

    return (
        <Card
            title="Market insights"
            size="small"
            className="qs-dashboard-card"
            extra={<Button type="link" size="small" onClick={() => onNavigate?.('consensus')}>Open AI Consensus</Button>}
        >
            {indicesState.loading || holdingsState.loading ? (
                <Skeleton active paragraph={{ rows: 4 }} />
            ) : (
                <div className="qs-market-insights">
                    <div className="qs-market-insight">
                        <span
                            className={`qs-insight-indicator ${
                                availableIndices.length === 0
                                    ? 'is-neutral'
                                    : declining > gaining ? 'is-caution' : 'is-positive'
                            }`}
                        />
                        <div>
                            <Text strong>
                                {availableIndices.length > 0
                                    ? `${gaining} advancing · ${declining} declining`
                                    : 'Index overview unavailable'}
                            </Text>
                            <Text className="qs-market-insight-caption" type="secondary">
                                {availableIndices.length > 0
                                    ? 'Based on the latest index closes.'
                                    : indicesState.error ?? 'No index closes are available.'}
                            </Text>
                        </div>
                    </div>
                    <div className="qs-market-insight">
                        <span className={`qs-insight-indicator ${unpriced > 0 ? 'is-caution' : 'is-neutral'}`} />
                        <div>
                            <Text strong>
                                {holdingsState.holdings.length === 0
                                    ? 'No holdings recorded'
                                    : `${unpriced} of ${holdingsState.holdings.length} holdings unpriced`}
                            </Text>
                            <Text className="qs-market-insight-caption" type="secondary">
                                {holdingsState.holdings.length === 0
                                    ? 'Add an investment to see portfolio insights.'
                                    : unpriced > 0
                                        ? 'Refresh prices to try the latest available close.'
                                        : 'All recorded holdings have a latest value.'}
                            </Text>
                        </div>
                    </div>
                </div>
            )}
        </Card>
    );
}

function DashboardAssistantPanel({ assistantName, onNavigate }) {
    return (
        <Card className="qs-dashboard-assistant">
            <div className="qs-dashboard-assistant-heading">
                <div>
                    <Text className="qs-dashboard-assistant-eyebrow" type="secondary">EDUCATION &amp; APP HELP</Text>
                    <Text className="qs-dashboard-assistant-title">{assistantName}</Text>
                </div>
            </div>
            <Text className="qs-dashboard-assistant-message" type="secondary">
                Ask general market questions or get help navigating QuantSentinel-AI.
            </Text>
            <Button type="primary" icon={<MessageOutlined />} onClick={() => onNavigate?.('assistant')} block>
                Open Quanty <ArrowRightOutlined />
            </Button>
        </Card>
    );
}

function RecentActivity({ state, onNavigate }) {
    return (
        <Card
            title="Recent activity"
            size="small"
            className="qs-dashboard-card"
            extra={<Button type="link" size="small" onClick={() => onNavigate?.('portfolio')}>View portfolio</Button>}
        >
            {state.loading ? (
                <Skeleton active paragraph={{ rows: 4 }} />
            ) : state.error ? (
                <Alert type="error" showIcon message="Could not load transactions" description={state.error} />
            ) : state.transactions.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No transactions recorded yet." />
            ) : (
                <Table
                    size="small"
                    rowKey="id"
                    pagination={false}
                    scroll={{ x: 480 }}
                    columns={[
                        { title: 'Date', dataIndex: 'trade_date', width: 100, render: (value) => dayjs(value).format('DD MMM YYYY') },
                        { title: 'Activity', key: 'activity', render: (_, row) => (
                            <div>
                                <Text strong>{row.type}</Text>
                                <div><Text type="secondary" style={{ fontSize: 12 }}>{row.symbol}</Text></div>
                            </div>
                        ) },
                        { title: 'Quantity', dataIndex: 'quantity', align: 'right' },
                        { title: 'Price', dataIndex: 'price', align: 'right', render: (value) => formatInr(value) },
                    ]}
                    dataSource={[...state.transactions].sort((a, b) => String(b.trade_date).localeCompare(String(a.trade_date))).slice(0, 5)}
                />
            )}
        </Card>
    );
}

export default function DashboardPage({ onNavigate, assistantName = 'Quanty', assistantEnabled = true }) {
    const [holdingsState, setHoldingsState] = useState({
        loading: true,
        error: null,
        holdings: [],
        summary: { totalRealizedPnl: 0 },
    });
    const [activityState, setActivityState] = useState({ loading: true, error: null, transactions: [] });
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

    const loadActivity = useCallback(async () => {
        try {
            const data = await fetchTransactions();
            setActivityState({ loading: false, error: null, transactions: data.transactions ?? [] });
        } catch (err) {
            setActivityState({ loading: false, error: err.message, transactions: [] });
        }
    }, []);

    useEffect(() => {
        loadHoldings();
        loadAnalytics();
        loadIndices();
        loadActivity();
    }, [loadHoldings, loadAnalytics, loadIndices, loadActivity]);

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
        <div className="qs-content fade-in qs-dashboard">
            <header className="qs-dashboard-header">
                <div>
                    <Title level={2} className="qs-dashboard-title">
                        Dashboard
                    </Title>
                    <Text type="secondary">Your portfolio, market closes and AI news sentiment in one place</Text>
                </div>
                <Space wrap>
                    <EducationHelpButton onNavigate={onNavigate} lesson="market-basics" label="Dashboard guide" />
                    <div className="qs-dashboard-data-badge">
                        <span />
                        END-OF-DAY DATA
                    </div>
                </Space>
            </header>
            <div className="qs-dashboard-disclaimer">
                Prices use Upstox’s public daily closes. No live feed or simulated market data.
            </div>

            <section className="qs-dashboard-section">
                <div className="qs-dashboard-section-header">
                    <Title level={5}>Portfolio overview</Title>
                    <Text type="secondary">Personal holdings and recorded transactions</Text>
                </div>
                <PortfolioSection
                    holdingsState={holdingsState}
                    analytics={analytics}
                    refreshing={refreshing}
                    onRefreshPrices={handleRefreshPrices}
                    onRetry={() => { loadHoldings(); loadAnalytics(); }}
                />
            </section>

            <section className="qs-dashboard-section qs-dashboard-market-section">
                <div className="qs-dashboard-section-header">
                    <Title level={5}>Market overview</Title>
                    <Text type="secondary">Major indices · latest available close</Text>
                </div>
                <IndicesSection state={indicesState} onRetry={loadIndices} />
            </section>

            <div className="qs-dashboard-content-grid">
                <div className="qs-dashboard-primary">
                    <IndexChart indices={indicesState.data?.indices} />
                    <TopHoldings holdingsState={holdingsState} />
                </div>

                <aside className="qs-dashboard-rail">
                    {assistantEnabled ? <DashboardAssistantPanel assistantName={assistantName} onNavigate={onNavigate} /> : null}
                    <MarketInsights
                        indicesState={indicesState}
                        holdingsState={holdingsState}
                        onNavigate={onNavigate}
                    />
                    <RiskOverview analytics={analytics} onNavigate={onNavigate} />
                    <WatchlistSection holdingsState={holdingsState} onNavigate={onNavigate} />
                </aside>
            </div>

            <Card
                className="qs-news-card qs-dashboard-card qs-dashboard-news"
                id="dashboard-news-sentiment"
                title="News sentiment"
                extra={<span className="qs-news-card-meta">Google News · FinBERT</span>}
            >
                <Text type="secondary" className="qs-dashboard-news-intro">
                    Latest company headlines and model sentiment. Pick a symbol to refresh the analysis.
                </Text>
                <NewsSentimentPanel />
            </Card>

            <div className="qs-dashboard-activity">
                <RecentActivity state={activityState} onNavigate={onNavigate} />
            </div>

            <Text type="secondary" className="qs-dashboard-footnote">
                Educational information only. This is not investment advice. Prices: Upstox daily candles, end of day. News sentiment: Google News headlines scored by FinBERT (last 7 days).
            </Text>
        </div>
    );
}