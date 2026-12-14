import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Descriptions,
    Empty,
    Input,
    Row,
    Skeleton,
    Space,
    Statistic,
    Tag,
    Typography,
    message,
} from 'antd';
import { ArrowRightOutlined, ReloadOutlined, StarOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import EodChart from './EodChart';
import { fetchStock } from './dataApi';
import { filterCandlesByRange, withTechnicalIndicators } from './chartIndicators';
import { fetchCompanySentiment, NEWS_COMPANIES, SENTIMENT_LABELS } from '../news/newsSentimentApi';
import { normalizeWatchlistSymbol, readWatchlist, writeWatchlist } from '../watchlist/watchlistStorage';
import './stockTerminal.css';

const { Title, Text, Paragraph } = Typography;
const RECENT_KEY = 'quantsentinel-ai.recent-stocks.v1';
const RANGES = ['1W', '1M', '3M', '6M', '1Y', 'ALL'];

const formatNumber = (value) => (
    typeof value === 'number' && Number.isFinite(value)
        ? value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '—'
);
const formatPercent = (value) => (
    typeof value === 'number' && Number.isFinite(value)
        ? `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
        : '—'
);
const movementColor = (value) => (
    typeof value !== 'number' || value === 0 ? undefined : value > 0 ? 'var(--accent-green)' : 'var(--accent-red)'
);

function readRecentSymbols() {
    try {
        const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
        return Array.isArray(parsed)
            ? [...new Set(parsed.filter((value) => typeof value === 'string' && /^[A-Z0-9&-]{1,20}$/.test(value)))]
            : [];
    } catch (error) {
        throw new Error(`Could not read recently viewed stocks. ${error.message}`);
    }
}

function writeRecentSymbol(symbol) {
    const recent = readRecentSymbols().filter((item) => item !== symbol);
    recent.unshift(symbol);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, 8)));
    return recent.slice(0, 8);
}

function ComparisonChart({ primary, secondary }) {
    const primaryByDate = new Map(primary.candles.map((candle) => [candle.date, candle.close]));
    const secondaryByDate = new Map(secondary.candles.map((candle) => [candle.date, candle.close]));
    const dates = primary.candles
        .map((candle) => candle.date)
        .filter((date) => secondaryByDate.has(date));
    const firstDate = dates[0];
    const series = [
        { name: primary.symbol, closes: primaryByDate, color: 'var(--accent-cyan)' },
        { name: secondary.symbol, closes: secondaryByDate, color: 'var(--accent-purple)' },
    ].map((item) => {
        const start = item.closes.get(firstDate);
        return {
            ...item,
            values: dates.map((date) => {
                const close = item.closes.get(date);
                return typeof start === 'number' && start > 0 ? ((close / start) - 1) * 100 : null;
            }),
        };
    });
    const values = series.flatMap((item) => item.values).filter((value) => Number.isFinite(value));
    if (dates.length < 2 || values.length < 2) return <Empty description="Not enough overlapping price history to compare." />;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const yAt = (value) => 148 - ((value - min) / span) * 126;
    const pathFor = (item) => item.values.reduce((path, value, index) => {
        if (!Number.isFinite(value)) return path;
        const x = item.values.length < 2 ? 10 : 10 + (index / (item.values.length - 1)) * 660;
        return `${path}${path ? 'L' : 'M'}${x.toFixed(2)},${yAt(value).toFixed(2)} `;
    }, '');

    return (
        <div className="qs-terminal-compare">
            <svg viewBox="0 0 680 180" role="img" aria-label="Price performance comparison normalized to each stock's first close">
                <line x1="0" x2="680" y1={yAt(0)} y2={yAt(0)} stroke="var(--border-card)" strokeDasharray="4 5" />
                <path d={pathFor(series[0])} fill="none" stroke={series[0].color} strokeWidth="2" />
                <path d={pathFor(series[1])} fill="none" stroke={series[1].color} strokeWidth="2" />
                <text x="8" y="12" fill="var(--text-secondary)" fontSize="11">{formatPercent(max)}</text>
                <text x="8" y="170" fill="var(--text-secondary)" fontSize="11">{formatPercent(min)}</text>
            </svg>
            <Space wrap>
                {series.map((item) => {
                    const latest = item.values[item.values.length - 1];
                    return (
                        <Text key={item.name} style={{ color: item.color }}>
                            {item.name}: {formatPercent(latest)}
                        </Text>
                    );
                })}
            </Space>
            <Text type="secondary">Each series is normalized to its first returned EOD close. This is historical comparison, not a forecast.</Text>
        </div>
    );
}

function MetricCard({ label, value, color, caption }) {
    return (
        <Card size="small" className="qs-terminal-metric">
            <Text type="secondary">{label}</Text>
            <Statistic value={value} valueStyle={{ color, fontSize: 20 }} />
            {caption ? <Text type="secondary" className="qs-terminal-caption">{caption}</Text> : null}
        </Card>
    );
}

export default function StockTerminalPage({ symbol: initialSymbol = null, onNavigate }) {
    const [symbol, setSymbol] = useState(initialSymbol || '');
    const [searchValue, setSearchValue] = useState(initialSymbol || '');
    const [range, setRange] = useState('3M');
    const [reloadKey, setReloadKey] = useState(0);
    const [state, setState] = useState({ loading: false, error: null, data: null });
    const [compareInput, setCompareInput] = useState('');
    const [compareSymbol, setCompareSymbol] = useState('');
    const [comparison, setComparison] = useState({ loading: false, error: null, data: null });
    const [sentiment, setSentiment] = useState({ loading: false, error: null, data: null });
    const [recent, setRecent] = useState([]);
    const [localError, setLocalError] = useState(null);
    const [messageApi, contextHolder] = message.useMessage();

    useEffect(() => {
        try {
            setRecent(readRecentSymbols());
        } catch (error) {
            setLocalError(error.message);
        }
    }, []);

    useEffect(() => {
        if (initialSymbol && initialSymbol !== symbol) {
            setSymbol(initialSymbol);
            setSearchValue(initialSymbol);
        }
    }, [initialSymbol, symbol]);

    useEffect(() => {
        if (!symbol) {
            setState({ loading: false, error: null, data: null });
            return undefined;
        }
        const controller = new AbortController();
        setState({ loading: true, error: null, data: null });
        fetchStock(symbol, 'ALL', { signal: controller.signal })
            .then((data) => {
                setState({ loading: false, error: null, data });
                try {
                    setRecent(writeRecentSymbol(data.symbol));
                    setLocalError(null);
                } catch (error) {
                    setLocalError(error.message);
                }
            })
            .catch((error) => {
                if (error.name !== 'AbortError') setState({ loading: false, error: error.message, data: null });
            });
        return () => controller.abort();
    }, [reloadKey, symbol]);

    const newsCompany = useMemo(
        () => NEWS_COMPANIES.find((company) => company.symbol === symbol) ?? null,
        [symbol]
    );

    useEffect(() => {
        if (!newsCompany) {
            setSentiment({ loading: false, error: null, data: null });
            return undefined;
        }
        const controller = new AbortController();
        setSentiment({ loading: true, error: null, data: null });
        fetchCompanySentiment(newsCompany, { signal: controller.signal, limit: 5 })
            .then((data) => setSentiment({ loading: false, error: null, data }))
            .catch((error) => {
                if (error.name !== 'AbortError') setSentiment({ loading: false, error: error.message, data: null });
            });
        return () => controller.abort();
    }, [newsCompany]);

    useEffect(() => {
        if (!symbol || !compareSymbol.trim()) {
            setComparison({ loading: false, error: null, data: null });
            return undefined;
        }
        let cleanCompareSymbol;
        try {
            cleanCompareSymbol = normalizeWatchlistSymbol(compareSymbol);
        } catch (error) {
            setComparison({ loading: false, error: error.message, data: null });
            return undefined;
        }
        if (cleanCompareSymbol === symbol) {
            setComparison({ loading: false, error: `${cleanCompareSymbol} is already selected.`, data: null });
            return undefined;
        }
        const controller = new AbortController();
        setComparison({ loading: true, error: null, data: null });
        fetchStock(cleanCompareSymbol, 'ALL', { signal: controller.signal })
            .then((data) => setComparison({ loading: false, error: null, data }))
            .catch((error) => {
                if (error.name !== 'AbortError') setComparison({ loading: false, error: error.message, data: null });
            });
        return () => controller.abort();
    }, [compareSymbol, symbol]);

    const openSymbol = (value) => {
        let clean;
        try {
            clean = normalizeWatchlistSymbol(value);
        } catch (error) {
            messageApi.error(error.message);
            return;
        }
        setSearchValue(clean);
        setSymbol(clean);
    };

    const toggleWatchlist = () => {
        if (!state.data) return;
        try {
            const symbols = readWatchlist();
            const next = symbols.includes(state.data.symbol)
                ? symbols.filter((item) => item !== state.data.symbol)
                : [...symbols, state.data.symbol];
            writeWatchlist(next);
            setLocalError(null);
            messageApi.success(next.includes(state.data.symbol) ? 'Added to browser-local watchlist.' : 'Removed from browser-local watchlist.');
        } catch (error) {
            setLocalError(error.message);
            messageApi.error(error.message);
        }
    };

    const data = state.data;
    const stats = data?.stats;
    const technicals = useMemo(() => (data ? withTechnicalIndicators(data.candles) : []), [data]);
    const lastIndicators = technicals[technicals.length - 1];
    const rangeCandles = data ? filterCandlesByRange(data.candles, range) : [];
    const rangeStart = rangeCandles[0]?.close;
    const rangeEnd = rangeCandles[rangeCandles.length - 1]?.close;
    const rangeReturn = rangeStart > 0 && rangeEnd !== undefined ? (rangeEnd / rangeStart - 1) * 100 : null;

    const handleRefresh = () => setReloadKey((key) => key + 1);

    return (
        <div className="qs-content qs-stock-terminal fade-in">
            {contextHolder}
            <header className="qs-terminal-header">
                <div>
                    <Title level={2}>Stock Terminal</Title>
                    <Text type="secondary">NSE stock analysis from verified daily market history</Text>
                </div>
                <Tag color="blue">End-of-day data · not live</Tag>
            </header>

            <Card className="qs-terminal-search-card" size="small">
                <Space.Compact className="qs-terminal-search">
                    <Input
                        aria-label="Search NSE stock symbol"
                        value={searchValue}
                        maxLength={20}
                        placeholder="Enter NSE symbol, e.g. TCS"
                        onChange={(event) => setSearchValue(event.target.value.toUpperCase())}
                        onPressEnter={() => openSymbol(searchValue)}
                    />
                    <Button type="primary" onClick={() => openSymbol(searchValue)}>Open symbol</Button>
                </Space.Compact>
                {recent.length ? (
                    <Space wrap className="qs-terminal-recent">
                        <Text type="secondary">Recently viewed:</Text>
                        {recent.map((item) => <Button key={item} size="small" onClick={() => openSymbol(item)}>{item}</Button>)}
                    </Space>
                ) : null}
            </Card>

            {localError ? <Alert type="warning" showIcon message="Browser-local preferences unavailable" description={localError} /> : null}
            {!symbol ? (
                <Card><Empty description="Search an NSE symbol to load its available EOD price history." /></Card>
            ) : state.error ? (
                <Alert type="error" showIcon message={`Could not load ${symbol}`} description={state.error} action={<Button size="small" onClick={handleRefresh}>Retry</Button>} />
            ) : state.loading ? (
                <Card><Skeleton active paragraph={{ rows: 8 }} /></Card>
            ) : data ? (
                <>
                    <Alert
                        type="info"
                        showIcon
                        message={`Upstox daily history · latest close ${dayjs(stats.asOf).format('DD MMM YYYY')} · not live`}
                        description={data.note || data.source}
                    />

                    <section className="qs-terminal-overview">
                        <Card className="qs-terminal-identity">
                            <div className="qs-terminal-company-line">
                                <div>
                                    <Title level={3}>{data.name}</Title>
                                    <Text type="secondary">{data.symbol} · NSE</Text>
                                </div>
                                <Space wrap>
                                    <Button icon={<ReloadOutlined />} onClick={handleRefresh}>Refresh</Button>
                                    <Button icon={<StarOutlined />} onClick={toggleWatchlist}>Watchlist</Button>
                                </Space>
                            </div>
                            <div className="qs-terminal-price-line">
                                <Text className="qs-terminal-price">₹{formatNumber(stats.lastClose)}</Text>
                                <Text strong style={{ color: movementColor(stats.change) }}>
                                    {stats.change > 0 ? '+' : ''}₹{formatNumber(stats.change)} ({formatPercent(stats.changePercent)})
                                </Text>
                                <Text type="secondary">Previous close · EOD {dayjs(stats.asOf).format('DD MMM YYYY')}</Text>
                            </div>
                            <Space wrap>
                                <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => onNavigate?.('consensus', data.symbol)}>
                                    View AI consensus
                                </Button>
                                {newsCompany ? (
                                    <Button onClick={() => onNavigate?.('news-sentiment', data.symbol)}>
                                        Open news & sentiment
                                    </Button>
                                ) : null}
                                <Button onClick={() => onNavigate?.('risk')}>Portfolio risk analysis</Button>
                            </Space>
                        </Card>
                        <div className="qs-terminal-metric-grid">
                            <MetricCard label="Selected-range change" value={formatPercent(rangeReturn)} color={movementColor(rangeReturn)} caption={range} />
                            <MetricCard label="20-day average volume" value={stats.avgVolume20 === null ? '—' : Math.round(stats.avgVolume20).toLocaleString('en-IN')} />
                            <MetricCard label="52-week high" value={`₹${formatNumber(stats.high52)}`} caption={stats.fullYear ? 'Full year of history' : `Available history since ${dayjs(stats.windowStart).format('DD MMM YYYY')}`} />
                            <MetricCard label="52-week low" value={`₹${formatNumber(stats.low52)}`} />
                        </div>
                    </section>

                    <Card title="Historical price chart" className="qs-terminal-card">
                        <EodChart candles={data.candles} symbol={data.symbol} range={range} onRangeChange={setRange} />
                    </Card>

                    <Row gutter={[16, 16]}>
                        <Col xs={24} xl={14}>
                            <Card title="Technical indicators" className="qs-terminal-card">
                                <Text type="secondary">Calculated from the returned daily candles. These are descriptive indicators, not forecasts or recommendations.</Text>
                                <div className="qs-terminal-indicator-grid">
                                    <MetricCard label="SMA (20)" value={lastIndicators?.sma20 === null ? 'Insufficient history' : `₹${formatNumber(lastIndicators?.sma20)}`} />
                                    <MetricCard label="EMA (20)" value={lastIndicators?.ema20 === null ? 'Insufficient history' : `₹${formatNumber(lastIndicators?.ema20)}`} />
                                    <MetricCard label="RSI (14)" value={lastIndicators?.rsi14 === null ? 'Insufficient history' : formatNumber(lastIndicators?.rsi14)} />
                                    <MetricCard label="MACD (12, 26, 9)" value={lastIndicators?.macd === null ? 'Insufficient history' : formatNumber(lastIndicators?.macd)} caption="MACD line; signal and histogram available on chart" />
                                    <MetricCard label="Bollinger upper (20, 2)" value={lastIndicators?.bollingerUpper === null ? 'Insufficient history' : `₹${formatNumber(lastIndicators?.bollingerUpper)}`} />
                                    <MetricCard label="Volume SMA (20)" value={lastIndicators?.volumeSma20 === null ? 'Insufficient history' : Math.round(lastIndicators?.volumeSma20).toLocaleString('en-IN')} />
                                </div>
                                <Text className="qs-terminal-caveat" type="secondary">VWAP is not available because the provider supplies daily bars rather than intraday session data.</Text>
                            </Card>
                        </Col>
                        <Col xs={24} xl={10}>
                            <Card title="Company overview & fundamentals" className="qs-terminal-card">
                                <Descriptions bordered size="small" column={1}>
                                    <Descriptions.Item label="Company">{data.name}</Descriptions.Item>
                                    <Descriptions.Item label="Symbol / exchange">{data.symbol} · NSE</Descriptions.Item>
                                    <Descriptions.Item label="Sector">Not provided by the connected market-data feed</Descriptions.Item>
                                    <Descriptions.Item label="Market cap / P-E / EPS">Not provided</Descriptions.Item>
                                    <Descriptions.Item label="Revenue / profitability">Not provided</Descriptions.Item>
                                    <Descriptions.Item label="Data as of">{dayjs(stats.asOf).format('DD MMM YYYY')} · end of day</Descriptions.Item>
                                </Descriptions>
                                <Paragraph className="qs-terminal-caveat" type="secondary">
                                    No fundamental or company-profile provider is connected; unavailable fields are intentionally not estimated.
                                </Paragraph>
                            </Card>
                        </Col>
                    </Row>

                    <Row gutter={[16, 16]}>
                        <Col xs={24} xl={12}>
                            <Card title="Company news & sentiment" className="qs-terminal-card">
                                {sentiment.loading ? <Skeleton active paragraph={{ rows: 3 }} /> : sentiment.error ? (
                                    <Alert type="error" showIcon message="News sentiment unavailable" description={sentiment.error} />
                                ) : sentiment.data ? (
                                    <>
                                        <div className="qs-terminal-sentiment-summary">
                                            <Tag color={SENTIMENT_LABELS[sentiment.data.overallLabel]?.tag || 'default'}>
                                                {sentiment.data.overallLabel || 'No overall label returned'}
                                            </Tag>
                                            <Text type="secondary">
                                                {sentiment.data.newsSource || 'News source not returned'}
                                                {sentiment.data.fetchedAt ? ` · retrieved ${dayjs(sentiment.data.fetchedAt).format('DD MMM YYYY, HH:mm')}` : ''}
                                            </Text>
                                        </div>
                                        {sentiment.data.items.slice(0, 3).map((article) => (
                                            <article className="qs-terminal-article" key={article.id}>
                                                {article.link ? <a href={article.link} target="_blank" rel="noopener noreferrer">{article.title || 'Untitled article'}</a> : <Text strong>{article.title || 'Untitled article'}</Text>}
                                                <Text type="secondary">{article.source || 'Source not returned'} · {article.published ? dayjs(article.published).format('DD MMM YYYY, HH:mm') : 'Publication time not returned'}</Text>
                                                <Text>{article.summary || 'Summary not provided by the feed.'}</Text>
                                                <Tag color={SENTIMENT_LABELS[article.label]?.tag || 'default'}>{SENTIMENT_LABELS[article.label]?.text || 'Unrecognised'}</Tag>
                                            </article>
                                        ))}
                                        <Button onClick={() => onNavigate?.('news-sentiment', data.symbol)}>Open News & Sentiment</Button>
                                    </>
                                ) : (
                                    <Empty description={newsCompany ? 'No company news response is available.' : 'Company-level FinBERT news is connected only for the symbols supported by the existing news integration.'} />
                                )}
                            </Card>
                        </Col>
                        <Col xs={24} xl={12}>
                            <Card
                                title="Compare stocks"
                                extra={(
                                    <Input.Search
                                        className="qs-terminal-compare-search"
                                        aria-label="Compare another NSE stock"
                                        value={compareInput}
                                        onChange={(event) => {
                                            const value = event.target.value.toUpperCase();
                                            setCompareInput(value);
                                            if (!value) setCompareSymbol('');
                                        }}
                                        onSearch={(value) => setCompareSymbol(value.trim().toUpperCase())}
                                        placeholder="Compare NSE symbol"
                                        style={{ width: 220 }}
                                    />
                                )}
                                className="qs-terminal-card qs-terminal-compare-card"
                            >
                                {comparison.error ? <Alert type="warning" showIcon message={comparison.error} /> : null}
                                {comparison.loading ? <Skeleton active paragraph={{ rows: 4 }} /> : comparison.data && data ? (
                                    <ComparisonChart
                                        primary={{ symbol: data.symbol, candles: filterCandlesByRange(data.candles, range) }}
                                        secondary={{ symbol: comparison.data.symbol, candles: filterCandlesByRange(comparison.data.candles, range) }}
                                    />
                                ) : (
                                    <Empty description="Enter a second NSE symbol to compare actual normalized EOD performance." />
                                )}
                            </Card>
                        </Col>
                    </Row>

                    <Text type="secondary" className="qs-terminal-source-note">
                        Source: {data.source}. Latest available close: {dayjs(stats.asOf).format('DD MMM YYYY')}. Intraday quotes, complete fundamentals, other exchanges and global-market data are not connected.
                    </Text>
                </>
            ) : null}
        </div>
    );
}
