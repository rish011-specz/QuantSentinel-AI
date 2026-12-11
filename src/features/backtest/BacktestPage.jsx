// src/features/backtest/BacktestPage.jsx
// Backtest V2 dashboard. It reads the generated results through /api/backtest-v2 and shows only what is stored.
// A missing value is shown as an em dash and explained. Nothing is estimated, simulated or hardcoded.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Collapse,
    Descriptions,
    Empty,
    Row,
    Segmented,
    Select,
    Skeleton,
    Space,
    Table,
    Tabs,
    Tag,
    Typography,
    theme,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip as ChartTooltip,
    XAxis,
    YAxis,
} from 'recharts';
import dayjs from 'dayjs';
import { fetchBacktest, fetchSeries } from './backtestApi';
import {
    GREEN,
    RED,
    beatCount,
    compareStrategyRows,
    drawdownRows,
    equityRows,
    isNumber,
    num,
    pValue,
    pct,
    ppDiff,
    profitFactor,
    ratio,
    stockDifferences,
    stockSymbols,
    tone,
} from './backtestMath.js';

const { Title, Text, Paragraph } = Typography;

const COLORS = ['#1677ff', '#00c853', '#fa8c16', '#722ed1', '#13c2c2', '#eb2f96'];
const BH_COLOR = '#8c8c8c';

const PERIODS = [
    { value: 'test', label: 'Test (out of sample)' },
    { value: 'val', label: 'Validation' },
    { value: 'train', label: 'Train' },
];
const PERIOD_ORDER = ['train', 'val', 'test'];
const PERIOD_LABEL = { train: 'Train', val: 'Validation', test: 'Test' };

const METRICS = {
    return: { label: 'Avg return', key: 'avgReturn', bhKey: 'avgBHReturn', scale: 100, unit: '%' },
    sharpe: { label: 'Avg Sharpe', key: 'avgSharpe', bhKey: 'avgBHSharpe', scale: 1, unit: '' },
    drawdown: { label: 'Avg max drawdown', key: 'avgMaxDD', bhKey: 'avgBHMaxDD', scale: 100, unit: '%' },
    winRate: { label: 'Win rate', key: 'winRate', bhKey: null, scale: 100, unit: '%' },
};

const money = (value) => (isNumber(value) ? `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—');
const round2 = (value) => Math.round(value * 100) / 100;
const pointsText = (value) => (value === null ? '—' : `${value > 0 ? '+' : ''}${(value * 100).toFixed(1)} pp`);

function chartStyle(token) {
    return {
        axisTick: { fill: token.colorTextSecondary, fontSize: 12 },
        grid: token.colorBorderSecondary,
        tooltip: {
            contentStyle: { background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: 8 },
            itemStyle: { color: token.colorText },
            labelStyle: { color: token.colorText },
        },
    };
}

function periodDescription(meta, period) {
    const cuts = meta?.cuts;
    if (!cuts) return null;
    if (period === 'train') return `up to ${cuts.valStart}`;
    if (period === 'val') return `${cuts.valStart} to ${cuts.testStart}`;
    return `from ${cuts.testStart}${meta.dataTo ? ` to ${meta.dataTo}` : ''}`;
}

function Kpi({ title, value, caption, color }) {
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

// Loads one equity series only when the results server says it exists.
function useSeriesDetail(seriesInfo, strategyId, period, symbol) {
    const [state, setState] = useState({ status: 'idle', data: null, error: null });
    const listed = Boolean(
        seriesInfo?.available &&
        strategyId &&
        symbol &&
        Object.hasOwn(seriesInfo.index ?? {}, strategyId) &&
        seriesInfo.index[strategyId][period]?.includes(symbol)
    );

    useEffect(() => {
        if (!listed) {
            setState({ status: 'idle', data: null, error: null });
            return undefined;
        }
        let cancelled = false;
        setState({ status: 'loading', data: null, error: null });
        fetchSeries(strategyId, period, symbol)
            .then((data) => {
                if (!cancelled) setState({ status: 'ready', data, error: null });
            })
            .catch((err) => {
                if (!cancelled) setState({ status: 'error', data: null, error: err.message });
            });
        return () => {
            cancelled = true;
        };
    }, [listed, strategyId, period, symbol]);

    return { listed, ...state };
}

function OverviewTab({ strategies, strategy, period, selectedId, token }) {
    const [metricKey, setMetricKey] = useState('return');
    const style = chartStyle(token);
    const aggregateOf = (s) => s.aggregate?.[period] ?? null;
    const a = strategy ? aggregateOf(strategy) : null;

    const rows = strategies.map((s) => ({ key: s.id, id: s.id, name: s.name, a: aggregateOf(s) }));
    const col = (title, render, extra = {}) => ({
        title,
        align: 'right',
        render: (_, row) => (row.a ? render(row.a) : '—'),
        ...extra,
    });

    const columns = [
        {
            title: 'Strategy',
            key: 'name',
            fixed: 'left',
            render: (_, row) => (
                <Space size={6} wrap>
                    <Text strong>{row.name}</Text>
                    {row.id === selectedId ? <Tag color="blue">Chosen by validation</Tag> : null}
                </Space>
            ),
        },
        col('Avg return', (x) => <span style={{ color: tone(x.avgReturn) }}>{pct(x.avgReturn, 1, true)}</span>),
        col('Buy and hold', (x) => pct(x.avgBHReturn, 1, true)),
        col('Difference', (x) => {
            const d = ppDiff(x.avgReturn, x.avgBHReturn);
            return <span style={{ color: tone(d) }}>{pointsText(d)}</span>;
        }),
        col('CAGR', (x) => pct(x.avgCagr, 1, true)),
        col('Sharpe (buy and hold)', (x) => (
            <>
                {num(x.avgSharpe)} <Text type="secondary">({num(x.avgBHSharpe)})</Text>
            </>
        )),
        col('Sortino', (x) => num(x.avgSortino)),
        col('Max drawdown (buy and hold)', (x) => (
            <>
                {pct(x.avgMaxDD, 1)} <Text type="secondary">({pct(x.avgBHMaxDD, 1)})</Text>
            </>
        )),
        col('Win rate', (x) => pct(x.winRate, 1)),
        col('Profit factor', (x) => profitFactor(x.profitFactor)),
        col('Trades', (x) => (isNumber(x.trades) ? x.trades.toLocaleString('en-IN') : '—')),
        col('Avg hold (days)', (x) => num(x.avgHoldDays, 1)),
        col('Beat buy and hold: return', (x) => ratio(x.beatReturn, x.stocks)),
        col('Beat buy and hold: Sharpe', (x) => ratio(x.beatSharpe, x.stocks)),
        col('Lower drawdown', (x) => ratio(x.lowerDrawdown, x.stocks)),
        col('p-value (return)', (x) => pValue(x.pReturn)),
        col('p-value (Sharpe)', (x) => pValue(x.pSharpe)),
    ];

    const returnRows = strategies
        .map((s) => {
            const x = aggregateOf(s);
            return {
                name: s.name,
                strategy: isNumber(x?.avgReturn) ? round2(x.avgReturn * 100) : null,
                buyAndHold: isNumber(x?.avgBHReturn) ? round2(x.avgBHReturn * 100) : null,
            };
        })
        .filter((row) => row.strategy !== null);

    const metric = METRICS[metricKey];
    const periodRows = PERIOD_ORDER.map((p) => {
        const row = { period: PERIOD_LABEL[p] };
        strategies.forEach((s, i) => {
            const value = s.aggregate?.[p]?.[metric.key];
            row[`s${i}`] = isNumber(value) ? round2(value * metric.scale) : null;
        });
        if (metric.bhKey) {
            const first = strategies.map((s) => s.aggregate?.[p]?.[metric.bhKey]).find(isNumber);
            row.bh = first === undefined ? null : round2(first * metric.scale);
        }
        return row;
    });

    return (
        <div>
            {a ? (
                <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                    <Col xs={12} md={8} xl={4}>
                        <Kpi title="Avg return" value={pct(a.avgReturn, 1, true)} color={tone(a.avgReturn)} caption={`Buy and hold: ${pct(a.avgBHReturn, 1, true)}`} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Kpi title="Avg Sharpe" value={num(a.avgSharpe)} caption={`Buy and hold: ${num(a.avgBHSharpe)}`} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Kpi title="Avg max drawdown" value={pct(a.avgMaxDD, 1)} caption={`Buy and hold: ${pct(a.avgBHMaxDD, 1)}`} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Kpi title="Win rate" value={pct(a.winRate, 1)} caption={isNumber(a.trades) ? `${a.trades.toLocaleString('en-IN')} trades` : undefined} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Kpi title="Profit factor" value={profitFactor(a.profitFactor)} caption={`Avg win ${pct(a.avgWin, 1, true)}, avg loss ${pct(a.avgLoss, 1)}`} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Kpi title="Beat buy and hold" value={ratio(a.beatReturn, a.stocks)} caption="stocks, by total return" />
                    </Col>
                </Row>
            ) : null}

            <Card size="small" title="All strategies, averaged across stocks" style={{ marginBottom: 16 }}>
                <Table rowKey="key" size="small" columns={columns} dataSource={rows} pagination={false} scroll={{ x: 1900 }} />
                <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                    Every figure is an average over the stocks in the run. "Difference" is in percentage points. Values in brackets
                    are buy and hold on the same stocks and dates. The p-values are shown exactly as stored in backtest-v2.json (see
                    the report for how they were computed).
                </Text>
            </Card>

            <Row gutter={[16, 16]}>
                <Col xs={24} xl={12}>
                    <Card size="small" title="Average return: strategy vs buy and hold">
                        {returnRows.length === 0 ? (
                            <Empty description="No return figures are stored for this period." />
                        ) : (
                            <div style={{ width: '100%', height: 300 }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={returnRows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                        <XAxis dataKey="name" interval={0} angle={-15} textAnchor="end" height={60} tick={style.axisTick} stroke={style.grid} />
                                        <YAxis tickFormatter={(value) => `${value}%`} tick={style.axisTick} stroke={style.grid} width={55} />
                                        <ChartTooltip {...style.tooltip} formatter={(value, name) => [`${value}%`, name]} />
                                        <Legend />
                                        <ReferenceLine y={0} stroke={token.colorTextSecondary} />
                                        <Bar dataKey="strategy" name="Strategy" fill={COLORS[0]} />
                                        <Bar dataKey="buyAndHold" name="Buy and hold" fill={BH_COLOR} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                    </Card>
                </Col>
                <Col xs={24} xl={12}>
                    <Card
                        size="small"
                        title="Train, validation and test"
                        extra={
                            <Segmented
                                size="small"
                                value={metricKey}
                                onChange={setMetricKey}
                                options={Object.entries(METRICS).map(([value, m]) => ({ value, label: m.label }))}
                            />
                        }
                    >
                        <div style={{ width: '100%', height: 300 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={periodRows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                    <XAxis dataKey="period" tick={style.axisTick} stroke={style.grid} />
                                    <YAxis tickFormatter={(value) => `${value}${metric.unit}`} tick={style.axisTick} stroke={style.grid} width={55} />
                                    <ChartTooltip {...style.tooltip} formatter={(value, name) => [`${value}${metric.unit}`, name]} />
                                    <Legend />
                                    <ReferenceLine y={0} stroke={token.colorTextSecondary} strokeDasharray="4 4" />
                                    {strategies.map((s, i) => (
                                        <Line key={s.id} type="monotone" dataKey={`s${i}`} name={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot connectNulls={false} />
                                    ))}
                                    {metric.bhKey ? <Line type="monotone" dataKey="bh" name="Buy and hold" stroke={BH_COLOR} strokeDasharray="5 5" strokeWidth={2} dot /> : null}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                        <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                            A strategy that looks good on train and weaker on test has fitted the past. Compare the lines to the dashed buy and hold line.
                        </Text>
                    </Card>
                </Col>
            </Row>
        </div>
    );
}

function ByStockTab({ strategies, strategy, period, symbol, setSymbol, token }) {
    const style = chartStyle(token);

    const perStockEntry = (s) => (Array.isArray(s.perStock?.[period]) ? s.perStock[period].find((e) => e.symbol === symbol) : undefined);
    const buyAndHold = strategies.map(perStockEntry).find(Boolean)?.buyAndHold ?? null;
    const acrossRows = [
        ...strategies.map((s) => ({ key: s.id, name: s.name, m: perStockEntry(s)?.strategy ?? null })),
        { key: 'bh', name: 'Buy and hold', m: buyAndHold, isBH: true },
    ];
    const mcol = (title, render, extra = {}) => ({
        title,
        align: 'right',
        render: (_, row) => (row.m ? render(row.m, row) : '—'),
        ...extra,
    });
    const acrossColumns = [
        { title: 'Strategy', key: 'name', fixed: 'left', render: (_, row) => <Text strong={row.isBH}>{row.name}</Text> },
        mcol('Period', (m) => `${m.from ?? '—'} to ${m.to ?? '—'}`, { align: 'left' }),
        mcol('Total return', (m) => <span style={{ color: tone(m.totalReturn) }}>{pct(m.totalReturn, 1, true)}</span>),
        mcol('CAGR', (m) => pct(m.cagr, 1, true)),
        mcol('Sharpe', (m) => num(m.sharpe)),
        mcol('Sortino', (m) => num(m.sortino)),
        mcol('Max drawdown', (m) => pct(m.maxDrawdown, 1)),
        mcol('Win rate', (m, row) => (row.isBH ? 'n/a' : pct(m.winRate, 1))),
        mcol('Profit factor', (m, row) => (row.isBH ? 'n/a' : profitFactor(m.profitFactor))),
        mcol('Trades', (m, row) => (row.isBH ? '1 (held)' : isNumber(m.tradeCount) ? m.tradeCount : '—')),
        mcol('Avg hold (days)', (m, row) => (row.isBH ? '—' : num(m.avgHoldDays, 1))),
        mcol('Avg win', (m, row) => (row.isBH ? '—' : pct(m.avgWin, 1, true))),
        mcol('Avg loss', (m, row) => (row.isBH ? '—' : pct(m.avgLoss, 1))),
        mcol('Exposure', (m) => pct(m.exposure, 0)),
    ];

    const entries = Array.isArray(strategy?.perStock?.[period]) ? strategy.perStock[period] : [];
    const differences = stockDifferences(entries);
    const counts = beatCount(differences);
    const stockRows = entries.map((e) => ({
        key: e.symbol,
        symbol: e.symbol,
        s: e.strategy ?? null,
        b: e.buyAndHold ?? null,
        diff: ppDiff(e.strategy?.totalReturn, e.buyAndHold?.totalReturn),
    }));
    const num2 = (title, pick, render) => ({
        title,
        align: 'right',
        render: (_, row) => (pick(row) === undefined || pick(row) === null ? '—' : render(pick(row))),
    });
    const stockColumns = [
        { title: 'Stock', dataIndex: 'symbol', fixed: 'left', render: (value) => <Text strong>{value}</Text>, sorter: (a, b) => a.symbol.localeCompare(b.symbol) },
        {
            title: 'Strategy return',
            align: 'right',
            sorter: (a, b) => (a.s?.totalReturn ?? -Infinity) - (b.s?.totalReturn ?? -Infinity),
            render: (_, row) => <span style={{ color: tone(row.s?.totalReturn) }}>{pct(row.s?.totalReturn, 1, true)}</span>,
        },
        num2('Buy and hold return', (row) => row.b?.totalReturn, (v) => pct(v, 1, true)),
        {
            title: 'Difference',
            align: 'right',
            sorter: (a, b) => (a.diff ?? -Infinity) - (b.diff ?? -Infinity),
            render: (_, row) => <span style={{ color: tone(row.diff) }}>{pointsText(row.diff)}</span>,
        },
        num2('Sharpe', (row) => row.s?.sharpe, (v) => num(v)),
        num2('Buy and hold Sharpe', (row) => row.b?.sharpe, (v) => num(v)),
        num2('Max drawdown', (row) => row.s?.maxDrawdown, (v) => pct(v, 1)),
        num2('Buy and hold drawdown', (row) => row.b?.maxDrawdown, (v) => pct(v, 1)),
        num2('Trades', (row) => row.s?.tradeCount, (v) => v),
        {
            title: 'Result',
            render: (_, row) =>
                row.diff === null ? '—' : row.diff > 0 ? <Tag color="green">Beat</Tag> : <Tag color="red">Behind</Tag>,
        },
    ];

    const chartRows = differences.map((row) => ({ symbol: row.symbol, difference: round2(row.difference * 100) }));

    return (
        <div>
            <Card size="small" title={`${symbol ?? 'Stock'}: every strategy vs buy and hold (${PERIOD_LABEL[period]})`} style={{ marginBottom: 16 }}>
                {symbol ? (
                    <Table rowKey="key" size="small" columns={acrossColumns} dataSource={acrossRows} pagination={false} scroll={{ x: 1500 }} />
                ) : (
                    <Empty description="Choose a stock above." />
                )}
            </Card>

            <Card size="small" title={`${strategy?.name ?? 'Strategy'}: all stocks (${PERIOD_LABEL[period]})`} style={{ marginBottom: 16 }}>
                {entries.length === 0 ? (
                    <Empty description="No per-stock results are stored for this strategy and period." />
                ) : (
                    <>
                        <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
                            Beat buy and hold on {counts.beat} of {counts.total} stocks by total return (counted from the rows below).
                            Click a row to look at that stock above. Click a column title to sort.
                        </Text>
                        <Table
                            rowKey="key"
                            size="small"
                            columns={stockColumns}
                            dataSource={stockRows}
                            pagination={{ pageSize: 15, hideOnSinglePage: true, showSizeChanger: false }}
                            scroll={{ x: 1100 }}
                            onRow={(row) => ({ onClick: () => setSymbol(row.symbol), style: { cursor: 'pointer' } })}
                        />
                    </>
                )}
            </Card>

            {chartRows.length > 0 ? (
                <Card size="small" title="Strategy minus buy and hold, by stock (percentage points of total return)">
                    <div style={{ overflowX: 'auto' }}>
                        <div style={{ width: '100%', minWidth: Math.max(600, chartRows.length * 42), height: 320 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartRows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                    <XAxis dataKey="symbol" interval={0} angle={-60} textAnchor="end" height={80} tick={style.axisTick} stroke={style.grid} />
                                    <YAxis tickFormatter={(value) => `${value}`} tick={style.axisTick} stroke={style.grid} width={50} />
                                    <ChartTooltip {...style.tooltip} formatter={(value) => [`${value > 0 ? '+' : ''}${value} pp`, 'Difference']} />
                                    <ReferenceLine y={0} stroke={token.colorTextSecondary} />
                                    <Bar dataKey="difference" name="Difference">
                                        {chartRows.map((row) => (
                                            <Cell key={row.symbol} fill={row.difference >= 0 ? GREEN : RED} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </Card>
            ) : null}
        </div>
    );
}

function ChartsTab({ strategies, strategy, period, symbol, seriesInfo, series, token }) {
    const style = chartStyle(token);
    const [chartMode, setChartMode] = useState('single');
    const [compareState, setCompareState] = useState({ status: 'idle', data: null, error: null });

    useEffect(() => {
        if (chartMode !== 'compare' || !seriesInfo?.available || !symbol) return undefined;
        const availableStrats = strategies.filter((s) => seriesInfo.index?.[s.id]?.[period]?.includes(symbol));
        if (availableStrats.length === 0) {
            setCompareState({ status: 'idle', data: null, error: null });
            return undefined;
        }
        let cancelled = false;
        setCompareState({ status: 'loading', data: null, error: null });
        Promise.all(
            availableStrats.map(async (s) => [s.id, await fetchSeries(s.id, period, symbol)])
        )
            .then((entries) => {
                if (!cancelled) {
                    setCompareState({
                        status: 'ready',
                        data: compareStrategyRows(Object.fromEntries(entries), availableStrats),
                        error: null,
                    });
                }
            })
            .catch((err) => {
                if (!cancelled) setCompareState({ status: 'error', data: null, error: err.message });
            });
        return () => { cancelled = true; };
    }, [chartMode, seriesInfo, strategies, period, symbol]);

    const buckets = Array.isArray(strategy?.aggregate?.[period]?.holdBuckets) ? strategy.aggregate[period].holdBuckets : [];
    const bucketRows = buckets
        .filter((b) => isNumber(b?.winRate))
        .map((b) => ({ name: b.name, winRate: round2(b.winRate * 100), trades: b.trades }));

    let curves;
    if (chartMode === 'compare') {
        if (!seriesInfo?.available) {
            curves = <Alert type="info" showIcon message="Strategy comparison curves are not available" description={seriesInfo?.reason ?? 'No series file was found.'} />;
        } else if (compareState.status === 'loading') {
            curves = <Skeleton active paragraph={{ rows: 6 }} />;
        } else if (compareState.status === 'error') {
            curves = <Alert type="error" showIcon message="Could not load comparison series" description={compareState.error} />;
        } else if (compareState.status === 'ready' && compareState.data?.equity?.length > 0) {
            const { equity: cmpEq, drawdown: cmpDd } = compareState.data;
            curves = (
                <Row gutter={[16, 16]}>
                    <Col xs={24} xl={12}>
                        <Text strong>Equity comparison (₹)</Text>
                        <div style={{ width: '100%', height: 280 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={cmpEq} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                    <XAxis dataKey="date" tickFormatter={(value) => dayjs(value).format('MMM YY')} tick={style.axisTick} stroke={style.grid} minTickGap={40} />
                                    <YAxis domain={['auto', 'auto']} tickFormatter={(value) => Number(value).toLocaleString('en-IN')} tick={style.axisTick} stroke={style.grid} width={70} />
                                    <ChartTooltip {...style.tooltip} labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')} formatter={(value, name) => [money(value), name]} />
                                    <Legend />
                                    {strategies.map((s, i) => (
                                        <Line key={s.id} type="monotone" dataKey={s.id} name={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={s.id === strategy?.id ? 2.5 : 1.5} dot={false} />
                                    ))}
                                    <Line type="monotone" dataKey="buyAndHold" name="Buy and hold" stroke={BH_COLOR} strokeDasharray="5 5" strokeWidth={2} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </Col>
                    <Col xs={24} xl={12}>
                        <Text strong>Drawdown comparison (%)</Text>
                        <div style={{ width: '100%', height: 280 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={cmpDd} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                    <XAxis dataKey="date" tickFormatter={(value) => dayjs(value).format('MMM YY')} tick={style.axisTick} stroke={style.grid} minTickGap={40} />
                                    <YAxis tickFormatter={(value) => `${value}%`} tick={style.axisTick} stroke={style.grid} width={55} />
                                    <ChartTooltip {...style.tooltip} labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')} formatter={(value, name) => [`${value}%`, name]} />
                                    <Legend />
                                    {strategies.map((s, i) => (
                                        <Line key={s.id} type="monotone" dataKey={s.id} name={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={s.id === strategy?.id ? 2.5 : 1.5} dot={false} />
                                    ))}
                                    <Line type="monotone" dataKey="buyAndHold" name="Buy and hold" stroke={BH_COLOR} strokeDasharray="5 5" strokeWidth={2} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </Col>
                </Row>
            );
        } else {
            curves = <Empty description="No comparison series available for this stock and period." />;
        }
    } else if (!series.listed) {
        curves = (
            <Alert
                type="info"
                showIcon
                message="Equity and drawdown curves are not available for this selection"
                description={
                    seriesInfo?.available
                        ? 'The series file has no data for this strategy, period and stock.'
                        : seriesInfo?.reason ?? 'No series file was found.'
                }
            />
        );
    } else if (series.status === 'loading') {
        curves = <Skeleton active paragraph={{ rows: 6 }} />;
    } else if (series.status === 'error') {
        curves = <Alert type="error" showIcon message="Could not load the series" description={series.error} />;
    } else if (series.status === 'ready') {
        const eq = equityRows(series.data);
        const dd = drawdownRows(series.data);
        curves = (
            <Row gutter={[16, 16]}>
                <Col xs={24} xl={12}>
                    <Text strong>Equity</Text>
                    <div style={{ width: '100%', height: 280 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={eq} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                <XAxis dataKey="date" tickFormatter={(value) => dayjs(value).format('MMM YY')} tick={style.axisTick} stroke={style.grid} minTickGap={40} />
                                <YAxis domain={['auto', 'auto']} tickFormatter={(value) => Number(value).toLocaleString('en-IN')} tick={style.axisTick} stroke={style.grid} width={70} />
                                <ChartTooltip {...style.tooltip} labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')} formatter={(value, name) => [money(value), name]} />
                                <Legend />
                                <Line type="monotone" dataKey="strategy" name="Strategy" stroke={COLORS[0]} strokeWidth={2} dot={false} />
                                <Line type="monotone" dataKey="buyAndHold" name="Buy and hold" stroke={BH_COLOR} strokeWidth={2} dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </Col>
                <Col xs={24} xl={12}>
                    <Text strong>Drawdown from the previous peak</Text>
                    <div style={{ width: '100%', height: 280 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={dd} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                <XAxis dataKey="date" tickFormatter={(value) => dayjs(value).format('MMM YY')} tick={style.axisTick} stroke={style.grid} minTickGap={40} />
                                <YAxis tickFormatter={(value) => `${value}%`} tick={style.axisTick} stroke={style.grid} width={55} />
                                <ChartTooltip {...style.tooltip} labelFormatter={(value) => dayjs(value).format('DD MMM YYYY')} formatter={(value, name) => [`${value}%`, name]} />
                                <Legend />
                                <Area type="monotone" dataKey="strategy" name="Strategy" stroke={RED} fill={RED} fillOpacity={0.15} strokeWidth={2} dot={false} />
                                <Area type="monotone" dataKey="buyAndHold" name="Buy and hold" stroke={BH_COLOR} fill={BH_COLOR} fillOpacity={0.1} strokeWidth={2} dot={false} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Col>
            </Row>
        );
    }

    return (
        <div>
            <Card
                size="small"
                title={`Equity and drawdown: ${symbol ?? 'stock'}, ${chartMode === 'compare' ? 'all strategies' : strategy?.name ?? 'strategy'}, ${PERIOD_LABEL[period]}`}
                extra={
                    <Segmented
                        size="small"
                        value={chartMode}
                        onChange={setChartMode}
                        options={[
                            { value: 'single', label: 'Selected strategy' },
                            { value: 'compare', label: 'Compare all strategies' },
                        ]}
                    />
                }
                style={{ marginBottom: 16 }}
            >
                {curves}
                <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                    Drawdown is calculated here from the stored equity values (value divided by the highest value so far, minus 1).
                </Text>
            </Card>

            <Card size="small" title={`Win rate by holding period: ${strategy?.name ?? 'strategy'}, ${PERIOD_LABEL[period]}`}>
                {bucketRows.length === 0 ? (
                    <Empty description="No holding-period buckets are stored for this strategy and period." />
                ) : (
                    <>
                        <div style={{ width: '100%', height: 260 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={bucketRows} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke={style.grid} />
                                    <XAxis dataKey="name" tick={style.axisTick} stroke={style.grid} />
                                    <YAxis tickFormatter={(value) => `${value}%`} tick={style.axisTick} stroke={style.grid} width={50} />
                                    <ChartTooltip
                                        {...style.tooltip}
                                        formatter={(value, name, item) => [`${value}% (${item?.payload?.trades ?? '—'} trades)`, 'Win rate']}
                                    />
                                    <Bar dataKey="winRate" name="Win rate" fill={COLORS[0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                            Short trades win less often here. Take care reading this: a trade only becomes long if it was not stopped out
                            early, so the pattern does not by itself show that holding longer causes better results.
                        </Text>
                    </>
                )}
            </Card>
        </div>
    );
}

function TradesTab({ strategy, period, symbol, seriesInfo, series }) {
    const columns = [
        { title: 'Entry', dataIndex: 'entryDate', render: (value) => value ?? '—' },
        { title: 'Exit', dataIndex: 'exitDate', render: (value) => value ?? '—' },
        { title: 'Qty', dataIndex: 'qty', align: 'right', render: (value) => (isNumber(value) ? value.toLocaleString('en-IN') : '—') },
        { title: 'Entry price', dataIndex: 'entryPrice', align: 'right', render: (value) => (isNumber(value) ? num(value) : '—') },
        { title: 'Exit price', dataIndex: 'exitPrice', align: 'right', render: (value) => (isNumber(value) ? num(value) : '—') },
        {
            title: 'P&L',
            dataIndex: 'pnl',
            align: 'right',
            render: (value) => <span style={{ color: tone(value) }}>{isNumber(value) ? `${value > 0 ? '+' : value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—'}</span>,
        },
        {
            title: 'Return',
            key: 'return',
            align: 'right',
            render: (_, row) => {
                const value = row.return ?? row.returnPct;
                return <span style={{ color: tone(value) }}>{pct(value, 2, true)}</span>;
            },
        },
        {
            title: 'Days held',
            key: 'holdDays',
            align: 'right',
            render: (_, row) => {
                const value = row.holdDays ?? row.days;
                return isNumber(value) ? value : '—';
            },
        },
        {
            title: 'Exit reason',
            key: 'exitReason',
            render: (_, row) => row.exitReason ?? row.reason ?? '—',
        },
    ];

    if (series.status === 'ready' && Array.isArray(series.data?.trades)) {
        const rows = series.data.trades.map((trade, index) => ({ key: index, ...trade }));
        return (
            <Card size="small" title={`Trades: ${symbol}, ${strategy?.name}, ${PERIOD_LABEL[period]} (${rows.length})`}>
                {rows.length === 0 ? (
                    <Empty description="This strategy made no trades on this stock in this period." />
                ) : (
                    <Table rowKey="key" size="small" columns={columns} dataSource={rows} pagination={{ pageSize: 15, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 800 }} />
                )}
            </Card>
        );
    }

    const entries = Array.isArray(strategy?.perStock?.[period]) ? strategy.perStock[period] : [];
    const countColumns = [
        { title: 'Stock', dataIndex: 'symbol', render: (value) => <Text strong>{value}</Text> },
        { title: 'Trades', dataIndex: 'count', align: 'right', render: (value) => (isNumber(value) ? value : '—') },
        { title: 'Win rate', dataIndex: 'winRate', align: 'right', render: (value) => pct(value, 1) },
        { title: 'Avg hold (days)', dataIndex: 'hold', align: 'right', render: (value) => num(value, 1) },
        { title: 'Avg win', dataIndex: 'avgWin', align: 'right', render: (value) => pct(value, 1, true) },
        { title: 'Avg loss', dataIndex: 'avgLoss', align: 'right', render: (value) => pct(value, 1) },
    ];
    const countRows = entries.map((e) => ({
        key: e.symbol,
        symbol: e.symbol,
        count: e.strategy?.tradeCount,
        winRate: e.strategy?.winRate,
        hold: e.strategy?.avgHoldDays,
        avgWin: e.strategy?.avgWin,
        avgLoss: e.strategy?.avgLoss,
    }));

    return (
        <div>
            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Individual trades are not available for this selection"
                description={
                    series.listed && series.status === 'ready'
                        ? 'The series file for this selection has no trade list.'
                        : seriesInfo?.available
                            ? 'The series file has no data for this strategy, period and stock.'
                            : `${seriesInfo?.reason ?? 'No series file was found.'} The table below shows the stored trade statistics per stock instead.`
                }
            />
            <Card size="small" title={`Stored trade statistics: ${strategy?.name ?? 'strategy'}, ${PERIOD_LABEL[period]}`}>
                <Table rowKey="key" size="small" columns={countColumns} dataSource={countRows} pagination={{ pageSize: 15, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 600 }} />
            </Card>
        </div>
    );
}

function MethodTab({ results, strategies, selectedId }) {
    const meta = results.meta ?? {};
    const cfg = meta.cfg ?? {};
    const warnings = Array.isArray(meta.dataWarnings) ? meta.dataWarnings : [];
    const limitations = Array.isArray(results.limitations) ? results.limitations : [];
    const skipped = Array.isArray(meta.stocksSkipped) ? meta.stocksSkipped : [];
    const fingerprints = meta.dataFingerprints && typeof meta.dataFingerprints === 'object' ? Object.entries(meta.dataFingerprints) : [];

    const runItems = [
        { key: 'generated', label: 'Generated on', children: meta.generatedOn ?? '—' },
        { key: 'range', label: 'Data range', children: meta.dataFrom && meta.dataTo ? `${meta.dataFrom} to ${meta.dataTo}` : '—' },
        { key: 'stocks', label: 'Stocks used', children: Array.isArray(meta.stocksUsed) ? meta.stocksUsed.length : '—' },
        { key: 'skipped', label: 'Stocks skipped', children: skipped.length > 0 ? skipped.join(', ') : 'None' },
        { key: 'capital', label: 'Starting capital', children: money(cfg.capital) },
        { key: 'fee', label: 'Fee per trade', children: isNumber(cfg.fee) ? `${(cfg.fee * 100).toFixed(2)}%` : '—' },
        { key: 'slip', label: 'Slippage', children: isNumber(cfg.slip) ? `${(cfg.slip * 100).toFixed(2)}%` : '—' },
        { key: 'cooldown', label: 'Cool-down after an exit', children: isNumber(cfg.cooldown) ? `${cfg.cooldown} days` : '—' },
        { key: 'risk', label: 'Risk per trade', children: isNumber(cfg.riskPct) ? pct(cfg.riskPct, 1) : 'Not set' },
        { key: 'train', label: 'Train period', children: periodDescription(meta, 'train') ?? '—' },
        { key: 'val', label: 'Validation period', children: periodDescription(meta, 'val') ?? '—' },
        { key: 'test', label: 'Test period', children: periodDescription(meta, 'test') ?? '—' },
    ];

    const selectionColumns = [
        {
            title: 'Strategy',
            key: 'name',
            render: (_, s) => (
                <Space size={6} wrap>
                    <Text strong>{s.name}</Text>
                    {s.id === selectedId ? <Tag color="blue">Chosen by validation</Tag> : null}
                </Space>
            ),
        },
        { title: 'Parameters', key: 'params', render: (_, s) => <Text code>{s.params ? JSON.stringify(s.params) : '—'}</Text> },
        { title: 'Train score', key: 'train', align: 'right', render: (_, s) => num(s.selection?.trainScore, 3) },
        { title: 'Validation score', key: 'val', align: 'right', render: (_, s) => num(s.selection?.valScore, 3) },
        { title: 'Combinations tried', key: 'combos', align: 'right', render: (_, s) => (isNumber(s.selection?.combosTried) ? s.selection.combosTried : '—') },
    ];

    const tenRows = strategies.filter((s) => s.originalTen);
    const tenColumns = [
        { title: 'Strategy', dataIndex: 'name', key: 'name' },
        { title: 'Avg return', key: 'r', align: 'right', render: (_, s) => <span style={{ color: tone(s.originalTen.avgReturn) }}>{pct(s.originalTen.avgReturn, 1, true)}</span> },
        { title: 'Buy and hold', key: 'b', align: 'right', render: (_, s) => pct(s.originalTen.avgBHReturn, 1, true) },
        { title: 'Avg Sharpe', key: 's', align: 'right', render: (_, s) => num(s.originalTen.avgSharpe) },
        { title: 'Max drawdown', key: 'd', align: 'right', render: (_, s) => pct(s.originalTen.avgMaxDD, 1) },
        { title: 'Beat buy and hold', key: 'beat', align: 'right', render: (_, s) => ratio(s.originalTen.beatReturn, s.originalTen.stocks) },
    ];

    return (
        <div>
            <Card size="small" title="Run settings" style={{ marginBottom: 16 }}>
                <Descriptions bordered size="small" column={{ xs: 1, md: 2, xl: 3 }} items={runItems} />
            </Card>

            <Card size="small" title="How the strategy was chosen" style={{ marginBottom: 16 }}>
                <Table rowKey="id" size="small" columns={selectionColumns} dataSource={strategies} pagination={false} scroll={{ x: 700 }} />
                <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                    Scores are shown as stored. The strategy marked as chosen is the one selected by the validation step of the run.
                </Text>
            </Card>

            {tenRows.length > 0 ? (
                <Card size="small" title="Original ten stocks (test period)" style={{ marginBottom: 16 }}>
                    <Table rowKey="id" size="small" columns={tenColumns} dataSource={tenRows} pagination={false} scroll={{ x: 600 }} />
                    <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                        Computed on the untouched test period across the original 10 NSE large-cap symbols.
                    </Text>
                </Card>
            ) : null}

            <Card size="small" title="Accounting & data-integrity notes" style={{ marginBottom: 16 }}>
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                    <li><Paragraph style={{ marginBottom: 6 }}><Text strong>Individual-stock vs portfolio metrics:</Text> Each stock is simulated independently with the full starting capital. Reported "Avg return" is the arithmetic mean of individual stock returns (matching a static, never-rebalanced equal-weight portfolio), whereas reported Sharpe and Max Drawdown are means of per-stock numbers rather than a combined portfolio curve.</Paragraph></li>
                    <li><Paragraph style={{ marginBottom: 6 }}><Text strong>Idle cash:</Text> Cash held between trades earns 0% return (strategies with lower market exposure carry zero cash yield).</Paragraph></li>
                    <li><Paragraph style={{ marginBottom: 6 }}><Text strong>Survivorship bias &amp; price adjustments:</Text> Testing uses today&apos;s surviving NSE large-cap constituents, and Upstox daily candle corporate-action adjustments are not independently verified (large single-day moves &gt;25% are flagged in Data warnings below).</Paragraph></li>
                </ul>
            </Card>

            {warnings.length > 0 ? (
                <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Data warnings recorded by the run"
                    description={<div>{warnings.map((w, i) => <div key={i}>{w.symbol ? `${w.symbol}: ` : ''}{w.note}</div>)}</div>}
                />
            ) : null}

            <Card size="small" title="Limitations stated by the run" style={{ marginBottom: 16 }}>
                {limitations.length === 0 ? (
                    <Empty description="No limitations are stored in the results file." />
                ) : (
                    <ul style={{ margin: 0, paddingLeft: 20 }}>
                        {limitations.map((text, i) => (
                            <li key={i}>
                                <Paragraph style={{ marginBottom: 6 }}>{text}</Paragraph>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            {fingerprints.length > 0 ? (
                <Collapse
                    items={[
                        {
                            key: 'fp',
                            label: 'Data fingerprints (to check that the same data is used when the run is repeated)',
                            children: (
                                <div style={{ columnWidth: 220 }}>
                                    {fingerprints.map(([symbol, hash]) => (
                                        <div key={symbol}>
                                            <Text strong>{symbol}</Text> <Text code>{String(hash)}</Text>
                                        </div>
                                    ))}
                                </div>
                            ),
                        },
                    ]}
                />
            ) : null}
        </div>
    );
}

export default function BacktestPage() {
    const { token } = theme.useToken();
    const [state, setState] = useState({ loading: true, error: null, payload: null });
    const [period, setPeriod] = useState('test');
    const [strategyId, setStrategyId] = useState(null);
    const [symbol, setSymbol] = useState(null);

    const load = useCallback(async () => {
        setState((previous) => ({ ...previous, loading: true, error: null }));
        try {
            setState({ loading: false, error: null, payload: await fetchBacktest() });
        } catch (err) {
            setState({ loading: false, error: err.message, payload: null });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const results = state.payload?.results ?? null;
    const strategies = useMemo(() => (Array.isArray(results?.strategies) ? results.strategies : []), [results]);
    const symbols = useMemo(() => stockSymbols(results), [results]);
    const selectedId = results?.selectedByValidation?.id ?? null;

    useEffect(() => {
        if (strategies.length === 0) return;
        setStrategyId((current) => {
            if (current && strategies.some((s) => s.id === current)) return current;
            return strategies.some((s) => s.id === selectedId) ? selectedId : strategies[0].id;
        });
        setSymbol((current) => (current && symbols.includes(current) ? current : symbols[0] ?? null));
    }, [strategies, symbols, selectedId]);

    const strategy = strategies.find((s) => s.id === strategyId) ?? null;
    const series = useSeriesDetail(state.payload?.series, strategyId, period, symbol);

    let body;
    if (state.error) {
        body = (
            <Alert
                type="error"
                showIcon
                message="Could not load the Backtest V2 results"
                description={state.error}
                action={
                    <Button size="small" onClick={load}>
                        Retry
                    </Button>
                }
            />
        );
    } else if (state.loading && !state.payload) {
        body = (
            <Card>
                <Skeleton active paragraph={{ rows: 10 }} />
            </Card>
        );
    } else if (!results || !strategy) {
        body = <Empty description="The results file has no strategies to show." />;
    } else {
        const meta = results.meta ?? {};
        const cfg = meta.cfg ?? {};
        const described = periodDescription(meta, period);

        body = (
            <>
                <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="A historical simulation of past prices. It is not a forecast and not investment advice."
                    description={`Costs are included as stored: fee ${isNumber(cfg.fee) ? `${(cfg.fee * 100).toFixed(2)}%` : '—'} and slippage ${isNumber(cfg.slip) ? `${(cfg.slip * 100).toFixed(2)}%` : '—'} per trade. Buy and hold uses the same stocks and dates.`}
                />
                {state.payload.warnings?.length > 0 ? (
                    <Alert
                        type="warning"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message="The results file is missing some parts"
                        description={<div>{state.payload.warnings.map((text, i) => <div key={i}>{text}</div>)}</div>}
                    />
                ) : null}
                <Alert
                    type={period === 'test' ? 'success' : 'warning'}
                    showIcon
                    style={{ marginBottom: 16 }}
                    message={
                        period === 'test'
                            ? `Test period${described ? ` (${described})` : ''}: kept aside from choosing parameters and the strategy.`
                            : `${PERIOD_LABEL[period]} period${described ? ` (${described})` : ''}: used for fitting or choosing, so these numbers look better than should be expected on new data.`
                    }
                />

                <Card size="small" style={{ marginBottom: 16 }}>
                    <Space wrap size="large">
                        <Space>
                            <Text type="secondary">Period</Text>
                            <Segmented options={PERIODS} value={period} onChange={setPeriod} />
                        </Space>
                        <Space>
                            <Text type="secondary">Strategy</Text>
                            <Select style={{ width: 260 }} value={strategyId} onChange={setStrategyId} options={strategies.map((s) => ({ value: s.id, label: s.name }))} />
                        </Space>
                        <Space>
                            <Text type="secondary">Stock</Text>
                            <Select
                                showSearch
                                style={{ width: 180 }}
                                value={symbol}
                                onChange={setSymbol}
                                options={symbols.map((s) => ({ value: s, label: s }))}
                            />
                        </Space>
                    </Space>
                </Card>

                <Tabs
                    defaultActiveKey="overview"
                    items={[
                        { key: 'overview', label: 'Strategies', children: <OverviewTab strategies={strategies} strategy={strategy} period={period} selectedId={selectedId} token={token} /> },
                        { key: 'stock', label: 'By stock', children: <ByStockTab strategies={strategies} strategy={strategy} period={period} symbol={symbol} setSymbol={setSymbol} token={token} /> },
                        { key: 'charts', label: 'Charts', children: <ChartsTab strategies={strategies} strategy={strategy} period={period} symbol={symbol} seriesInfo={state.payload.series} series={series} token={token} /> },
                        { key: 'trades', label: 'Trades', children: <TradesTab strategy={strategy} period={period} symbol={symbol} seriesInfo={state.payload.series} series={series} /> },
                        { key: 'method', label: 'Method and limits', children: <MethodTab results={results} strategies={strategies} selectedId={selectedId} /> },
                    ]}
                />
            </>
        );
    }

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <div>
                    <Title level={3} style={{ margin: 0 }}>
                        Backtest V2
                    </Title>
                    {state.payload?.file ? (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {state.payload.file.name} · {state.payload.file.sizeKb} KB · updated {dayjs(state.payload.file.modifiedAt).format('DD MMM YYYY, HH:mm')}
                        </Text>
                    ) : null}
                </div>
                <Button icon={<ReloadOutlined />} onClick={load} loading={state.loading}>
                    Reload results
                </Button>
            </div>
            {body}
        </div>
    );
}