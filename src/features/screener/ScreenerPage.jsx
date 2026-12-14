import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Checkbox,
    Col,
    Descriptions,
    Empty,
    Input,
    InputNumber,
    Modal,
    Progress,
    Row,
    Select,
    Skeleton,
    Space,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import { EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { summarizeBreadth } from '../markets/marketSummary';
import { fetchScreener, startScreener } from './screenerApi';
import { DEFAULT_FILTERS, PRESETS, applyFilters } from './filters';
import EducationHelpButton from '../education/EducationHelpButton';
import './screener.css';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const number = (value) => (isNumber(value)
    ? value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '—');
const wholeNumber = (value) => (isNumber(value) ? Math.round(value).toLocaleString('en-IN') : '—');
const percent = (value) => (!isNumber(value) ? '—' : `${value > 0 ? '+' : ''}${value}%`);
const tone = (value) => (!isNumber(value) || value === 0 ? undefined : value > 0 ? GREEN : RED);
const compare = (a, b) => {
    const left = isNumber(a) ? a : -Infinity;
    const right = isNumber(b) ? b : -Infinity;
    return left === right ? 0 : left < right ? -1 : 1;
};

function returnColumn(title, key) {
    return {
        title,
        key,
        align: 'right',
        sorter: (a, b) => compare(a.metrics[key], b.metrics[key]),
        render: (_, row) => <Text style={{ color: tone(row.metrics[key]), fontWeight: 600 }}>{percent(row.metrics[key])}</Text>,
    };
}

function trendTag(value) {
    if (value === null || value === undefined) return <Text type="secondary">Not available</Text>;
    return value ? <Tag color="green">Above</Tag> : <Tag color="red">Below</Tag>;
}

function statusTag(status) {
    if (status === 'running') return <Tag color="processing">Scanning</Tag>;
    if (status === 'done') return <Tag color="green">Complete</Tag>;
    if (status === 'error') return <Tag color="red">Stopped</Tag>;
    return <Tag>Not scanned</Tag>;
}

function DetailsModal({ stock, onClose, onNavigate }) {
    if (!stock) return null;
    const metrics = stock.metrics;

    return (
        <Modal
            open
            title={<Space><Text strong>{stock.symbol}</Text><Text type="secondary">{stock.name}</Text></Space>}
            onCancel={onClose}
            footer={(
                <Space>
                    <Button onClick={onClose}>Close</Button>
                    <Button
                        type="primary"
                        onClick={() => {
                            onClose();
                            onNavigate?.('stock-terminal', stock.symbol);
                        }}
                    >
                        Open stock terminal
                    </Button>
                </Space>
            )}
            width={680}
            destroyOnHidden
        >
            <Alert
                className="qs-screener-detail-alert"
                type="info"
                showIcon
                message={`End-of-day scan · ${dayjs(metrics.asOf).format('DD MMM YYYY')}`}
                description="These are descriptive screening metrics from the latest available daily candles, not a recommendation or a risk score."
            />
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }} className="qs-screener-details">
                <Descriptions.Item label="Close">₹{number(metrics.lastClose)}</Descriptions.Item>
                <Descriptions.Item label="1-day change">
                    <Text style={{ color: tone(metrics.changePercent) }}>{percent(metrics.changePercent)}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="20-day average volume">{wholeNumber(metrics.avgVolume20)}</Descriptions.Item>
                <Descriptions.Item label="Volume vs 20-day average">
                    {isNumber(metrics.volumeRatio) ? `${metrics.volumeRatio}×` : 'Not available'}
                </Descriptions.Item>
                <Descriptions.Item label="RSI (14)">{isNumber(metrics.rsi14) ? metrics.rsi14 : 'Not available'}</Descriptions.Item>
                <Descriptions.Item label="From available period high">
                    <Text style={{ color: tone(metrics.fromHighPercent) }}>{percent(metrics.fromHighPercent)}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Available period high">₹{number(metrics.high52)}</Descriptions.Item>
                <Descriptions.Item label="Available period low">₹{number(metrics.low52)}</Descriptions.Item>
                <Descriptions.Item label="50-day average">{metrics.aboveSma50 === null ? 'Not available' : trendTag(metrics.aboveSma50)}</Descriptions.Item>
                <Descriptions.Item label="200-day average">{metrics.aboveSma200 === null ? 'Not available' : trendTag(metrics.aboveSma200)}</Descriptions.Item>
                <Descriptions.Item label="History">{wholeNumber(metrics.candles)} daily candles</Descriptions.Item>
                <Descriptions.Item label="Sector / market cap">Not provided by this data source</Descriptions.Item>
            </Descriptions>
            {!metrics.fullYear ? (
                <Text className="qs-screener-detail-note" type="secondary">
                    Less than a full year of history is available; high and low values describe the returned history window.
                </Text>
            ) : null}
        </Modal>
    );
}

export default function ScreenerPage({ onNavigate }) {
    const [scan, setScan] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [starting, setStarting] = useState(false);
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [activePreset, setActivePreset] = useState(null);
    const [selectedStock, setSelectedStock] = useState(null);

    const load = useCallback(async ({ refresh = false, quiet = false } = {}) => {
        if (!quiet) {
            setError(null);
            if (refresh) setRefreshing(true);
            else setLoading(true);
        }
        try {
            setScan(await fetchScreener());
            setError(null);
        } catch (err) {
            setError(err.message);
        } finally {
            if (!quiet) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        if (scan?.status !== 'running') return undefined;
        const timer = setInterval(() => load({ quiet: true }), 2000);
        return () => clearInterval(timer);
    }, [scan?.status, load]);

    const handleStart = async () => {
        setStarting(true);
        setError(null);
        try {
            const result = await startScreener((scan?.results?.length ?? 0) > 0);
            if (!result.started && result.reason) message.info(result.reason);
            await load({ quiet: true });
        } catch (err) {
            setError(err.message);
            message.error(err.message);
        } finally {
            setStarting(false);
        }
    };

    const setFilter = (key, value) => {
        setActivePreset(null);
        setFilters((previous) => ({ ...previous, [key]: value }));
    };
    const applyPreset = (preset) => {
        setActivePreset(preset.id);
        setFilters({ ...DEFAULT_FILTERS, ...preset.filters });
    };
    const resetFilters = () => {
        setActivePreset(null);
        setFilters(DEFAULT_FILTERS);
    };

    const results = scan?.results ?? [];
    const shown = useMemo(() => applyFilters(results, filters), [results, filters]);
    const movement = useMemo(() => summarizeBreadth(results), [results]);
    const asOf = useMemo(
        () => results.reduce((latest, row) => (row.metrics?.asOf > latest ? row.metrics.asOf : latest), ''),
        [results]
    );
    const recentlyScreened = results.slice(-5).reverse();
    const running = scan?.status === 'running';
    const progress = scan?.total > 0 ? Math.round((scan.done / scan.total) * 100) : 0;
    const activeFilterCount = [
        filters.text,
        filters.minPrice,
        filters.maxPrice,
        filters.minChange,
        filters.maxChange,
        filters.minReturn,
        filters.maxReturn,
        filters.withinHighPercent,
        filters.aboveSma50,
        filters.aboveSma200,
        filters.rsiMin,
        filters.rsiMax,
        filters.minAvgVolume,
        filters.minVolumeRatio,
    ].filter((value) => value !== null && value !== '' && value !== false && value !== undefined).length;

    const columns = [
        {
            title: 'Stock',
            key: 'stock',
            width: 220,
            sorter: (a, b) => a.symbol.localeCompare(b.symbol),
            render: (_, row) => (
                <div className="qs-screener-stock-cell">
                    <Text strong>{row.symbol}</Text>
                    <Text className="qs-screener-company-name" type="secondary">{row.name}</Text>
                    <Text className="qs-screener-eod-date" type="secondary">
                        EOD · {dayjs(row.metrics.asOf).format('DD MMM YYYY')}
                    </Text>
                </div>
            ),
        },
        {
            title: 'Close',
            key: 'close',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.lastClose, b.metrics.lastClose),
            render: (_, row) => `₹${number(row.metrics.lastClose)}`,
        },
        returnColumn('1D', 'changePercent'),
        returnColumn('1M', 'ret1M'),
        returnColumn('3M', 'ret3M'),
        {
            title: '20D avg volume',
            key: 'avgVolume20',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.avgVolume20, b.metrics.avgVolume20),
            render: (_, row) => (
                <div className="qs-screener-volume-cell">
                    <Text>{wholeNumber(row.metrics.avgVolume20)}</Text>
                    <Text type="secondary">{isNumber(row.metrics.volumeRatio) ? `${row.metrics.volumeRatio}× vs avg` : 'Ratio unavailable'}</Text>
                </div>
            ),
        },
        {
            title: 'Sector',
            key: 'sector',
            render: () => <Text type="secondary" title="Sector is not provided by the existing screener API">Not provided</Text>,
        },
        {
            title: 'RSI (14)',
            key: 'rsi14',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.rsi14, b.metrics.rsi14),
            render: (_, row) => (isNumber(row.metrics.rsi14) ? row.metrics.rsi14 : '—'),
        },
        {
            title: '50D trend',
            key: 'aboveSma50',
            align: 'center',
            sorter: (a, b) => compare(a.metrics.aboveSma50 === null ? null : Number(a.metrics.aboveSma50), b.metrics.aboveSma50 === null ? null : Number(b.metrics.aboveSma50)),
            render: (_, row) => trendTag(row.metrics.aboveSma50),
        },
        {
            title: '200D trend',
            key: 'aboveSma200',
            align: 'center',
            sorter: (a, b) => compare(a.metrics.aboveSma200 === null ? null : Number(a.metrics.aboveSma200), b.metrics.aboveSma200 === null ? null : Number(b.metrics.aboveSma200)),
            render: (_, row) => trendTag(row.metrics.aboveSma200),
        },
        {
            title: 'From available high',
            key: 'fromHighPercent',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.fromHighPercent, b.metrics.fromHighPercent),
            render: (_, row) => percent(row.metrics.fromHighPercent),
        },
        {
            title: '',
            key: 'details',
            align: 'right',
            width: 90,
            render: (_, row) => (
                <Button
                    type="link"
                    size="small"
                    icon={<EyeOutlined />}
                    aria-label={`View details for ${row.symbol}`}
                    onClick={() => setSelectedStock(row)}
                >
                    Details
                </Button>
            ),
        },
    ];

    const scanTimestamp = scan?.status === 'running' ? scan.startedAt : scan?.finishedAt;

    return (
        <div className="qs-content qs-screener-page fade-in">
            <header className="qs-screener-header">
                <div>
                    <Title level={2}>Stock Screener</Title>
                    <Text type="secondary">Discover and compare tracked NSE stocks using verified end-of-day metrics</Text>
                </div>
                <Space wrap>
                    <EducationHelpButton onNavigate={onNavigate} lesson="indicators" label="How screening works" />
                    <Button
                        aria-label="Refresh screener results"
                        icon={<ReloadOutlined />}
                        loading={refreshing}
                        onClick={() => load({ refresh: true })}
                    >
                        Refresh results
                    </Button>
                    <Button type="primary" loading={running || starting} onClick={handleStart}>
                        {results.length > 0 ? 'Rescan market' : 'Scan market'}
                    </Button>
                </Space>
            </header>

            <Alert
                className="qs-screener-disclosure"
                type="info"
                showIcon
                message={asOf
                    ? `Upstox end-of-day data · latest result ${dayjs(asOf).format('DD MMM YYYY')} · not live`
                    : 'Upstox end-of-day data · not a live feed'}
                description="This screen covers the existing tracked NSE large-cap universe and your NSE holdings. It is not the full exchange or a recommendation."
            />

            {error ? (
                <Alert
                    type={scan ? 'warning' : 'error'}
                    showIcon
                    message={scan ? 'Could not refresh screener results' : 'Could not reach the screener'}
                    description={scan ? `Showing the last retrieved scan. ${error}` : error}
                    action={<Button size="small" onClick={() => load({ refresh: true })}>Retry</Button>}
                />
            ) : null}

            {loading && !scan ? (
                <Card className="qs-screener-loading"><Skeleton active paragraph={{ rows: 7 }} /></Card>
            ) : scan ? (
                <>
                    {scan.status === 'running' ? (
                        <Card className="qs-screener-progress-card">
                            <div className="qs-screener-progress-heading">
                                <div>
                                    <Text strong>Market scan in progress</Text>
                                    <Text type="secondary">
                                        {scan.done} of {scan.total} symbols checked. The first run may take a few minutes while the NSE list and daily history are retrieved.
                                    </Text>
                                </div>
                                <Text strong>{progress}%</Text>
                            </div>
                            <Progress percent={progress} showInfo={false} />
                        </Card>
                    ) : null}

                    {scan.status === 'error' ? (
                        <Alert className="qs-screener-inline-alert" type="error" showIcon message="The scan stopped" description={scan.error} />
                    ) : null}

                    {(scan.failed?.length ?? 0) > 0 ? (
                        <Alert
                            className="qs-screener-inline-alert"
                            type="warning"
                            showIcon
                            message={`${scan.failed.length} symbol(s) could not be scanned`}
                            description={scan.failed.map((item) => `${item.symbol}: ${item.reason}`).join(' · ')}
                        />
                    ) : null}

                    <section className="qs-screener-section">
                        <div className="qs-screener-section-heading">
                            <div>
                                <Title level={4}>Market overview</Title>
                                <Text type="secondary">Movement among stocks with available scan metrics</Text>
                            </div>
                            {statusTag(scan.status)}
                        </div>
                        <Row gutter={[12, 12]} className="qs-screener-stat-grid">
                            <Col xs={12} xl={6}>
                                <Card className="qs-screener-stat-card">
                                    <Text type="secondary">Tracked universe</Text>
                                    <strong>{scan.total > 0 ? scan.total : '—'}</strong>
                                    <Text type="secondary">Universe size from the existing scan</Text>
                                </Card>
                            </Col>
                            <Col xs={12} xl={6}>
                                <Card className="qs-screener-stat-card">
                                    <Text type="secondary">Stocks with metrics</Text>
                                    <strong>{results.length}</strong>
                                    <Text type="secondary">{scan.done ?? 0} symbols processed</Text>
                                </Card>
                            </Col>
                            <Col xs={12} xl={6}>
                                <Card className="qs-screener-stat-card">
                                    <Text type="secondary">Advancing</Text>
                                    <strong className="is-positive">{movement.advancing}</strong>
                                    <Text type="secondary">Positive daily change</Text>
                                </Card>
                            </Col>
                            <Col xs={12} xl={6}>
                                <Card className="qs-screener-stat-card">
                                    <Text type="secondary">Declining</Text>
                                    <strong className="is-negative">{movement.declining}</strong>
                                    <Text type="secondary">Negative daily change</Text>
                                </Card>
                            </Col>
                        </Row>
                        <Text className="qs-screener-breadth-note" type="secondary">
                            Tracked-sample breadth: {movement.advancing} advancing · {movement.declining} declining · {movement.unchanged} unchanged.
                            {movement.unavailable ? ` ${movement.unavailable} rows have no daily change value.` : ''} Not a market-wide exchange count.
                        </Text>

                        <div className="qs-screener-overview-grid">
                            <Card
                                title="Recently screened"
                                className="qs-screener-overview-card"
                                extra={<Text type="secondary">{recentlyScreened.length} latest returned</Text>}
                            >
                                {recentlyScreened.length ? (
                                    <div className="qs-screener-recent-list">
                                        {recentlyScreened.map((row) => (
                                            <Button
                                                key={row.symbol}
                                                type="text"
                                                className="qs-screener-recent-row"
                                                onClick={() => setSelectedStock(row)}
                                            >
                                                <span>
                                                    <Text strong>{row.symbol}</Text>
                                                    <Text type="secondary">{row.name}</Text>
                                                </span>
                                                <span className="qs-screener-recent-metrics">
                                                    <Text>₹{number(row.metrics.lastClose)}</Text>
                                                    <Text style={{ color: tone(row.metrics.changePercent) }}>
                                                        {percent(row.metrics.changePercent)}
                                                    </Text>
                                                </span>
                                            </Button>
                                        ))}
                                    </div>
                                ) : (
                                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Run a scan to see returned stocks here." />
                                )}
                            </Card>
                            <Card title="Latest scan" className="qs-screener-overview-card">
                                <div className="qs-screener-last-scan">
                                    <div>{statusTag(scan.status)}</div>
                                    <Text strong>
                                        {scanTimestamp
                                            ? dayjs(scanTimestamp).format('DD MMM YYYY · HH:mm')
                                            : 'No completed scan yet'}
                                    </Text>
                                    <Text type="secondary">
                                        {asOf ? `Latest price date: ${dayjs(asOf).format('DD MMM YYYY')}` : 'No EOD prices returned yet'}
                                    </Text>
                                    {scan.source ? <Text type="secondary">{scan.source}</Text> : null}
                                </div>
                            </Card>
                        </div>
                    </section>

                    <section className="qs-screener-section">
                        <div className="qs-screener-section-heading">
                            <div>
                                <Title level={4}>Advanced filters</Title>
                                <Text type="secondary">Combine available price, return, volume, and technical filters</Text>
                            </div>
                            <Button aria-label="Reset screener filters" icon={<SearchOutlined />} onClick={resetFilters}>
                                Reset filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
                            </Button>
                        </div>
                        <Card className="qs-screener-filter-card">
                            <div className="qs-screener-presets">
                                <Text type="secondary">Quick screens</Text>
                                <Space wrap>
                                    {PRESETS.map((preset) => (
                                        <Tag.CheckableTag
                                            key={preset.id}
                                            checked={activePreset === preset.id}
                                            onChange={(checked) => (checked ? applyPreset(preset) : resetFilters())}
                                        >
                                            {preset.label}
                                        </Tag.CheckableTag>
                                    ))}
                                </Space>
                            </div>
                            <Row gutter={[12, 14]}>
                                <Col xs={24} md={12} xl={8}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-search">Symbol or company</label>
                                    <Input
                                        id="screener-search"
                                        allowClear
                                        placeholder="Search symbol or company name"
                                        value={filters.text}
                                        onChange={(event) => setFilter('text', event.target.value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-min-price">Minimum close (₹)</label>
                                    <InputNumber
                                        id="screener-min-price"
                                        aria-label="Minimum close price"
                                        min={0}
                                        placeholder="No minimum"
                                        value={filters.minPrice}
                                        onChange={(value) => setFilter('minPrice', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-max-price">Maximum close (₹)</label>
                                    <InputNumber
                                        id="screener-max-price"
                                        aria-label="Maximum close price"
                                        min={0}
                                        placeholder="No maximum"
                                        value={filters.maxPrice}
                                        onChange={(value) => setFilter('maxPrice', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-min-change">Minimum daily change (%)</label>
                                    <InputNumber
                                        id="screener-min-change"
                                        aria-label="Minimum daily change percentage"
                                        placeholder="No minimum"
                                        value={filters.minChange}
                                        onChange={(value) => setFilter('minChange', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-max-change">Maximum daily change (%)</label>
                                    <InputNumber
                                        id="screener-max-change"
                                        aria-label="Maximum daily change percentage"
                                        placeholder="No maximum"
                                        value={filters.maxChange}
                                        onChange={(value) => setFilter('maxChange', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-period">Return period</label>
                                    <Select
                                        id="screener-period"
                                        value={filters.period}
                                        onChange={(value) => setFilter('period', value)}
                                        options={['1M', '3M', '6M', '1Y'].map((period) => ({ value: period, label: `${period} return` }))}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-min-return">Minimum return (%)</label>
                                    <InputNumber
                                        id="screener-min-return"
                                        aria-label="Minimum historical return"
                                        placeholder="No minimum"
                                        value={filters.minReturn}
                                        onChange={(value) => setFilter('minReturn', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-max-return">Maximum return (%)</label>
                                    <InputNumber
                                        id="screener-max-return"
                                        aria-label="Maximum historical return"
                                        placeholder="No maximum"
                                        value={filters.maxReturn}
                                        onChange={(value) => setFilter('maxReturn', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-min-volume">20-day avg volume min</label>
                                    <InputNumber
                                        id="screener-min-volume"
                                        aria-label="Minimum 20-day average volume"
                                        min={0}
                                        placeholder="No minimum"
                                        value={filters.minAvgVolume}
                                        onChange={(value) => setFilter('minAvgVolume', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-min-volume-ratio">Volume vs average min (×)</label>
                                    <InputNumber
                                        id="screener-min-volume-ratio"
                                        aria-label="Minimum volume ratio"
                                        min={0}
                                        placeholder="No minimum"
                                        value={filters.minVolumeRatio}
                                        onChange={(value) => setFilter('minVolumeRatio', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-rsi-min">RSI (14) minimum</label>
                                    <InputNumber
                                        id="screener-rsi-min"
                                        aria-label="Minimum RSI"
                                        min={0}
                                        max={100}
                                        placeholder="No minimum"
                                        value={filters.rsiMin}
                                        onChange={(value) => setFilter('rsiMin', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-rsi-max">RSI (14) maximum</label>
                                    <InputNumber
                                        id="screener-rsi-max"
                                        aria-label="Maximum RSI"
                                        min={0}
                                        max={100}
                                        placeholder="No maximum"
                                        value={filters.rsiMax}
                                        onChange={(value) => setFilter('rsiMax', value)}
                                    />
                                </Col>
                                <Col xs={12} md={6} xl={4}>
                                    <label className="qs-screener-filter-label" htmlFor="screener-high-distance">Within % of available high</label>
                                    <InputNumber
                                        id="screener-high-distance"
                                        aria-label="Maximum distance from available period high"
                                        min={0}
                                        max={100}
                                        placeholder="No limit"
                                        value={filters.withinHighPercent}
                                        onChange={(value) => setFilter('withinHighPercent', value)}
                                    />
                                </Col>
                            </Row>
                            <div className="qs-screener-filter-checkboxes">
                                <Checkbox checked={filters.aboveSma50} onChange={(event) => setFilter('aboveSma50', event.target.checked)}>
                                    Above 50-day average
                                </Checkbox>
                                <Checkbox checked={filters.aboveSma200} onChange={(event) => setFilter('aboveSma200', event.target.checked)}>
                                    Above 200-day average
                                </Checkbox>
                            </div>
                            <div className="qs-screener-data-limit">
                                <Tag color="gold">Unavailable fields</Tag>
                                <Text type="secondary">Sector and market capitalization are not returned by the existing screener API and cannot be filtered.</Text>
                            </div>
                        </Card>
                    </section>

                    <section className="qs-screener-section">
                        <div className="qs-screener-section-heading">
                            <div>
                                <Title level={4}>Screen results</Title>
                                <Text type="secondary">
                                    {results.length
                                        ? `${shown.length} matching of ${results.length} stocks with returned metrics`
                                        : 'No stock metrics are available yet'}
                                </Text>
                            </div>
                            {results.length ? <Tag color="blue">{shown.length} matches</Tag> : null}
                        </div>
                        <Card className="qs-screener-results-card">
                            {shown.length ? (
                                <Table
                                    rowKey="symbol"
                                    size="middle"
                                    columns={columns}
                                    dataSource={shown}
                                    pagination={{
                                        pageSize: 15,
                                        showSizeChanger: false,
                                        showTotal: (total, range) => `${range[0]}–${range[1]} of ${total} stocks`,
                                    }}
                                    scroll={{ x: 1380 }}
                                />
                            ) : (
                                <div className="qs-screener-empty">
                                    {results.length ? (
                                        <Empty description="No stocks match the current filters. Adjust or reset filters." />
                                    ) : running ? (
                                        <Empty description="The scan is running. Results will appear as daily price history is processed." />
                                    ) : scan.status === 'idle' ? (
                                        <Empty description="No scan has been run yet. Start the existing NSE scan to load real stock metrics." />
                                    ) : (
                                        <Empty description="The last scan returned no stocks with usable metrics." />
                                    )}
                                </div>
                            )}
                        </Card>
                    </section>
                </>
            ) : (
                <Card className="qs-screener-loading"><Skeleton active paragraph={{ rows: 7 }} /></Card>
            )}

            <DetailsModal stock={selectedStock} onClose={() => setSelectedStock(null)} onNavigate={onNavigate} />
        </div>
    );
}
