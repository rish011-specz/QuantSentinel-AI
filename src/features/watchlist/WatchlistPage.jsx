import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Descriptions,
    Empty,
    Input,
    Modal,
    Popconfirm,
    Skeleton,
    Space,
    Statistic,
    Select,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import {
    DeleteOutlined,
    EyeOutlined,
    PlusOutlined,
    ReloadOutlined,
} from '@ant-design/icons';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import dayjs from 'dayjs';
import { fetchStock } from '../marketdata/dataApi';
import { normalizeWatchlistSymbol, readWatchlists, writeWatchlists } from './watchlistStorage';
import './watchlist.css';

const { Title, Text } = Typography;

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const formatNumber = (value) => (isNumber(value)
    ? value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '—');
const formatWhole = (value) => (isNumber(value) ? Math.round(value).toLocaleString('en-IN') : '—');
const formatPercent = (value) => (isNumber(value) ? `${value > 0 ? '+' : ''}${value}%` : '—');
const movementColor = (value) => (
    !isNumber(value) || value === 0 ? undefined : value > 0 ? 'var(--accent-green)' : 'var(--accent-red)'
);

async function loadQuote(symbol) {
    try {
        return { symbol, data: await fetchStock(symbol, '3M'), error: null };
    } catch (error) {
        return { symbol, data: null, error: error.message };
    }
}

function readInitialWatchlists() {
    try {
        return { ...readWatchlists(), error: null };
    } catch (error) {
        return { lists: [{ id: 'main', name: 'Main', symbols: [] }], activeId: 'main', error: error.message };
    }
}

function MiniPriceChart({ candles, symbol }) {
    if (!Array.isArray(candles) || candles.length < 2) {
        return <Text type="secondary">Not available</Text>;
    }
    const positive = candles[candles.length - 1].close >= candles[0].close;
    const color = positive ? 'var(--accent-green)' : 'var(--accent-red)';
    return (
        <div className="qs-watchlist-sparkline" role="img" aria-label={`${symbol} three-month EOD close chart`}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={candles}>
                    <Area
                        type="monotone"
                        dataKey="close"
                        stroke={color}
                        fill={color}
                        fillOpacity={0.12}
                        strokeWidth={1.8}
                        isAnimationActive={false}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

function StockDetails({ quote, onClose }) {
    if (!quote?.data) return null;
    const { data } = quote;
    const stats = data.stats;
    return (
        <Modal
            open
            title={<Space><Text strong>{data.symbol}</Text><Text type="secondary">{data.name}</Text></Space>}
            onCancel={onClose}
            footer={<Button onClick={onClose}>Close</Button>}
            width={680}
            destroyOnHidden
        >
            <Alert
                type="info"
                showIcon
                className="qs-watchlist-detail-note"
                message={`End-of-day close · ${dayjs(stats.asOf).format('DD MMM YYYY')}`}
                description={data.note || data.source || 'Prices are end-of-day, not live.'}
            />
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
                <Descriptions.Item label="Latest close">₹{formatNumber(stats.lastClose)}</Descriptions.Item>
                <Descriptions.Item label="1-day change">
                    <Text style={{ color: movementColor(stats.change) }}>
                        {formatNumber(stats.change)} ({formatPercent(stats.changePercent)})
                    </Text>
                </Descriptions.Item>
                <Descriptions.Item label="20-day average volume">{formatWhole(stats.avgVolume20)}</Descriptions.Item>
                <Descriptions.Item label="Available-period high">₹{formatNumber(stats.high52)}</Descriptions.Item>
                <Descriptions.Item label="Available-period low">₹{formatNumber(stats.low52)}</Descriptions.Item>
                <Descriptions.Item label="Sector">Not provided by this feed</Descriptions.Item>
                <Descriptions.Item label="1-month return">{formatPercent(stats.returns?.['1M'])}</Descriptions.Item>
                <Descriptions.Item label="3-month return">{formatPercent(stats.returns?.['3M'])}</Descriptions.Item>
            </Descriptions>
        </Modal>
    );
}

export default function WatchlistPage({ onNavigate }) {
    const [initial] = useState(readInitialWatchlists);
    const [watchlists, setWatchlists] = useState(initial.lists);
    const [activeListId, setActiveListId] = useState(initial.activeId);
    const [storageError, setStorageError] = useState(initial.error);
    const [quotes, setQuotes] = useState({});
    const [query, setQuery] = useState('');
    const [newSymbol, setNewSymbol] = useState('');
    const [newListName, setNewListName] = useState('');
    const [adding, setAdding] = useState(false);
    const activeList = watchlists.find((list) => list.id === activeListId) || watchlists[0];
    const symbols = activeList?.symbols ?? [];
    const [loading, setLoading] = useState(symbols.length > 0);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedQuote, setSelectedQuote] = useState(null);
    const [messageApi, contextHolder] = message.useMessage();
    const quoteCache = useRef({});

    useEffect(() => {
        let cancelled = false;
        const missing = symbols.filter((symbol) => !Object.hasOwn(quoteCache.current, symbol));
        if (missing.length === 0) {
            setLoading(false);
            return undefined;
        }

        setLoading(true);
        Promise.all(missing.map(loadQuote)).then((results) => {
            if (cancelled) return;
            const next = { ...quoteCache.current };
            results.forEach((result) => { next[result.symbol] = result; });
            quoteCache.current = next;
            setQuotes(next);
            setLoading(false);
        });
        return () => { cancelled = true; };
    }, [symbols]);

    const handleAdd = async () => {
        let symbol;
        try {
            symbol = normalizeWatchlistSymbol(newSymbol);
        } catch (error) {
            messageApi.error(error.message);
            return;
        }
        if (symbols.includes(symbol)) {
            messageApi.info(`${symbol} is already in your watchlist.`);
            return;
        }

        setAdding(true);
        const result = await loadQuote(symbol);
        if (result.error) {
            messageApi.error(`Could not add ${symbol}: ${result.error}`);
            setAdding(false);
            return;
        }
        try {
            const nextLists = watchlists.map((list) => (
                list.id === activeListId ? { ...list, symbols: [...symbols, symbol] } : list
            ));
            writeWatchlists({ lists: nextLists, activeId: activeListId });
            setWatchlists(nextLists);
            setStorageError(null);
            quoteCache.current = { ...quoteCache.current, [symbol]: result };
            setQuotes((previous) => ({ ...previous, [symbol]: result }));
            setNewSymbol('');
            messageApi.success(`${symbol} added to your browser-local watchlist.`);
        } catch (error) {
            setStorageError(error.message);
            messageApi.error(error.message);
        } finally {
            setAdding(false);
        }
    };

    const handleRemove = (symbol) => {
        const next = symbols.filter((item) => item !== symbol);
        try {
            const nextLists = watchlists.map((list) => (
                list.id === activeListId ? { ...list, symbols: next } : list
            ));
            writeWatchlists({ lists: nextLists, activeId: activeListId });
            setWatchlists(nextLists);
            setStorageError(null);
            setQuotes((previous) => {
                const remaining = { ...previous };
                delete remaining[symbol];
                return remaining;
            });
            const remainingCache = { ...quoteCache.current };
            delete remainingCache[symbol];
            quoteCache.current = remainingCache;
        } catch (error) {
            setStorageError(error.message);
            messageApi.error(error.message);
        }
    };

    const handleCreateList = () => {
        const name = newListName.trim();
        if (!name || name.length > 32) {
            messageApi.warning('Enter a watchlist name between 1 and 32 characters.');
            return;
        }
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'watchlist';
        const suffix = Date.now().toString(36);
        let id = `${slug}-${suffix}`;
        let duplicate = 1;
        while (watchlists.some((list) => list.id === id)) {
            id = `${slug}-${suffix}-${duplicate}`;
            duplicate += 1;
        }
        const nextLists = [...watchlists, { id, name, symbols: [] }];
        try {
            writeWatchlists({ lists: nextLists, activeId: id });
            setWatchlists(nextLists);
            setActiveListId(id);
            setNewListName('');
            setStorageError(null);
        } catch (error) {
            setStorageError(error.message);
            messageApi.error(error.message);
        }
    };

    const handleDeleteList = () => {
        if (watchlists.length <= 1) {
            messageApi.warning('Keep at least one watchlist.');
            return;
        }
        const nextLists = watchlists.filter((list) => list.id !== activeListId);
        const nextActiveId = nextLists[0].id;
        try {
            writeWatchlists({ lists: nextLists, activeId: nextActiveId });
            setWatchlists(nextLists);
            setActiveListId(nextActiveId);
            setStorageError(null);
        } catch (error) {
            setStorageError(error.message);
            messageApi.error(error.message);
        }
    };

    const handleRefresh = useCallback(async () => {
        if (symbols.length === 0) return;
        setRefreshing(true);
        const results = await Promise.all(symbols.map(loadQuote));
        const next = { ...quoteCache.current };
        results.forEach((result) => { next[result.symbol] = result; });
        quoteCache.current = next;
        setQuotes(next);
        setRefreshing(false);
        const failed = results.filter((result) => result.error).length;
        if (failed) messageApi.warning(`${failed} stock quote${failed === 1 ? '' : 's'} could not be refreshed.`);
        else messageApi.success('Watchlist EOD data refreshed.');
    }, [messageApi, symbols]);

    const rows = useMemo(() => symbols
        .map((symbol) => quotes[symbol] || { symbol, data: null, error: null })
        .filter((quote) => {
            const needle = query.trim().toLowerCase();
            return !needle || quote.symbol.toLowerCase().includes(needle)
                || quote.data?.name?.toLowerCase().includes(needle);
        }), [symbols, quotes, query]);
    const availableQuotes = symbols.map((symbol) => quotes[symbol]).filter((quote) => quote?.data);
    const advancing = availableQuotes.filter((quote) => quote.data.stats.changePercent > 0).length;
    const declining = availableQuotes.filter((quote) => quote.data.stats.changePercent < 0).length;
    const unchanged = availableQuotes.filter((quote) => quote.data.stats.changePercent === 0).length;
    const recentlyAdded = symbols.slice(-3).reverse();
    const latestDate = availableQuotes
        .map((quote) => quote.data.stats.asOf)
        .filter(Boolean)
        .sort()
        .pop();

    const columns = [
        {
            title: 'Stock',
            key: 'stock',
            sorter: (a, b) => (a.data?.name || a.symbol).localeCompare(b.data?.name || b.symbol),
            render: (_, quote) => (
                <div className="qs-watchlist-stock">
                    <Text strong>{quote.data?.name || quote.symbol}</Text>
                    <Text type="secondary">{quote.symbol} · NSE</Text>
                </div>
            ),
        },
        {
            title: 'Last close',
            key: 'price',
            align: 'right',
            sorter: (a, b) => (a.data?.stats.lastClose ?? -Infinity) - (b.data?.stats.lastClose ?? -Infinity),
            render: (_, quote) => quote.data ? (
                <div className="qs-watchlist-number">
                    <Text strong>₹{formatNumber(quote.data.stats.lastClose)}</Text>
                    <Text type="secondary">{dayjs(quote.data.stats.asOf).format('DD MMM YYYY')} · EOD</Text>
                </div>
            ) : <Tag color={quote.error ? 'red' : 'default'}>{quote.error ? 'Unavailable' : 'Loading'}</Tag>,
        },
        {
            title: '1-day move',
            key: 'change',
            align: 'right',
            sorter: (a, b) => (a.data?.stats.changePercent ?? -Infinity) - (b.data?.stats.changePercent ?? -Infinity),
            render: (_, quote) => quote.data ? (
                <Text strong style={{ color: movementColor(quote.data.stats.change) }}>
                    {formatPercent(quote.data.stats.changePercent)}
                </Text>
            ) : <Text type="secondary">—</Text>,
        },
        {
            title: '20-day avg. volume',
            key: 'volume',
            align: 'right',
            sorter: (a, b) => (a.data?.stats.avgVolume20 ?? -Infinity) - (b.data?.stats.avgVolume20 ?? -Infinity),
            render: (_, quote) => formatWhole(quote.data?.stats.avgVolume20),
        },
        {
            title: '3-month trend',
            key: 'trend',
            render: (_, quote) => quote.data
                ? <MiniPriceChart candles={quote.data.candles} symbol={quote.symbol} />
                : <Text type="secondary">Not available</Text>,
        },
        {
            title: 'Sector',
            key: 'sector',
            render: () => <Text type="secondary">Not provided</Text>,
        },
        {
            title: 'Actions',
            key: 'actions',
            render: (_, quote) => (
                <Space size="small">
                        <Button
                            size="small"
                            icon={<EyeOutlined />}
                            aria-label={`Open ${quote.symbol} stock terminal`}
                            disabled={!quote.data}
                            onClick={() => onNavigate?.('stock-terminal', quote.symbol)}
                        >
                            Terminal
                        </Button>
                    <Button
                        size="small"
                        icon={<EyeOutlined />}
                        aria-label={`View ${quote.symbol} details`}
                        disabled={!quote.data}
                        onClick={() => setSelectedQuote(quote)}
                    />
                    <Popconfirm
                        title={`Remove ${quote.symbol} from your browser-local watchlist?`}
                        okText="Remove"
                        onConfirm={() => handleRemove(quote.symbol)}
                    >
                        <Button size="small" danger icon={<DeleteOutlined />} aria-label={`Remove ${quote.symbol}`} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <div className="qs-content qs-watchlist-page fade-in">
            {contextHolder}
            <header className="qs-watchlist-header">
                <div>
                    <Title level={3}>Watchlist</Title>
                    <Text type="secondary">Track NSE symbols independently from your portfolio holdings.</Text>
                </div>
                <Button icon={<ReloadOutlined />} onClick={handleRefresh} loading={refreshing} disabled={!symbols.length}>
                    Refresh EOD data
                </Button>
            </header>

            <Alert
                className="qs-watchlist-disclosure"
                type="info"
                showIcon
                message="Watchlist membership is saved in this browser only"
                description="Prices and available OHLCV history come from the connected EOD market-data API. Quotes are not live; sectors are not provided by the current feed."
            />

            {storageError ? (
                <Alert type="error" showIcon message="Could not access saved watchlist" description={storageError} />
            ) : null}

            <section className="qs-watchlist-stats" aria-label="Watchlist overview">
                <Card size="small"><Statistic title={activeList?.name || 'Tracked symbols'} value={symbols.length} /></Card>
                <Card size="small"><Statistic title="Browser-local lists" value={watchlists.length} /></Card>
                <Card size="small"><Statistic title="Advancing" value={advancing} valueStyle={{ color: 'var(--accent-green)' }} /></Card>
                <Card size="small"><Statistic title="Declining" value={declining} valueStyle={{ color: 'var(--accent-red)' }} /></Card>
                <Card size="small"><Statistic title="Unchanged" value={unchanged} /></Card>
                <Card size="small">
                    <Statistic
                        title="Latest available close"
                        value={latestDate ? dayjs(latestDate).format('DD MMM YYYY') : '—'}
                        valueStyle={{ fontSize: 20 }}
                    />
                </Card>
                <Card size="small" className="qs-watchlist-recent">
                    <Text type="secondary">Recently added</Text>
                    {recentlyAdded.length ? (
                        <Space wrap size={[4, 4]}>
                            {recentlyAdded.map((symbol) => (
                                <Tag key={symbol}>{quotes[symbol]?.data?.name || symbol}</Tag>
                            ))}
                        </Space>
                    ) : <Text type="secondary">No stocks added yet</Text>}
                </Card>
            </section>

            <Card className="qs-watchlist-add-card" size="small" title="Add an NSE stock">
                <div className="qs-watchlist-list-controls">
                    <Select
                        aria-label="Select watchlist"
                        value={activeListId}
                        options={watchlists.map((list) => ({ value: list.id, label: `${list.name} (${list.symbols.length})` }))}
                        onChange={setActiveListId}
                    />
                    <Input
                        aria-label="New watchlist name"
                        value={newListName}
                        maxLength={32}
                        onChange={(event) => setNewListName(event.target.value)}
                        onPressEnter={handleCreateList}
                        placeholder="New list name"
                    />
                    <Button onClick={handleCreateList}>Create list</Button>
                    <Popconfirm
                        title={`Delete ${activeList?.name || 'this'} watchlist?`}
                        description="Stocks in this browser-local list will be removed from this list only."
                        okText="Delete list"
                        onConfirm={handleDeleteList}
                        disabled={watchlists.length <= 1}
                    >
                        <Button danger disabled={watchlists.length <= 1}>Delete list</Button>
                    </Popconfirm>
                </div>
                <Space.Compact className="qs-watchlist-add-controls">
                    <Input
                        value={newSymbol}
                        onChange={(event) => setNewSymbol(event.target.value)}
                        onPressEnter={handleAdd}
                        placeholder="Enter NSE symbol, e.g. TCS"
                        aria-label="NSE stock symbol"
                        maxLength={20}
                    />
                    <Button type="primary" icon={<PlusOutlined />} loading={adding} onClick={handleAdd}>
                        Add to watchlist
                    </Button>
                </Space.Compact>
                <Text type="secondary" className="qs-watchlist-add-note">
                    A symbol is saved only after the market-data API returns stock data. Adding/removing does not change portfolio transactions.
                </Text>
            </Card>

            <Card
                className="qs-watchlist-table-card"
                title="Tracked stocks"
                extra={
                    <Input.Search
                        allowClear
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search symbol or company"
                        aria-label="Search watchlist"
                    />
                }
            >
                {loading && symbols.length > 0 && availableQuotes.length === 0 ? (
                    <Skeleton active paragraph={{ rows: 5 }} />
                ) : rows.length === 0 ? (
                    <Empty
                        description={symbols.length ? 'No watchlist stocks match this search.' : 'Your watchlist is empty. Add an NSE symbol to begin.'}
                    />
                ) : (
                    <Table
                        rowKey="symbol"
                        columns={columns}
                        dataSource={rows}
                        pagination={{ pageSize: 10, showSizeChanger: false }}
                        scroll={{ x: 920 }}
                        loading={refreshing}
                    />
                )}
            </Card>

            <Text className="qs-watchlist-feed-note" type="secondary">
                Available quote metrics and volume are from daily EOD candles. Sector, portfolio risk and live notifications are not inferred.
            </Text>
            <StockDetails quote={selectedQuote} onClose={() => setSelectedQuote(null)} />
        </div>
    );
}
