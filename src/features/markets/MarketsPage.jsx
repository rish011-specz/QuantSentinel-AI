// src/features/markets/MarketsPage.jsx
// Markets: real index and NSE-stock daily OHLCV history, end of day and not live.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Empty,
    Input,
    Progress,
    Row,
    Select,
    Skeleton,
    Space,
    Tag,
    Typography,
} from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { fetchHoldings } from '../../services/portfolioApi';
import { fetchIndexHistory, fetchIndices, fetchStock } from '../marketdata/dataApi';
import EodChart from '../marketdata/EodChart';
import { filterCandlesByRange } from '../marketdata/chartIndicators';
import { fetchScreener } from '../screener/screenerApi';
import { summarizeBreadth } from './marketSummary';
import './markets.css';

const { Title, Text } = Typography;

const GREEN = 'var(--accent-green)';
const RED = 'var(--accent-red)';
const QUICK = ['RELIANCE', 'TCS', 'HDFCBANK', 'ICICIBANK', 'INFY', 'SBIN', 'ITC', 'LT'];

const number = (value) =>
    Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedColor = (value) => (value === null || value === 0 ? undefined : value > 0 ? GREEN : RED);
const percent = (value) => (value === null ? '—' : `${value > 0 ? '+' : ''}${value}%`);

function Stat({ title, value, color, caption }) {
    return (
        <Card size="small" className="qs-market-stat-card" style={{ height: '100%' }}>
            <Text className="qs-market-stat-label" type="secondary">
                {title}
            </Text>
            <div className="qs-market-stat-value" style={{ color }}>{value}</div>
            {caption ? <Text className="qs-market-stat-caption" type="secondary">{caption}</Text> : null}
        </Card>
    );
}

function IndexCards({ state, onRefresh }) {
    if (state.loading && !state.data) {
        return (
            <Card className="qs-market-index-loading">
                <Skeleton active paragraph={{ rows: 2 }} />
            </Card>
        );
    }
    if (state.error && !state.data) {
        return <Alert type="error" showIcon message="Could not load index data" description={state.error} />;
    }

    return (
        <>
            {state.error ? (
                <Alert
                    className="qs-market-inline-alert"
                    type="warning"
                    showIcon
                    message="Index refresh failed"
                    description={`Showing the last retrieved end-of-day values. ${state.error}`}
                />
            ) : null}
            {(state.data?.indices ?? []).length ? (
                <div className="qs-market-index-grid">
                    {state.data.indices.map((index) => (
                        <Card size="small" className="qs-market-index-card" key={index.id}>
                            <div className="qs-market-index-heading">
                                <Text className="qs-market-index-label" type="secondary">{index.label}</Text>
                                {index.available ? (
                                    <span className={`qs-market-direction ${index.change >= 0 ? 'is-positive' : 'is-negative'}`}>
                                        {index.change >= 0 ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
                                    </span>
                                ) : null}
                            </div>
                            {index.available ? (
                                <>
                                    <div className="qs-market-index-value">{number(index.close)}</div>
                                    <div className="qs-market-index-change" style={{ color: signedColor(index.change) }}>
                                        <span>{percent(index.changePercent)}</span>
                                        <Text type="secondary">{index.change > 0 ? '+' : ''}{number(index.change)} pts</Text>
                                    </div>
                                    <Text className="qs-market-index-date" type="secondary">
                                        Close · {dayjs(index.asOf).format('DD MMM YYYY')}
                                    </Text>
                                    {index.note ? <Text className="qs-market-index-note" type="warning">{index.note}</Text> : null}
                                </>
                            ) : (
                                <Text className="qs-market-index-unavailable" type="secondary">{index.reason}</Text>
                            )}
                        </Card>
                    ))}
                </div>
            ) : (
                <Card className="qs-market-card">
                    <Empty description="The current market feed did not return index data." />
                </Card>
            )}
            <Button
                className="qs-market-index-refresh"
                icon={<ReloadOutlined />}
                loading={state.refreshing}
                onClick={onRefresh}
            >
                Refresh indices
            </Button>
        </>
    );
}

function MarketPerformance({ indices }) {
    const options = useMemo(
        () => (indices ?? [])
            .filter((index) => index.available)
            .map((index) => ({ value: index.id, label: index.label })),
        [indices]
    );
    const [indexId, setIndexId] = useState(null);
    const [range, setRange] = useState('3M');
    const [reloadKey, setReloadKey] = useState(0);
    const [state, setState] = useState({ loading: false, error: null, data: null });

    useEffect(() => {
        if (options.length === 0) {
            setIndexId(null);
            return;
        }
        if (!options.some((option) => option.value === indexId)) setIndexId(options[0].value);
    }, [indexId, options]);

    useEffect(() => {
        if (!indexId) return undefined;
        let cancelled = false;
        setState({ loading: true, error: null, data: null });
        fetchIndexHistory(indexId, 'ALL')
            .then((data) => {
                if (!cancelled) setState({ loading: false, error: null, data });
            })
            .catch((error) => {
                if (!cancelled) setState({ loading: false, error: error.message, data: null });
            });
        return () => {
            cancelled = true;
        };
    }, [indexId, reloadKey]);

    if (options.length === 0) {
        return (
            <Card title="Market performance" className="qs-market-card">
                <Empty description="Index performance is unavailable until the market data feed returns supported indices." />
            </Card>
        );
    }

    const data = state.data;
    const rangeCandles = data ? filterCandlesByRange(data.candles, range) : [];
    const rangeStart = rangeCandles[0]?.close;
    const rangeEnd = rangeCandles[rangeCandles.length - 1]?.close;
    const rangeChange = rangeStart > 0 && rangeEnd !== undefined
        ? ((rangeEnd / rangeStart) - 1) * 100
        : null;
    return (
        <Card
            title="Market performance"
            className="qs-market-card qs-market-performance"
            extra={
                <Space wrap size={[8, 8]} className="qs-market-chart-controls">
                    <Select
                        aria-label="Select market index"
                        value={indexId}
                        onChange={setIndexId}
                        options={options}
                        style={{ width: 185 }}
                    />
                    <Button
                        aria-label="Refresh market performance"
                        icon={<ReloadOutlined />}
                        loading={state.loading}
                        onClick={() => setReloadKey((key) => key + 1)}
                    />
                </Space>
            }
        >
            {state.error && !data ? (
                <Alert type="error" showIcon message="Could not load index history" description={state.error} />
            ) : state.loading && !data ? (
                <Skeleton active paragraph={{ rows: 7 }} />
            ) : data ? (
                <>
                    <div className="qs-market-performance-summary">
                        <div>
                            <Text className="qs-market-chart-close" strong>{number(rangeEnd)}</Text>
                            <Tag color={rangeChange === null ? 'default' : rangeChange >= 0 ? 'green' : 'red'}>
                                {percent(rangeChange)} · {range}
                            </Tag>
                        </div>
                        <Text type="secondary">
                            {rangeCandles.length} daily bars · as of {dayjs(rangeCandles[rangeCandles.length - 1]?.date).format('DD MMM YYYY')}
                        </Text>
                    </div>
                    {state.error ? <Alert type="warning" showIcon message={state.error} className="qs-market-chart-note" /> : null}
                    <EodChart candles={data.candles} symbol={data.label} unit="" range={range} onRangeChange={setRange} />
                    <Text className="qs-market-data-note" type="secondary">
                        Upstox daily OHLCV · end of day, not live. Volume appears only if returned for this index.
                    </Text>
                    {data.note ? <Text className="qs-market-data-note" type="warning">{data.note}</Text> : null}
                </>
            ) : null}
        </Card>
    );
}

function MarketPulse({ state }) {
    const indices = state.data?.indices?.filter((index) => index.available) ?? [];
    if (state.loading) {
        return <Card title="Market pulse" className="qs-market-card"><Skeleton active paragraph={{ rows: 3 }} /></Card>;
    }
    if (state.error || indices.length === 0) {
        return (
            <Card title="Market pulse" className="qs-market-card">
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={state.error ?? 'No index movements are available.'} />
            </Card>
        );
    }

    const advancing = indices.filter((index) => index.changePercent > 0).length;
    const declining = indices.filter((index) => index.changePercent < 0).length;
    const unchanged = indices.length - advancing - declining;
    const sorted = [...indices].sort((a, b) => b.changePercent - a.changePercent);
    const leader = sorted[0];
    const laggard = sorted[sorted.length - 1];
    const tone = advancing > declining ? 'is-positive' : declining > advancing ? 'is-negative' : 'is-neutral';

    return (
        <Card
            title="Market pulse"
            className="qs-market-card"
            extra={<Tag color="purple">Derived from indices</Tag>}
        >
            <div className={`qs-market-pulse-status ${tone}`}>
                {advancing > declining ? 'More indices advancing' : declining > advancing ? 'More indices declining' : 'Mixed index movement'}
            </div>
            <Text className="qs-market-pulse-counts" type="secondary">
                {advancing} advancing · {declining} declining · {unchanged} unchanged
            </Text>
            <div className="qs-market-pulse-movers">
                <div>
                    <Text type="secondary">Strongest</Text>
                    <Text strong>{leader.label}</Text>
                    <Text className="is-positive">{percent(leader.changePercent)}</Text>
                </div>
                <div>
                    <Text type="secondary">Weakest</Text>
                    <Text strong>{laggard.label}</Text>
                    <Text className={laggard.changePercent < 0 ? 'is-negative' : 'is-positive'}>
                        {percent(laggard.changePercent)}
                    </Text>
                </div>
            </div>
            <Text className="qs-market-data-note" type="secondary">
                Summary of {indices.length} tracked indices, not a market-wide breadth measure. Not AI-generated.
            </Text>
        </Card>
    );
}

function MarketBreadth({ onNavigate }) {
    const [state, setState] = useState({ loading: true, refreshing: false, error: null, data: null });

    const load = useCallback(async (refresh = false) => {
        setState((previous) => ({
            ...previous,
            loading: !previous.data && !refresh,
            refreshing: refresh,
            error: null,
        }));
        try {
            const data = await fetchScreener();
            setState({ loading: false, refreshing: false, error: null, data });
        } catch (error) {
            setState((previous) => ({
                ...previous,
                loading: false,
                refreshing: false,
                error: error.message,
            }));
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (state.data?.status !== 'running') return undefined;
        const timer = setInterval(() => load(), 2500);
        return () => clearInterval(timer);
    }, [state.data?.status, load]);

    const results = state.data?.results ?? [];
    const breadth = useMemo(() => summarizeBreadth(results), [results]);
    const validTotal = breadth.advancing + breadth.declining + breadth.unchanged;
    const asOf = results.reduce(
        (latest, row) => (row.metrics?.asOf > latest ? row.metrics.asOf : latest),
        ''
    );
    const pricedResults = results.filter((row) => (
        Number.isFinite(row.metrics?.changePercent)
        && Number.isFinite(row.metrics?.lastClose)
    ));
    const gainers = [...pricedResults].sort((a, b) => b.metrics.changePercent - a.metrics.changePercent).slice(0, 3);
    const losers = [...pricedResults].sort((a, b) => a.metrics.changePercent - b.metrics.changePercent).slice(0, 3);
    const volumeLeaders = [...pricedResults]
        .filter((row) => Number.isFinite(row.metrics?.avgVolume20))
        .sort((a, b) => b.metrics.avgVolume20 - a.metrics.avgVolume20)
        .slice(0, 3);
    const scanned = state.data?.done ?? results.length;
    const failed = state.data?.failed?.length ?? 0;
    const running = state.data?.status === 'running';
    const progress = state.data?.total ? Math.round((state.data.done / state.data.total) * 100) : 0;

    return (
        <Card
            title="Market breadth"
            className="qs-market-card"
            extra={
                <Space size={4}>
                    <Button
                        type="text"
                        size="small"
                        icon={<ReloadOutlined />}
                        aria-label="Refresh market breadth"
                        loading={state.refreshing}
                        onClick={() => load(true)}
                    />
                    <Button type="link" size="small" onClick={() => onNavigate?.('screener')}>
                        Open Screener
                    </Button>
                </Space>
            }
        >
            {state.error && !state.data ? (
                <Alert
                    type="error"
                    showIcon
                    message="Could not load the tracked-stock scan"
                    description={state.error}
                    action={<Button size="small" onClick={() => load(true)}>Retry</Button>}
                />
            ) : state.loading ? (
                <Skeleton active paragraph={{ rows: 3 }} />
            ) : validTotal === 0 ? (
                <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No Screener scan is available yet. Run the existing scan from Stock Screener to see tracked-stock breadth."
                />
            ) : (
                <>
                    {running ? (
                        <div className="qs-market-breadth-progress">
                            <Text type="secondary">Partial scan · {state.data.done} of {state.data.total} tracked symbols</Text>
                            <Progress percent={progress} size="small" showInfo={false} />
                        </div>
                    ) : null}
                    {state.error ? (
                        <Alert
                            className="qs-market-inline-alert"
                            type="warning"
                            showIcon
                            message="Could not refresh this scan"
                            description="Previously retrieved results are still shown with their end-of-day date."
                        />
                    ) : null}
                    <div className="qs-market-breadth-counts">
                        <div><Text type="secondary">Advancing</Text><Text strong className="is-positive">{breadth.advancing}</Text></div>
                        <div><Text type="secondary">Declining</Text><Text strong className="is-negative">{breadth.declining}</Text></div>
                        <div><Text type="secondary">Unchanged</Text><Text strong>{breadth.unchanged}</Text></div>
                    </div>
                    <div className="qs-market-breadth-bar" aria-label="Tracked-stock breadth distribution">
                        {breadth.advancing > 0 ? (
                            <span className="is-positive" style={{ flex: breadth.advancing }} />
                        ) : null}
                        {breadth.unchanged > 0 ? (
                            <span className="is-neutral" style={{ flex: breadth.unchanged }} />
                        ) : null}
                        {breadth.declining > 0 ? (
                            <span className="is-negative" style={{ flex: breadth.declining }} />
                        ) : null}
                    </div>
                    <div className="qs-market-mover-grid">
                        {[
                            { title: 'Top gainers', rows: gainers, color: 'is-positive', value: (row) => percent(row.metrics.changePercent) },
                            { title: 'Top decliners', rows: losers, color: 'is-negative', value: (row) => percent(row.metrics.changePercent) },
                            { title: 'Highest 20D avg. volume', rows: volumeLeaders, color: '', value: (row) => Math.round(row.metrics.avgVolume20).toLocaleString('en-IN') },
                        ].map((group) => (
                            <div className="qs-market-mover-group" key={group.title}>
                                <Text type="secondary">{group.title}</Text>
                                {group.rows.length ? group.rows.map((row) => (
                                    <Button
                                        key={row.symbol}
                                        type="link"
                                        className={group.color}
                                        onClick={() => onNavigate?.('stock-terminal', row.symbol)}
                                    >
                                        <span>{row.symbol}</span>
                                        <span>{group.value(row)}</span>
                                    </Button>
                                )) : <Text type="secondary">Not available</Text>}
                            </div>
                        ))}
                    </div>
                    <div className="qs-market-breadth-footer">
                        <Text type="secondary">
                            {validTotal} priced among {scanned} scanned
                            {failed ? ` · ${failed} failed` : ''}
                            {breadth.unavailable ? ` · ${breadth.unavailable} without change data` : ''}
                        </Text>
                        {asOf ? <Text type="secondary">EOD · {dayjs(asOf).format('DD MMM YYYY')}</Text> : null}
                    </div>
                    <Text className="qs-market-data-note" type="secondary">
                        Movers and breadth come from the tracked NSE large-cap/portfolio scan, not the full exchange. Activity is ranked by 20-day average volume.
                    </Text>
                </>
            )}
        </Card>
    );
}

function SectorCoverage({ state }) {
    const niftyIt = state.data?.indices?.find((index) => index.id === 'niftyit');

    return (
        <Card title="Sector performance" className="qs-market-card qs-market-sector">
            {state.loading ? (
                <Skeleton active paragraph={{ rows: 2 }} />
            ) : state.error && !state.data ? (
                <Alert type="error" showIcon message="Could not load sector coverage" description={state.error} />
            ) : niftyIt?.available ? (
                <>
                    <div className="qs-market-sector-row">
                        <div>
                            <Text type="secondary">Available sector index</Text>
                            <Text strong>NIFTY IT</Text>
                            <Text className="qs-market-sector-date" type="secondary">
                                EOD close · {dayjs(niftyIt.asOf).format('DD MMM YYYY')}
                            </Text>
                        </div>
                        <div className="qs-market-sector-change" style={{ color: signedColor(niftyIt.change) }}>
                            <Text strong>{number(niftyIt.close)}</Text>
                            <Text>{percent(niftyIt.changePercent)}</Text>
                        </div>
                    </div>
                    <Text className="qs-market-data-note" type="secondary">
                        Banking, financial services, pharma, automobile, energy and other sector series are not exposed by the current feed.
                    </Text>
                </>
            ) : (
                <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={niftyIt?.reason ?? 'No sector-level market series are provided by the current data integration.'}
                />
            )}
        </Card>
    );
}

function StockExplorer({ onNavigate }) {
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
        setState({ loading: true, error: null, data: null });
        fetchStock(symbol, 'ALL')
            .then((data) => !cancelled && setState({ loading: false, error: null, data }))
            .catch((err) => !cancelled && setState({ loading: false, error: err.message, data: null }));
        return () => {
            cancelled = true;
        };
    }, [symbol]);

    const chips = [...new Set([...own, ...QUICK])];
    const { data } = state;
    const stats = data?.stats;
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

                        <EodChart candles={data.candles} symbol={data.symbol} range={range} onRangeChange={setRange} />
                        <Button type="primary" onClick={() => onNavigate?.('stock-terminal', data.symbol)}>
                            Open {data.symbol} stock terminal
                        </Button>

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

export default function MarketsPage({ onNavigate }) {
    const [indexState, setIndexState] = useState({
        loading: true,
        refreshing: false,
        error: null,
        data: null,
    });

    const loadIndices = useCallback(async (refresh = false) => {
        setIndexState((previous) => ({
            ...previous,
            loading: !previous.data && !refresh,
            refreshing: refresh,
            error: null,
        }));
        try {
            const data = await fetchIndices();
            setIndexState({ loading: false, refreshing: false, error: null, data });
        } catch (error) {
            setIndexState((previous) => ({
                ...previous,
                loading: false,
                refreshing: false,
                error: error.message,
            }));
        }
    }, []);

    useEffect(() => {
        loadIndices();
    }, [loadIndices]);

    return (
        <div className="qs-content qs-markets-page fade-in">
            <header className="qs-market-page-header">
                <div>
                    <Title level={2}>Market Overview</Title>
                    <Text type="secondary">Indian indices and NSE daily price history</Text>
                </div>
                <Tag color="blue">End-of-day data</Tag>
            </header>
            <Alert
                className="qs-market-disclosure"
                type="info"
                showIcon
                message="Upstox daily closes · not a live feed"
                description="Market values reflect the latest close returned by the connected data source. Volume is shown only where the existing stock integration provides it; index volume and unsupported sectors are not inferred."
            />

            <section className="qs-market-section">
                <div className="qs-market-section-heading">
                    <Title level={4}>Market indices</Title>
                    <Text type="secondary">Daily close and movement</Text>
                </div>
                <IndexCards state={indexState} onRefresh={() => loadIndices(true)} />
            </section>

            <section className="qs-market-main-grid">
                <MarketPerformance indices={indexState.data?.indices} />
                <MarketPulse state={indexState} />
            </section>

            <section className="qs-market-secondary-grid">
                <MarketBreadth onNavigate={onNavigate} />
                <SectorCoverage state={indexState} />
            </section>

            <section className="qs-market-section">
                <div className="qs-market-section-heading">
                    <Title level={4}>NSE stock explorer</Title>
                    <Text type="secondary">Search a symbol or choose a frequently tracked stock</Text>
                </div>
                <StockExplorer onNavigate={onNavigate} />
            </section>
        </div>
    );
}