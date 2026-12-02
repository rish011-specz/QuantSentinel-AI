// src/features/screener/ScreenerPage.jsx
// Screener: scans NSE large caps (and your holdings) on real daily closes. Filters run instantly in the browser.
// A screen is a list of stocks matching rules, not a recommendation.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Checkbox,
    Col,
    Empty,
    Input,
    InputNumber,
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
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { fetchScreener, startScreener } from './screenerApi';
import { DEFAULT_FILTERS, PRESETS, applyFilters } from './filters';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';

const number = (value) => Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (value) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}%`);
const tone = (value) => (value === null || value === undefined || value === 0 ? undefined : value > 0 ? GREEN : RED);
const compare = (a, b) => (a ?? -Infinity) === (b ?? -Infinity) ? 0 : (a ?? -Infinity) < (b ?? -Infinity) ? -1 : 1;

function returnColumn(title, key) {
    return {
        title,
        key,
        align: 'right',
        sorter: (a, b) => compare(a.metrics[key], b.metrics[key]),
        render: (_, row) => <span style={{ color: tone(row.metrics[key]) }}>{percent(row.metrics[key])}</span>,
    };
}

function trendTag(value) {
    if (value === null || value === undefined) return <Text type="secondary">—</Text>;
    return value ? <Tag color="green">Above</Tag> : <Tag color="red">Below</Tag>;
}

export default function ScreenerPage() {
    const [scan, setScan] = useState(null);
    const [error, setError] = useState(null);
    const [filters, setFilters] = useState(DEFAULT_FILTERS);

    const load = useCallback(async () => {
        try {
            setScan(await fetchScreener());
            setError(null);
        } catch (err) {
            setError(err.message);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        if (scan?.status !== 'running') return undefined;
        const timer = setInterval(load, 2000);
        return () => clearInterval(timer);
    }, [scan?.status, load]);

    const handleStart = async (force) => {
        try {
            const result = await startScreener(force);
            if (!result.started && result.reason) message.info(result.reason);
            await load();
        } catch (err) {
            message.error(err.message);
        }
    };

    const setFilter = (key, value) => setFilters((previous) => ({ ...previous, [key]: value }));
    const applyPreset = (preset) => setFilters({ ...DEFAULT_FILTERS, ...preset.filters });

    const results = scan?.results ?? [];
    const shown = useMemo(() => applyFilters(results, filters), [results, filters]);
    const asOf = useMemo(
        () => results.reduce((latest, row) => (row.metrics.asOf > latest ? row.metrics.asOf : latest), ''),
        [results]
    );

    const columns = [
        {
            title: 'Stock',
            key: 'stock',
            sorter: (a, b) => a.symbol.localeCompare(b.symbol),
            render: (_, row) => (
                <div>
                    <Text strong>{row.symbol}</Text>
                    <div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {row.name}
                        </Text>
                    </div>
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
        returnColumn('6M', 'ret6M'),
        returnColumn('1Y', 'ret1Y'),
        {
            title: 'From 52w high',
            key: 'fromHighPercent',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.fromHighPercent, b.metrics.fromHighPercent),
            render: (_, row) => percent(row.metrics.fromHighPercent),
        },
        {
            title: 'RSI (14)',
            key: 'rsi14',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.rsi14, b.metrics.rsi14),
            render: (_, row) => (row.metrics.rsi14 === null ? '—' : row.metrics.rsi14),
        },
        { title: '50-day avg', key: 'sma50', align: 'center', render: (_, row) => trendTag(row.metrics.aboveSma50) },
        { title: '200-day avg', key: 'sma200', align: 'center', render: (_, row) => trendTag(row.metrics.aboveSma200) },
        {
            title: 'Volume vs avg',
            key: 'volumeRatio',
            align: 'right',
            sorter: (a, b) => compare(a.metrics.volumeRatio, b.metrics.volumeRatio),
            render: (_, row) => (row.metrics.volumeRatio === null ? '—' : `${row.metrics.volumeRatio}x`),
        },
    ];

    const running = scan?.status === 'running';
    const progress = scan && scan.total > 0 ? Math.round((scan.done / scan.total) * 100) : 0;

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <Title level={3} style={{ margin: 0 }}>
                    Stock Screener
                </Title>
                <Space>
                    <Button icon={<ReloadOutlined />} onClick={load}>
                        Refresh
                    </Button>
                    <Button type="primary" onClick={() => handleStart(results.length > 0)} loading={running}>
                        {results.length > 0 ? 'Rescan market' : 'Scan market'}
                    </Button>
                </Space>
            </div>

            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message={asOf ? `End-of-day data as of ${dayjs(asOf).format('DD MMM YYYY')}. No live feed.` : 'End-of-day data from Upstox. No live feed.'}
                description="A screen lists stocks that match your rules. It is not a recommendation. Educational information only, not investment advice. The list is about 50 NSE large caps plus your own holdings."
            />

            {error ? (
                <Alert type="error" showIcon message="Could not reach the screener" description={error} action={<Button size="small" onClick={load}>Retry</Button>} />
            ) : !scan ? (
                <Card>
                    <Skeleton active paragraph={{ rows: 6 }} />
                </Card>
            ) : (
                <>
                    {running ? (
                        <Card size="small" style={{ marginBottom: 16 }}>
                            <Text>
                                Scanning {scan.done} of {scan.total} stocks… The first scan also downloads the NSE stock list and can take a few minutes.
                            </Text>
                            <Progress percent={progress} />
                        </Card>
                    ) : null}

                    {scan.status === 'error' ? (
                        <Alert type="error" showIcon style={{ marginBottom: 16 }} message="The scan stopped" description={scan.error} />
                    ) : null}

                    {scan.failed.length > 0 ? (
                        <Alert
                            type="warning"
                            showIcon
                            style={{ marginBottom: 16 }}
                            message={`${scan.failed.length} stock(s) could not be scanned`}
                            description={scan.failed.map((item) => `${item.symbol}: ${item.reason}`).join(' | ')}
                        />
                    ) : null}

                    {results.length === 0 && !running ? (
                        <Card>
                            <Empty description="No scan yet. Press Scan market. The first scan can take a few minutes, and later scans reuse saved prices." />
                        </Card>
                    ) : (
                        <>
                            <Card size="small" title="Filters" style={{ marginBottom: 16 }}>
                                <div style={{ marginBottom: 12 }}>
                                    <Text type="secondary" style={{ marginRight: 8 }}>
                                        Quick screens:
                                    </Text>
                                    {PRESETS.map((preset) => (
                                        <Tag.CheckableTag key={preset.id} checked={false} onChange={() => applyPreset(preset)}>
                                            {preset.label}
                                        </Tag.CheckableTag>
                                    ))}
                                    <Button size="small" onClick={() => setFilters(DEFAULT_FILTERS)}>
                                        Clear all
                                    </Button>
                                </div>
                                <Row gutter={[12, 12]}>
                                    <Col xs={24} md={8}>
                                        <Input allowClear placeholder="Search symbol or name" value={filters.text} onChange={(e) => setFilter('text', e.target.value)} />
                                    </Col>
                                    <Col xs={24} md={16}>
                                        <Space wrap>
                                            <Select
                                                value={filters.period}
                                                onChange={(value) => setFilter('period', value)}
                                                style={{ width: 110 }}
                                                options={['1M', '3M', '6M', '1Y'].map((p) => ({ value: p, label: `${p} return` }))}
                                            />
                                            <InputNumber placeholder="min %" value={filters.minReturn} onChange={(v) => setFilter('minReturn', v)} style={{ width: 100 }} />
                                            <InputNumber placeholder="max %" value={filters.maxReturn} onChange={(v) => setFilter('maxReturn', v)} style={{ width: 100 }} />
                                        </Space>
                                    </Col>
                                    <Col xs={24}>
                                        <Space wrap size="large">
                                            <Space>
                                                <Text type="secondary">Within % of 52w high</Text>
                                                <InputNumber min={0} max={100} value={filters.withinHighPercent} onChange={(v) => setFilter('withinHighPercent', v)} style={{ width: 90 }} />
                                            </Space>
                                            <Space>
                                                <Text type="secondary">RSI</Text>
                                                <InputNumber min={0} max={100} placeholder="min" value={filters.rsiMin} onChange={(v) => setFilter('rsiMin', v)} style={{ width: 80 }} />
                                                <InputNumber min={0} max={100} placeholder="max" value={filters.rsiMax} onChange={(v) => setFilter('rsiMax', v)} style={{ width: 80 }} />
                                            </Space>
                                            <Space>
                                                <Text type="secondary">Volume at least</Text>
                                                <InputNumber min={0} value={filters.minVolumeRatio} onChange={(v) => setFilter('minVolumeRatio', v)} style={{ width: 80 }} addonAfter="x" />
                                            </Space>
                                            <Checkbox checked={filters.aboveSma50} onChange={(e) => setFilter('aboveSma50', e.target.checked)}>
                                                Above 50-day average
                                            </Checkbox>
                                            <Checkbox checked={filters.aboveSma200} onChange={(e) => setFilter('aboveSma200', e.target.checked)}>
                                                Above 200-day average
                                            </Checkbox>
                                        </Space>
                                    </Col>
                                </Row>
                            </Card>

                            <Card size="small">
                                <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
                                    Showing {shown.length} of {results.length} stocks. A stock missing the data for an active filter (for example, less than a year of history for a 1Y return) is left out. Click a column title to sort.
                                </Text>
                                {shown.length === 0 ? (
                                    <Empty description="No stocks match these filters." />
                                ) : (
                                    <Table rowKey="symbol" size="small" columns={columns} dataSource={shown} pagination={{ pageSize: 15, showSizeChanger: false }} scroll={{ x: 1100 }} />
                                )}
                            </Card>
                        </>
                    )}
                </>
            )}
        </div>
    );
}