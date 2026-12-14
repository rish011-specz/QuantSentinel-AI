// src/features/risk-manager/RiskManagerPage.jsx
// Risk Manager: real risk metrics, your own limits, drawdown, what-if stress tests and a position-size calculator.
// Everything comes from your holdings and end-of-day closes. No sample data. Educational only.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Empty,
    Form,
    InputNumber,
    Progress,
    Row,
    Skeleton,
    Space,
    Table,
    Tabs,
    Tag,
    Typography,
    theme,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import dayjs from 'dayjs';
import { fetchHoldings } from '../../services/portfolioApi';
import { fetchPortfolioAnalytics } from '../marketdata/dataApi';
import {
    DEFAULT_LIMITS,
    checkLimits,
    drawdownSeries,
    holdingValues,
    positionSize,
    stressScenarios,
} from './riskMath.js';
import EducationHelpButton from '../education/EducationHelpButton';
import './riskManager.css';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';
const LIMITS_KEY = 'qs_risk_limits_v1';

const STATUS = {
    ok: { color: 'green', label: 'Within limit' },
    exceeded: { color: 'red', label: 'Exceeded' },
    unavailable: { color: 'default', label: 'Cannot check' },
};

function formatInr(value) {
    if (value === null || value === undefined) return '—';
    return `${value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function loadLimits() {
    try {
        const saved = JSON.parse(localStorage.getItem(LIMITS_KEY));
        if (saved && typeof saved === 'object') {
            const limits = { ...DEFAULT_LIMITS };
            for (const key of Object.keys(DEFAULT_LIMITS)) {
                const value = Number(saved[key]);
                if (Number.isFinite(value) && value > 0 && value <= 100) limits[key] = value;
            }
            return limits;
        }
    } catch {
        // unreadable saved limits: fall back to the defaults
    }
    return { ...DEFAULT_LIMITS };
}

function saveLimits(limits) {
    try {
        localStorage.setItem(LIMITS_KEY, JSON.stringify(limits));
    } catch {
        // saving is a convenience only
    }
}

function MetricCard({ name, meaning, metric, fallbackReason, show }) {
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
                    {available ? shown.caption : metric?.reason ?? fallbackReason}
                </Text>
            </div>
        </Card>
    );
}

function Stat({ title, value, color, caption }) {
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 11 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

function PositionSizer({ portfolioValue }) {
    const [form] = Form.useForm();
    const values = Form.useWatch([], form);

    const ready =
        values && [values.capital, values.riskPercent, values.entry, values.stop].every((value) => typeof value === 'number');
    const result = ready
        ? positionSize({
            capital: values.capital,
            riskPercent: values.riskPercent,
            entry: values.entry,
            stop: values.stop,
            target: typeof values.target === 'number' ? values.target : null,
        })
        : null;

    return (
        <Row gutter={[16, 16]}>
            <Col xs={24} lg={10}>
                <Card size="small" title="Position size calculator (buy trades)">
                    <Form form={form} layout="vertical" initialValues={{ riskPercent: 1 }}>
                        <Form.Item name="capital" label="Trading capital (₹)">
                            <InputNumber style={{ width: '100%' }} min={0} prefix="₹" />
                        </Form.Item>
                        {portfolioValue ? (
                            <Button
                                size="small"
                                style={{ marginBottom: 16 }}
                                onClick={() => form.setFieldsValue({ capital: Math.round(portfolioValue * 100) / 100 })}
                            >
                                Use my portfolio value ({formatInr(portfolioValue)})
                            </Button>
                        ) : null}
                        <Form.Item name="riskPercent" label="Risk per trade (% of capital)" extra="Many traders risk 1 to 2%. Choose your own.">
                            <InputNumber style={{ width: '100%' }} min={0} max={100} suffix="%" />
                        </Form.Item>
                        <Form.Item name="entry" label="Entry price (₹)">
                            <InputNumber style={{ width: '100%' }} min={0} prefix="₹" />
                        </Form.Item>
                        <Form.Item name="stop" label="Stop-loss price (₹)">
                            <InputNumber style={{ width: '100%' }} min={0} prefix="₹" />
                        </Form.Item>
                        <Form.Item name="target" label="Target price (₹, optional)">
                            <InputNumber style={{ width: '100%' }} min={0} prefix="₹" />
                        </Form.Item>
                    </Form>
                </Card>
            </Col>
            <Col xs={24} lg={14}>
                <Card size="small" title="Result">
                    {!result ? (
                        <Empty description="Fill in capital, risk %, entry and stop-loss to see how many shares fit your risk." />
                    ) : !result.valid ? (
                        <Alert type="error" showIcon message="Check your inputs" description={result.errors.join(' ')} />
                    ) : (
                        <>
                            {result.quantity === 0 ? (
                                <Alert
                                    type="warning"
                                    showIcon
                                    style={{ marginBottom: 12 }}
                                    message="Your risk amount is too small for even one share at this stop distance."
                                />
                            ) : null}
                            {result.limitedByCapital ? (
                                <Alert
                                    type="warning"
                                    showIcon
                                    style={{ marginBottom: 12 }}
                                    message="Limited by your capital."
                                    description="The risk rule allowed more shares than you can afford, so the size is capped at what your capital can buy."
                                />
                            ) : null}
                            <Row gutter={[12, 12]}>
                                <Col xs={12} md={8}>
                                    <Stat title="Shares to buy" value={result.quantity.toLocaleString('en-IN')} />
                                </Col>
                                <Col xs={12} md={8}>
                                    <Stat
                                        title="Position value"
                                        value={formatInr(result.positionValue)}
                                        caption={`${result.positionPercent}% of your capital`}
                                    />
                                </Col>
                                <Col xs={12} md={8}>
                                    <Stat
                                        title="Loss if the stop is hit"
                                        value={formatInr(-result.maxLoss)}
                                        color={RED}
                                        caption={`${result.maxLossPercent}% of your capital`}
                                    />
                                </Col>
                                <Col xs={12} md={8}>
                                    <Stat title="Risk per share" value={formatInr(result.riskPerShare)} />
                                </Col>
                                {result.rewardRisk !== null ? (
                                    <>
                                        <Col xs={12} md={8}>
                                            <Stat title="Reward : risk" value={`${result.rewardRisk} : 1`} />
                                        </Col>
                                        <Col xs={12} md={8}>
                                            <Stat title="Gain if the target is hit" value={formatInr(result.potentialGain)} color={GREEN} />
                                        </Col>
                                    </>
                                ) : null}
                            </Row>
                        </>
                    )}
                    <Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 12 }}>
                        A simple calculation for buy trades. It ignores brokerage, taxes and slippage. A price can gap past your stop,
                        so a real loss can be larger. Educational information only, not investment advice.
                    </Text>
                </Card>
            </Col>
        </Row>
    );
}

export default function RiskManagerPage({ onNavigate }) {
    const { token } = theme.useToken();
    const [holdingsState, setHoldingsState] = useState({ loading: true, error: null, holdings: [] });
    const [analytics, setAnalytics] = useState({ loading: true, error: null, data: null });
    const [limits, setLimits] = useState(loadLimits);

    const load = useCallback(() => {
        setHoldingsState({ loading: true, error: null, holdings: [] });
        setAnalytics({ loading: true, error: null, data: null });
        fetchHoldings()
            .then((data) => setHoldingsState({ loading: false, error: null, holdings: data.holdings }))
            .catch((err) => setHoldingsState({ loading: false, error: err.message, holdings: [] }));
        fetchPortfolioAnalytics()
            .then((data) => setAnalytics({ loading: false, error: null, data }))
            .catch((err) => setAnalytics({ loading: false, error: err.message, data: null }));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const updateLimit = (key, value) => {
        if (typeof value !== 'number' || !(value > 0) || value > 100) return;
        setLimits((previous) => {
            const next = { ...previous, [key]: value };
            saveLimits(next);
            return next;
        });
    };

    const { basis, values } = useMemo(() => holdingValues(holdingsState.holdings), [holdingsState.holdings]);
    const total = useMemo(() => values.reduce((sum, item) => sum + item.value, 0), [values]);
    const risk = analytics.data?.risk ?? null;
    const limitRows = useMemo(() => checkLimits({ limits, values, risk }), [limits, values, risk]);
    const stress = useMemo(
        () => stressScenarios({ values, beta: risk && risk.available ? risk.beta : null }),
        [values, risk]
    );
    const ddData = useMemo(
        () => (analytics.data?.series?.available ? drawdownSeries(analytics.data.series.points) : null),
        [analytics.data]
    );

    const fallbackReason = analytics.loading
        ? 'Loading portfolio risk analytics…'
        : analytics.error ?? analytics.data?.reason ?? risk?.reason ?? 'Needs price history for your holdings.';
    const priceBased = (metric) => (risk && risk.available ? risk[metric] : undefined);
    const portfolioValue = basis === 'current value' ? total : null;
    const axisTick = { fill: token.colorTextSecondary, fontSize: 12 };

    const limitColumns = [
        { title: 'Rule', dataIndex: 'label' },
        { title: 'Your limit', dataIndex: 'limit', align: 'right', render: (value, row) => `${value}${row.unit}` },
        {
            title: 'Actual',
            dataIndex: 'actual',
            align: 'right',
            render: (value, row) => (value === null ? '—' : `${value}${row.unit}`),
        },
        {
            title: 'Status',
            dataIndex: 'status',
            render: (status) => <Tag color={STATUS[status].color}>{STATUS[status].label}</Tag>,
        },
        { title: 'Details', dataIndex: 'detail' },
    ];

    const scenarioColumns = [
        { title: 'Scenario', dataIndex: 'label' },
        {
            title: 'Change in portfolio value',
            dataIndex: 'change',
            align: 'right',
            render: (value) => <span style={{ color: RED }}>{formatInr(value)}</span>,
        },
        {
            title: '% of portfolio',
            dataIndex: 'changePercent',
            align: 'right',
            render: (value) => `${value}%`,
        },
    ];

    const noHoldings = !holdingsState.loading && !holdingsState.error && holdingsState.holdings.length === 0;
    const exposureRows = total > 0
        ? values
            .map((item) => ({ ...item, percent: (item.value / total) * 100 }))
            .sort((a, b) => b.value - a.value)
        : [];
    const largestHolding = exposureRows[0] ?? null;
    const exceededLimits = limitRows.filter((row) => row.status === 'exceeded');
    const unavailableLimits = limitRows.filter((row) => row.status === 'unavailable');
    const riskAssessment = analytics.loading
        ? { label: 'Loading risk data', color: token.colorPrimary, caption: 'Refreshing portfolio analytics.' }
        : noHoldings
            ? { label: 'Not assessed', color: token.colorTextSecondary, caption: 'No portfolio holdings are available.' }
            : exceededLimits.length > 0
                ? {
                    label: `${exceededLimits.length} limit${exceededLimits.length === 1 ? '' : 's'} exceeded`,
                    color: RED,
                    caption: unavailableLimits.length > 0
                        ? `Compared with your configured thresholds; ${unavailableLimits.length} other check${unavailableLimits.length === 1 ? '' : 's'} unavailable.`
                        : 'Compared with your configured thresholds.',
                }
                : unavailableLimits.length > 0
                    ? { label: 'Partial assessment', color: token.colorWarning, caption: `${unavailableLimits.length} check${unavailableLimits.length === 1 ? '' : 's'} could not be evaluated.` }
                    : { label: 'Within configured limits', color: GREEN, caption: 'All configured checks could be evaluated.' };
    const contributionData = risk?.contributions;
    const contributionItems = contributionData?.available && Array.isArray(contributionData.items)
        ? contributionData.items
            .map((item) => ({ ...item, percent: Number(item.percent) }))
            .filter((item) => Number.isFinite(item.percent))
            .sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent))
        : [];

    const overviewTab = (
        <div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message={`Weights use your holdings' ${basis}.`}
                description={
                    basis === 'current value'
                        ? 'Every holding has a price (last close or manual).'
                        : 'Some holdings have no price yet. Press Refresh prices on the Portfolio page to see weights by current value.'
                }
            />

            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                <Col xs={24} lg={12}>
                    <Card size="small" className="qs-risk-panel" title="Portfolio exposure by holding" extra={<Tag>{basis}</Tag>}>
                        {exposureRows.length === 0 ? (
                            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No valued holdings are available for an exposure breakdown." />
                        ) : (
                            <div className="qs-risk-exposure-list">
                                {exposureRows.map((item) => {
                                    const overLimit = item.percent > limits.maxStockPercent;
                                    return (
                                        <div className="qs-risk-exposure-row" key={`${item.exchange}:${item.symbol}`}>
                                            <div className="qs-risk-exposure-heading">
                                                <div>
                                                    <Text strong>{item.symbol}</Text>
                                                    <Text type="secondary" className="qs-risk-exposure-sector">{item.sector}</Text>
                                                </div>
                                                <div className="qs-risk-exposure-value">
                                                    <Text strong>{item.percent.toFixed(2)}%</Text>
                                                    <Text type="secondary">{formatInr(item.value)}</Text>
                                                </div>
                                            </div>
                                            <Progress
                                                percent={Math.max(0, Math.min(100, item.percent))}
                                                showInfo={false}
                                                strokeColor={overLimit ? RED : token.colorPrimary}
                                                trailColor={token.colorFillTertiary}
                                                size="small"
                                            />
                                            {overLimit ? <Tag color="red">Above {limits.maxStockPercent}% single-stock limit</Tag> : null}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        <Text type="secondary" className="qs-risk-panel-footnote">
                            Percentages use the selected {basis} basis; they are exposure weights, not a forecast of loss.
                        </Text>
                    </Card>
                </Col>
                <Col xs={24} lg={12}>
                    <Card size="small" className="qs-risk-panel" title="Risk contribution by holding">
                        {contributionItems.length > 0 ? (
                            <>
                                <Text type="secondary" className="qs-risk-panel-intro">
                                    Share of total portfolio variance from the available aligned daily-return history ({contributionData.observations} observations).
                                </Text>
                                <div className="qs-risk-contribution-list">
                                    {contributionItems.map((item) => (
                                        <div className="qs-risk-contribution-row" key={item.id}>
                                            <Text strong>{item.symbol || 'Holding'}</Text>
                                            <Tag color={item.percent < 0 ? 'blue' : 'purple'}>
                                                {item.percent > 0 ? '+' : ''}{item.percent.toFixed(2)}%
                                            </Tag>
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <Alert
                                type="info"
                                showIcon
                                message="Stock-level risk contribution is unavailable"
                                description={contributionData?.reason ?? (!risk?.available ? risk?.reason : null) ?? fallbackReason}
                            />
                        )}
                        <Text type="secondary" className="qs-risk-panel-footnote">
                            Risk contribution is distinct from portfolio exposure and is shown only when the API can calculate it.
                        </Text>
                    </Card>
                </Col>
            </Row>

            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Portfolio volatility"
                        meaning="How much your portfolio's value tends to swing from day to day, as a yearly figure."
                        metric={priceBased('volatility')}
                        fallbackReason={fallbackReason}
                        show={(m) => ({ value: `${m.annualPercent}%`, caption: `Annualised from ${risk.observations} daily returns.` })}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Maximum drawdown"
                        meaning="The biggest fall from a peak to a later low point."
                        metric={priceBased('maxDrawdown')}
                        fallbackReason={fallbackReason}
                        show={(m) => ({
                            value: `${m.percent}%`,
                            caption: `From ${dayjs(m.peakDate).format('DD MMM YYYY')} to ${dayjs(m.troughDate).format('DD MMM YYYY')}.`,
                        })}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Sharpe ratio"
                        meaning="Return earned per unit of risk. It depends on the risk-free rate assumed."
                        metric={priceBased('sharpe')}
                        fallbackReason={fallbackReason}
                        show={(m) => ({ value: String(m.value), caption: `Assumes a ${m.assumedRiskFreePercent}% yearly risk-free rate.` })}
                    />
                </Col>
                <Col xs={24} md={12}>
                    <MetricCard
                        name="Beta vs NIFTY 50"
                        meaning="How strongly your portfolio moves with the NIFTY 50. Around 1 moves with it, above 1 moves more."
                        metric={priceBased('beta')}
                        fallbackReason={fallbackReason}
                        show={(m) => ({ value: String(m.value), caption: `Based on ${m.observations} days that overlap with NIFTY 50.` })}
                    />
                </Col>
            </Row>

            <Card size="small" title="Your risk limits">
                <Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
                    These start at common rules of thumb. Change them to your own. They are saved in this browser.
                </Text>
                <Row gutter={[16, 12]} style={{ marginBottom: 16 }}>
                    {[
                        ['maxStockPercent', 'Max single stock'],
                        ['maxSectorPercent', 'Max single sector'],
                        ['maxDrawdownPercent', 'Max drawdown'],
                        ['maxVolatilityPercent', 'Max yearly volatility'],
                    ].map(([key, label]) => (
                        <Col xs={12} md={6} key={key}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                {label}
                            </Text>
                            <InputNumber
                                style={{ width: '100%' }}
                                min={1}
                                max={100}
                                value={limits[key]}
                                suffix="%"
                                onChange={(value) => updateLimit(key, value)}
                            />
                        </Col>
                    ))}
                </Row>
                <Table rowKey="id" size="small" columns={limitColumns} dataSource={limitRows} pagination={false} scroll={{ x: 700 }} />
            </Card>
        </div>
    );

    const drawdownTab = ddData ? (
        <Card size="small" title="Drawdown: fall from your portfolio's previous peak">
            <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
                0% means your portfolio was at a new high. The dashed line is your drawdown limit. Based on end-of-day closes and
                your recorded transactions.
            </Text>
            <div style={{ width: '100%', height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={ddData} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                        <XAxis
                            dataKey="date"
                            tickFormatter={(value) => dayjs(value).format('DD MMM')}
                            tick={axisTick}
                            stroke={token.colorBorderSecondary}
                            minTickGap={30}
                        />
                        <YAxis
                            domain={[(dataMin) => Math.floor(Math.min(dataMin, -limits.maxDrawdownPercent) - 1), 0]}
                            tickFormatter={(value) => `${value}%`}
                            tick={axisTick}
                            stroke={token.colorBorderSecondary}
                            width={55}
                        />
                        <Tooltip
                            labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')}
                            formatter={(value) => [`${value}%`, 'Drawdown']}
                            contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: 8 }}
                            itemStyle={{ color: token.colorText }}
                            labelStyle={{ color: token.colorText }}
                        />
                        <ReferenceLine
                            y={-limits.maxDrawdownPercent}
                            stroke={RED}
                            strokeDasharray="4 4"
                            label={{ value: 'Your limit', fill: RED, fontSize: 11, position: 'insideBottomRight' }}
                        />
                        <Area type="monotone" dataKey="drawdown" stroke={RED} fill={RED} fillOpacity={0.15} strokeWidth={2} dot={false} />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </Card>
    ) : (
        <Alert
            type="info"
            showIcon
            message="The drawdown chart is not available yet"
            description={analytics.error ?? analytics.data?.series?.reason ?? analytics.data?.reason ?? 'It needs your transactions and price history.'}
        />
    );

    const stressTab =
        stress.scenarios.length === 0 ? (
            <Card>
                <Empty description="No holdings with a value yet, so there is nothing to stress-test." />
            </Card>
        ) : (
            <div>
                <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="These are what-if calculations, not predictions."
                    description={`Based on a portfolio value of ${formatInr(stress.total)} (${basis}). Real losses can be smaller or larger.`}
                />
                <Card size="small">
                    <Table rowKey="id" size="small" columns={scenarioColumns} dataSource={stress.scenarios} pagination={false} scroll={{ x: 500 }} />
                    {!(risk && risk.available && risk.beta?.available) ? (
                        <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                            The NIFTY 50 scenarios are not shown because beta is unavailable: {risk?.beta?.reason ?? fallbackReason}
                        </Text>
                    ) : (
                        <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                            NIFTY scenarios assume your beta stays the same, which it may not.
                        </Text>
                    )}
                </Card>
            </div>
        );

    let content;
    if (holdingsState.error) {
        content = (
            <Alert
                type="error"
                showIcon
                message="Could not load your portfolio"
                description={holdingsState.error}
                action={
                    <Button size="small" onClick={load}>
                        Retry
                    </Button>
                }
            />
        );
    } else if (holdingsState.loading && holdingsState.holdings.length === 0) {
        content = (
            <Card>
                <Skeleton active paragraph={{ rows: 8 }} />
            </Card>
        );
    } else {
        content = (
            <Tabs
                defaultActiveKey="overview"
                items={[
                    { key: 'overview', label: 'Overview and limits', children: noHoldings ? <Card><Empty description="Your portfolio is empty. Record an investment on the Portfolio page, then your risk shows here." /></Card> : overviewTab },
                    { key: 'drawdown', label: 'Drawdown', children: noHoldings ? <Card><Empty description="No holdings yet." /></Card> : drawdownTab },
                    { key: 'stress', label: 'Stress test', children: stressTab },
                    { key: 'size', label: 'Position size', children: <PositionSizer portfolioValue={portfolioValue} /> },
                ]}
            />
        );
    }

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <Title level={3} style={{ margin: 0 }}>
                    Risk Analysis
                </Title>
                <Space wrap>
                    <EducationHelpButton onNavigate={onNavigate} lesson="risk" label="Understanding risk metrics" />
                    <Button icon={<ReloadOutlined />} onClick={load} loading={holdingsState.loading || analytics.loading}>
                        Refresh
                    </Button>
                </Space>
            </div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Risk is calculated from your real holdings and end-of-day closes. Nothing is simulated."
                description="Past behaviour is not a forecast. Educational information only, not investment advice."
            />
            {analytics.error ? (
                <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Portfolio risk analytics could not be loaded"
                    description={analytics.error}
                    action={<Button size="small" onClick={load}>Retry</Button>}
                />
            ) : null}
            {!holdingsState.loading && !holdingsState.error ? (
                <Row gutter={[12, 12]} className="qs-risk-summary">
                    <Col xs={24} md={8}>
                        <Stat
                            title="Portfolio exposure basis"
                            value={total > 0 ? formatInr(total) : '—'}
                            caption={values.length ? `${basis} · ${values.length} holding${values.length === 1 ? '' : 's'}` : 'No valued holdings'}
                        />
                    </Col>
                    <Col xs={24} md={8}>
                        <Stat
                            title="Largest holding"
                            value={largestHolding?.symbol ?? '—'}
                            color={largestHolding && largestHolding.percent > limits.maxStockPercent ? RED : undefined}
                            caption={largestHolding ? `${largestHolding.percent.toFixed(2)}% of ${basis}` : 'Exposure weights unavailable'}
                        />
                    </Col>
                    <Col xs={24} md={8}>
                        <Stat
                            title="Configured-limit assessment"
                            value={riskAssessment.label}
                            color={riskAssessment.color}
                            caption={riskAssessment.caption}
                        />
                    </Col>
                </Row>
            ) : null}
            {content}
        </div>
    );
}