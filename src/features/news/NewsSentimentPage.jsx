import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    DatePicker,
    Empty,
    Input,
    Pagination,
    Row,
    Select,
    Skeleton,
    Space,
    Statistic,
    Table,
    Tag,
    Typography,
} from 'antd';
import { LinkOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import EducationHelpButton from '../education/EducationHelpButton';
import dayjs from 'dayjs';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Line,
    LineChart,
    Pie,
    PieChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip as ChartTooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { fetchCompanySentiment, NEWS_COMPANIES, SENTIMENT_LABELS } from './newsSentimentApi';
import './newsSentiment.css';

const { Title, Text, Paragraph } = Typography;
const { RangePicker } = DatePicker;
const PAGE_SIZE = 6;
const DISTRIBUTION_COLORS = ['#00c853', '#ff526c', '#8392a8'];

function formatDate(value) {
    if (!value) return 'Not provided';
    const date = dayjs(value);
    return date.isValid() ? date.format('D MMM YYYY, HH:mm') : String(value);
}

function formatScore(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'Not provided';
    return `${value > 0 ? '+' : ''}${value.toFixed(4)}`;
}

function formatProbability(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return `${Math.round(value * 100)}%`;
}

function getLoadedFeedTone(counts) {
    const total = counts.positive + counts.negative + counts.neutral;
    if (!total) return 'Unavailable';
    const highest = Math.max(counts.positive, counts.negative, counts.neutral);
    const leaders = [
        ['Positive', counts.positive],
        ['Negative', counts.negative],
        ['Neutral', counts.neutral],
    ].filter(([, value]) => value === highest);
    return leaders.length === 1 ? leaders[0][0] : 'Mixed';
}

function MetricCard({ title, value, caption, tone }) {
    return (
        <Card size="small" className={`qs-news-metric ${tone ? `qs-news-metric--${tone}` : ''}`}>
            <Text className="qs-news-metric__label">{title}</Text>
            <Statistic value={value} />
            <Text type="secondary" className="qs-news-metric__caption">{caption}</Text>
        </Card>
    );
}

function ArticleCard({ article }) {
    const sentiment = SENTIMENT_LABELS[article.label] || SENTIMENT_LABELS.unknown;
    const probabilities = ['positive', 'negative', 'neutral']
        .filter((key) => Number.isFinite(article.probabilities[key]))
        .map((key) => `${key[0].toUpperCase()} ${formatProbability(article.probabilities[key])}`);

    return (
        <article className="qs-news-article">
            <div className={`qs-news-article__accent qs-news-article__accent--${article.label}`} />
            <div className="qs-news-article__content">
                <div className="qs-news-article__meta">
                    <Space size={[6, 6]} wrap>
                        <Tag color="blue">{article.symbol}</Tag>
                        <Text type="secondary">{article.companyName}</Text>
                        {article.source ? <Text type="secondary">{article.source}</Text> : null}
                    </Space>
                    <Text type="secondary">{formatDate(article.published)}</Text>
                </div>
                <div className="qs-news-article__headline">
                    {article.link ? (
                        <a href={article.link} target="_blank" rel="noopener noreferrer">
                            {article.title || 'Untitled article'} <LinkOutlined aria-label="Opens original article" />
                        </a>
                    ) : <Text strong>{article.title || 'Untitled article'}</Text>}
                </div>
                <Paragraph className="qs-news-article__summary">
                    {article.summary || 'Summary not provided by the news feed.'}
                </Paragraph>
                <div className="qs-news-article__scores">
                    <Tag color={sentiment.tag}>{sentiment.text}</Tag>
                    {article.confidence !== null ? <Tag color="purple">Confidence {formatProbability(article.confidence)}</Tag> : null}
                    {article.score !== null ? <Tag>FinBERT net score {formatScore(article.score)}</Tag> : null}
                    {probabilities.length ? <Text type="secondary">{probabilities.join(' · ')}</Text> : null}
                </div>
            </div>
        </article>
    );
}

function ExpandedModelOutput({ analysis }) {
    const probabilities = analysis.items.reduce((available, item) => {
        for (const key of ['positive', 'negative', 'neutral']) {
            if (Number.isFinite(item.probabilities[key])) available.add(key);
        }
        return available;
    }, new Set());

    return (
        <div className="qs-news-model-output">
            <Text strong>Model output fields returned by this response</Text>
            <Space wrap>
                {probabilities.size ? [...probabilities].map((key) => (
                    <Tag key={key} color={SENTIMENT_LABELS[key].tag}>
                        {key[0].toUpperCase() + key.slice(1)} probability
                    </Tag>
                )) : <Text type="secondary">No per-class probabilities returned.</Text>}
                {analysis.items.some((item) => item.confidence !== null)
                    ? <Tag color="purple">Confidence returned</Tag>
                    : <Text type="secondary">No separate confidence field returned; net sentiment score is not confidence.</Text>}
            </Space>
        </div>
    );
}

export default function NewsSentimentPage({ initialSymbol = null, onNavigate }) {
    const supportedInitialSymbol = NEWS_COMPANIES.some((item) => item.symbol === initialSymbol)
        ? initialSymbol
        : 'TCS';
    const [symbol, setSymbol] = useState(supportedInitialSymbol);
    const [refreshKey, setRefreshKey] = useState(0);
    const [analyses, setAnalyses] = useState({});
    const [request, setRequest] = useState({ symbol: 'TCS', loading: true, error: null });
    const [query, setQuery] = useState('');
    const [sentimentFilter, setSentimentFilter] = useState('all');
    const [companyFilter, setCompanyFilter] = useState('all');
    const [dateRange, setDateRange] = useState(null);
    const [sortOrder, setSortOrder] = useState('newest');
    const [page, setPage] = useState(1);

    useEffect(() => {
        if (NEWS_COMPANIES.some((item) => item.symbol === initialSymbol)) setSymbol(initialSymbol);
    }, [initialSymbol]);

    const company = NEWS_COMPANIES.find((item) => item.symbol === symbol) ?? NEWS_COMPANIES[0];
    const currentAnalysis = analyses[symbol] ?? null;

    useEffect(() => {
        let cancelled = false;
        let timedOut = false;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, 185000);
        setRequest({ symbol, loading: true, error: null });

        fetchCompanySentiment(company, { signal: controller.signal, limit: 10 })
            .then((analysis) => {
                if (cancelled) return;
                setAnalyses((previous) => ({ ...previous, [symbol]: analysis }));
                setRequest({ symbol, loading: false, error: null });
            })
            .catch((error) => {
                if (cancelled) return;
                const message = timedOut
                    ? 'The FinBERT request exceeded three minutes. Retry when the model service is ready.'
                    : error.message;
                setRequest({ symbol, loading: false, error: message });
            })
            .finally(() => clearTimeout(timer));

        return () => {
            cancelled = true;
            clearTimeout(timer);
            controller.abort();
        };
    }, [company, refreshKey, symbol]);

    const requestForCurrentCompany = request.symbol === symbol ? request : { symbol, loading: true, error: null };
    const loadedAnalyses = useMemo(() => Object.entries(analyses).map(([loadedSymbol, analysis]) => ({
        symbol: loadedSymbol,
        company: NEWS_COMPANIES.find((item) => item.symbol === loadedSymbol),
        analysis,
    })), [analyses]);
    const articles = useMemo(() => loadedAnalyses.flatMap(({ symbol: loadedSymbol, company: loadedCompany, analysis }) => (
        analysis.items.map((item) => ({
            ...item,
            symbol: loadedSymbol,
            companyName: loadedCompany?.name || analysis.company,
        }))
    )), [loadedAnalyses]);

    const counts = useMemo(() => loadedAnalyses.reduce((total, entry) => ({
        positive: total.positive + entry.analysis.counts.positive,
        negative: total.negative + entry.analysis.counts.negative,
        neutral: total.neutral + entry.analysis.counts.neutral,
    }), { positive: 0, negative: 0, neutral: 0 }), [loadedAnalyses]);
    const totalHeadlines = loadedAnalyses.reduce((total, entry) => total + entry.analysis.headlineCount, 0);
    const loadedFeedTone = getLoadedFeedTone(counts);
    const latestFetchedAt = loadedAnalyses
        .map((entry) => entry.analysis.fetchedAt)
        .filter((value) => value && dayjs(value).isValid())
        .sort((a, b) => dayjs(b).valueOf() - dayjs(a).valueOf())[0] ?? null;

    const filteredArticles = useMemo(() => {
        const search = query.trim().toLowerCase();
        const start = dateRange?.[0]?.startOf('day');
        const end = dateRange?.[1]?.endOf('day');
        return articles
            .filter((article) => {
                const matchesSearch = !search || [
                    article.title,
                    article.summary,
                    article.source,
                    article.symbol,
                    article.companyName,
                ].some((value) => String(value ?? '').toLowerCase().includes(search));
                const matchesSentiment = sentimentFilter === 'all' || article.label === sentimentFilter;
                const matchesCompany = companyFilter === 'all' || article.symbol === companyFilter;
                const published = article.published && dayjs(article.published).isValid()
                    ? dayjs(article.published)
                    : null;
                const matchesDates = !start || !end || (published && !published.isBefore(start) && !published.isAfter(end));
                return matchesSearch && matchesSentiment && matchesCompany && matchesDates;
            })
            .sort((a, b) => {
                if (sortOrder === 'oldest') return (Date.parse(a.published) || 0) - (Date.parse(b.published) || 0);
                if (sortOrder === 'score-high') return (b.score ?? -Infinity) - (a.score ?? -Infinity);
                if (sortOrder === 'score-low') return (a.score ?? Infinity) - (b.score ?? Infinity);
                return (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0);
            });
    }, [articles, companyFilter, dateRange, query, sentimentFilter, sortOrder]);

    const distributionData = [
        { name: 'Positive', value: counts.positive },
        { name: 'Negative', value: counts.negative },
        { name: 'Neutral', value: counts.neutral },
    ].filter((entry) => entry.value > 0);

    const trendData = useMemo(() => {
        const byDay = new Map();
        for (const article of articles) {
            if (!article.published || !dayjs(article.published).isValid()) continue;
            const date = dayjs(article.published).format('YYYY-MM-DD');
            const row = byDay.get(date) ?? { date, positive: 0, negative: 0, neutral: 0 };
            if (Object.hasOwn(row, article.label)) row[article.label] += 1;
            byDay.set(date, row);
        }
        return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
    }, [articles]);

    const comparisonData = loadedAnalyses
        .filter(({ analysis }) => analysis.overallScore !== null)
        .map(({ symbol: loadedSymbol, analysis }) => ({
            symbol: loadedSymbol,
            score: analysis.overallScore,
            label: analysis.overallLabel || 'Unavailable',
        }))
        .sort((a, b) => a.symbol.localeCompare(b.symbol));

    const pageCount = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
    const pageArticles = filteredArticles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const setFilter = (setter) => (value) => {
        setter(value);
        setPage(1);
    };

    const comparisonColumns = [
        { title: 'Stock', dataIndex: 'symbol', render: (value) => <Tag color="blue">{value}</Tag> },
        { title: 'FinBERT sentiment', dataIndex: 'overallLabel', render: (value) => <Tag>{value || 'Unavailable'}</Tag> },
        { title: 'Net score', dataIndex: 'overallScore', render: formatScore },
        { title: 'Scored headlines', dataIndex: 'headlineCount' },
        { title: 'Last analysis', dataIndex: 'fetchedAt', render: formatDate },
    ];

    return (
        <div className="qs-content fade-in qs-news-page">
            <header className="qs-news-header">
                <div>
                    <Space wrap size={10}>
                        <Title level={2} className="qs-news-title">News & Sentiment Analysis</Title>
                        <Tag color="purple">FinBERT</Tag>
                    </Space>
                    <Text type="secondary">Company-specific Google News headlines analyzed by the existing FinBERT service.</Text>
                </div>
                <Space wrap className="qs-news-header__actions">
                    <EducationHelpButton onNavigate={onNavigate} lesson="indicators" label="Understanding market sentiment" />
                    <Select
                        aria-label="Analyze company"
                        value={symbol}
                        onChange={(value) => {
                            setSymbol(value);
                            setPage(1);
                        }}
                        options={NEWS_COMPANIES.map((item) => ({ value: item.symbol, label: `${item.name} (${item.symbol})` }))}
                    />
                    <Button
                        icon={<ReloadOutlined />}
                        loading={requestForCurrentCompany.loading}
                        onClick={() => setRefreshKey((key) => key + 1)}
                    >Refresh analysis</Button>
                </Space>
            </header>

            <Alert
                type="info"
                showIcon
                className="qs-news-disclosure"
                message="Headline sample, not a market-wide feed"
                description="The current API fetches recent company-specific Google News RSS headlines and returns FinBERT output for the returned items. It does not provide article summaries or a market-wide sentiment index. Headlines matching more than one company can appear in more than one loaded company feed."
            />

            {requestForCurrentCompany.error ? (
                <Alert
                    className="qs-news-request-alert"
                    type={currentAnalysis ? 'warning' : 'error'}
                    showIcon
                    message={currentAnalysis ? 'Refresh failed; cached analysis is shown with its original timestamp' : 'News sentiment could not be loaded'}
                    description={requestForCurrentCompany.error}
                    action={<Button size="small" onClick={() => setRefreshKey((key) => key + 1)}>Retry</Button>}
                />
            ) : null}
            {requestForCurrentCompany.loading && currentAnalysis ? (
                <Alert
                    className="qs-news-request-alert"
                    type="info"
                    showIcon
                    message={`Refreshing ${symbol}; the displayed result retains its original data timestamp.`}
                />
            ) : null}

            <Row gutter={[12, 12]} className="qs-news-metrics">
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="News articles" value={loadedAnalyses.length ? totalHeadlines : '—'} caption="Scored results across loaded company feeds" tone="blue" />
                </Col>
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="Positive sentiment" value={loadedAnalyses.length ? counts.positive : '—'} caption="FinBERT item labels" tone="positive" />
                </Col>
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="Negative sentiment" value={loadedAnalyses.length ? counts.negative : '—'} caption="FinBERT item labels" tone="negative" />
                </Col>
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="Neutral sentiment" value={loadedAnalyses.length ? counts.neutral : '—'} caption="FinBERT item labels" tone="neutral" />
                </Col>
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="Loaded-feed sentiment" value={loadedAnalyses.length ? loadedFeedTone : '—'} caption="Derived from returned headline labels; not a forecast" tone="violet" />
                </Col>
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="Market-wide sentiment" value="Unavailable" caption="No market-wide sentiment endpoint is connected" tone="amber" />
                </Col>
                <Col xs={12} sm={8} xl={6}>
                    <MetricCard title="Last data update" value={latestFetchedAt ? formatDate(latestFetchedAt) : '—'} caption={latestFetchedAt ? 'Service-reported fetched_at' : 'No service timestamp returned'} tone="blue" />
                </Col>
            </Row>

            <Row gutter={[16, 16]} align="stretch">
                <Col xs={24} xl={16}>
                    <Card
                        size="small"
                        className="qs-news-card"
                        title="News feed"
                        extra={<Text type="secondary">{filteredArticles.length} matching analyzed headlines</Text>}
                    >
                        <div className="qs-news-filters">
                            <Input
                                aria-label="Search news"
                                allowClear
                                prefix={<SearchOutlined />}
                                placeholder="Search headline, source, company..."
                                value={query}
                                onChange={(event) => {
                                    setQuery(event.target.value);
                                    setPage(1);
                                }}
                            />
                            <Select
                                aria-label="Filter sentiment"
                                value={sentimentFilter}
                                onChange={setFilter(setSentimentFilter)}
                                options={[
                                    { value: 'all', label: 'All sentiment' },
                                    { value: 'positive', label: 'Positive' },
                                    { value: 'negative', label: 'Negative' },
                                    { value: 'neutral', label: 'Neutral' },
                                    { value: 'unknown', label: 'Unrecognised' },
                                ]}
                            />
                            <Select
                                aria-label="Filter company"
                                value={companyFilter}
                                onChange={setFilter(setCompanyFilter)}
                                options={[
                                    { value: 'all', label: 'All analyzed companies' },
                                    ...loadedAnalyses.map(({ symbol: loadedSymbol, company: loadedCompany }) => ({
                                        value: loadedSymbol,
                                        label: `${loadedCompany?.name || loadedSymbol} (${loadedSymbol})`,
                                    })),
                                ]}
                            />
                            <RangePicker
                                aria-label="Publication date range"
                                value={dateRange}
                                onChange={(dates) => {
                                    setDateRange(dates);
                                    setPage(1);
                                }}
                                disabledDate={(date) => date.isAfter(dayjs(), 'day')}
                            />
                            <Select
                                aria-label="Sort news"
                                value={sortOrder}
                                onChange={setFilter(setSortOrder)}
                                options={[
                                    { value: 'newest', label: 'Newest first' },
                                    { value: 'oldest', label: 'Oldest first' },
                                    { value: 'score-high', label: 'Highest net score' },
                                    { value: 'score-low', label: 'Lowest net score' },
                                ]}
                            />
                        </div>
                        {dateRange ? (
                            <Text type="secondary" className="qs-news-filter-note">
                                Date filtering uses the publication timestamp returned by the feed; articles without one are excluded while a date range is active.
                            </Text>
                        ) : null}
                        {requestForCurrentCompany.loading && !articles.length ? (
                            <Skeleton active paragraph={{ rows: 7 }} />
                        ) : !articles.length ? (
                            <Empty description={requestForCurrentCompany.error ? 'No company analysis is available yet.' : `No headlines were returned for ${company.name}.`}>
                                {currentAnalysis?.note ? <Text type="secondary">{currentAnalysis.note}</Text> : null}
                            </Empty>
                        ) : filteredArticles.length ? (
                            <>
                                <div className="qs-news-article-grid">
                                    {pageArticles.map((article) => <ArticleCard key={`${article.symbol}-${article.id}`} article={article} />)}
                                </div>
                                <Pagination
                                    className="qs-news-pagination"
                                    current={page}
                                    pageSize={PAGE_SIZE}
                                    total={filteredArticles.length}
                                    onChange={setPage}
                                    showSizeChanger={false}
                                    showTotal={(total, range) => `${range[0]}-${range[1]} of ${total}`}
                                />
                            </>
                        ) : (
                            <Empty description="No headlines match these search and filter settings." />
                        )}
                    </Card>
                </Col>
                <Col xs={24} xl={8}>
                    <Card
                        size="small"
                        className="qs-news-card qs-news-finbert-card"
                        title="FinBERT analysis"
                        extra={currentAnalysis?.model ? <Tag color="purple">{currentAnalysis.model}</Tag> : null}
                    >
                        {requestForCurrentCompany.loading && !currentAnalysis ? (
                            <Skeleton active paragraph={{ rows: 5 }} />
                        ) : currentAnalysis ? (
                            <Space direction="vertical" className="qs-news-finbert-content">
                                <Space wrap>
                                    <Tag color={SENTIMENT_LABELS[String(currentAnalysis.overallLabel || '').toLowerCase()]?.tag || 'default'}>
                                        {currentAnalysis.overallLabel || 'Unavailable'}
                                    </Tag>
                                    <Text strong>{company.name} ({symbol})</Text>
                                </Space>
                                <Statistic title="API overall net sentiment score" value={formatScore(currentAnalysis.overallScore)} />
                                <Row gutter={[8, 8]}>
                                    <Col span={8}><Statistic title="Positive" value={currentAnalysis.counts.positive} /></Col>
                                    <Col span={8}><Statistic title="Negative" value={currentAnalysis.counts.negative} /></Col>
                                    <Col span={8}><Statistic title="Neutral" value={currentAnalysis.counts.neutral} /></Col>
                                </Row>
                                <Text type="secondary">Scored headlines: {currentAnalysis.headlineCount}</Text>
                                <Text type="secondary">News source: {currentAnalysis.newsSource || 'Not reported'}</Text>
                                <Text type="secondary">Analysis timestamp: {formatDate(currentAnalysis.fetchedAt)}</Text>
                                <ExpandedModelOutput analysis={currentAnalysis} />
                                {currentAnalysis.disclaimer ? <Text type="secondary">{currentAnalysis.disclaimer}</Text> : null}
                                {currentAnalysis.note ? <Alert type="warning" showIcon message={currentAnalysis.note} /> : null}
                            </Space>
                        ) : requestForCurrentCompany.error ? (
                            <Empty description="No successful FinBERT response is available for this company." />
                        ) : (
                            <Empty description="Select a company to load its FinBERT result." />
                        )}
                    </Card>
                </Col>
            </Row>

            <section className="qs-news-analytics-section">
                <div className="qs-news-section-heading">
                    <div>
                        <Title level={4}>Sentiment analytics</Title>
                        <Text type="secondary">Derived only from returned, analyzed company headlines.</Text>
                    </div>
                    <Tag>{loadedAnalyses.length} company feed{loadedAnalyses.length === 1 ? '' : 's'} loaded</Tag>
                </div>
                <Row gutter={[16, 16]} align="stretch">
                    <Col xs={24} xl={8}>
                        <Card size="small" className="qs-news-card qs-news-chart-card" title="Sentiment distribution">
                            {distributionData.length ? (
                                <ResponsiveContainer width="100%" height={260}>
                                    <PieChart>
                                        <Pie data={distributionData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3}>
                                            {distributionData.map((entry) => (
                                                <Cell key={entry.name} fill={DISTRIBUTION_COLORS[['Positive', 'Negative', 'Neutral'].indexOf(entry.name)]} />
                                            ))}
                                        </Pie>
                                        <ChartTooltip />
                                        <Legend />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : <Empty description="No sentiment counts available yet." />}
                        </Card>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Card size="small" className="qs-news-card qs-news-chart-card" title="Sentiment trend by publication date">
                            {trendData.length > 1 ? (
                                <ResponsiveContainer width="100%" height={260}>
                                    <LineChart data={trendData} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(139,164,199,0.16)" />
                                        <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                                        <ChartTooltip />
                                        <Legend />
                                        <Line type="monotone" dataKey="positive" name="Positive" stroke={DISTRIBUTION_COLORS[0]} strokeWidth={2} />
                                        <Line type="monotone" dataKey="negative" name="Negative" stroke={DISTRIBUTION_COLORS[1]} strokeWidth={2} />
                                        <Line type="monotone" dataKey="neutral" name="Neutral" stroke={DISTRIBUTION_COLORS[2]} strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            ) : <Empty description="A date trend needs analyzed headlines on at least two publication dates." />}
                        </Card>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Card size="small" className="qs-news-card qs-news-chart-card" title="Stock-wise FinBERT comparison">
                            {comparisonData.length > 1 ? (
                                <ResponsiveContainer width="100%" height={260}>
                                    <BarChart data={comparisonData} margin={{ top: 8, right: 12, bottom: 4, left: -18 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(139,164,199,0.16)" />
                                        <XAxis dataKey="symbol" tick={{ fontSize: 10 }} />
                                        <YAxis domain={[-1, 1]} tick={{ fontSize: 10 }} />
                                        <ReferenceLine y={0} stroke="#8ba4c7" />
                                        <ChartTooltip formatter={(value) => [`${formatScore(value)}`, 'Net sentiment score']} />
                                        <Bar dataKey="score" name="API overall net score">
                                            {comparisonData.map((entry) => (
                                                <Cell
                                                    key={entry.symbol}
                                                    fill={SENTIMENT_LABELS[String(entry.label).toLowerCase()]?.color || SENTIMENT_LABELS.unknown.color}
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            ) : (
                                <Empty description="Analyze another company to compare actual company-level FinBERT scores." />
                            )}
                        </Card>
                    </Col>
                </Row>
                <Card size="small" className="qs-news-card qs-news-company-table" title="Analyzed company results">
                    <Table
                        size="small"
                        rowKey="symbol"
                        pagination={false}
                        dataSource={loadedAnalyses.map(({ symbol: loadedSymbol, analysis }) => ({
                            symbol: loadedSymbol,
                            overallLabel: analysis.overallLabel,
                            overallScore: analysis.overallScore,
                            headlineCount: analysis.headlineCount,
                            fetchedAt: analysis.fetchedAt,
                        }))}
                        columns={comparisonColumns}
                        scroll={{ x: 650 }}
                        locale={{ emptyText: <Empty description="No company analyses loaded." /> }}
                    />
                    <Text type="secondary" className="qs-news-comparison-note">
                        Net sentiment score is positive minus negative model output, not confidence. The existing API does not provide a market-wide sentiment measure.
                    </Text>
                </Card>
            </section>
        </div>
    );
}
