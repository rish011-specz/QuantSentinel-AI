// src/components/NewsSentimentPanel.jsx
// Real headlines from Google News, scored by FinBERT (Python service on port 8000).
// Everything shown comes from the service response. Nothing is invented.

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Empty, Select, Skeleton, Space, Tag, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { fetchCompanySentiment, NEWS_COMPANIES, SENTIMENT_LABELS } from '../features/news/newsSentimentApi';

const { Text } = Typography;
const DASH = '\u2014';
const DOT = '\u00B7';

function formatDate(v) {
    if (!v) return '';
    const d = dayjs(v);
    return d.isValid() ? d.format('DD MMM, HH:mm') : String(v).slice(0, 25);
}

function formatNetScore(score) {
    if (typeof score !== 'number' || !Number.isFinite(score)) return null;
    return `Net score ${score > 0 ? '+' : ''}${score.toFixed(2)}`;
}

const NewsSentimentPanel = () => {
    const [symbol, setSymbol] = useState('TCS');
    const [tick, setTick] = useState(0);
    const [state, setState] = useState({ status: 'loading', error: null, analysis: null });
    const company = NEWS_COMPANIES.find((item) => item.symbol === symbol) ?? NEWS_COMPANIES[0];

    useEffect(() => {
        let cancelled = false;
        let timedOut = false;
        const ctrl = new AbortController();
        const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 120000);
        setState((p) => ({ ...p, status: 'loading', error: null }));
        fetchCompanySentiment(company, { signal: ctrl.signal, limit: 10 })
            .then((analysis) => {
                if (cancelled) return;
                setState({ status: 'done', error: null, analysis });
            })
            .catch((err) => {
                if (cancelled) return;
                let msg = err.message;
                if (timedOut) msg = 'The service took longer than 2 minutes. The model may still be loading. Try again.';
                else if (err.name === 'TypeError' || msg === 'Failed to fetch') msg = 'The sentiment service is not running. Start it: cd ml-service, then uvicorn main:app --port 8000';
                setState({ status: 'error', error: msg, analysis: null });
            })
            .finally(() => clearTimeout(timer));
        return () => { cancelled = true; clearTimeout(timer); ctrl.abort(); };
    }, [company, tick]);

    const items = state.analysis?.items ?? [];
    const summary = useMemo(() => {
        const analysis = state.analysis;
        if (!analysis) return null;
        const n = analysis.headlineCount;
        const pos = analysis.counts.positive;
        const neg = analysis.counts.negative;
        const neu = analysis.counts.neutral;
        const mood = analysis.overallLabel || 'Unavailable';
        const moodKey = ['positive', 'negative', 'neutral'].includes(mood.toLowerCase())
            ? mood.toLowerCase()
            : 'unavailable';
        return { n, pos, neg, neu, unknown: Math.max(0, items.length - pos - neg - neu), mood, moodKey };
    }, [items.length, state.analysis]);

    const rawBlock = state.analysis?.raw ? (
        <details className="qs-sentiment-raw">
            <summary>Show raw service response</summary>
            <pre>
                {JSON.stringify(state.analysis.raw, null, 2).slice(0, 2500)}
            </pre>
        </details>
    ) : null;

    return (
        <div className="qs-dashboard-sentiment">
            <div className="qs-sentiment-toolbar">
                <span className="qs-sentiment-toolbar-label">News sentiment</span>
                <Space size={8} wrap>
                    <Select
                        className="qs-sentiment-company-select"
                        size="small"
                        value={symbol}
                        onChange={setSymbol}
                        options={NEWS_COMPANIES.map((item) => ({ value: item.symbol, label: `${item.name} (${item.symbol})` }))}
                    />
                    <Button
                        size="small"
                        aria-label="Refresh sentiment"
                        icon={<ReloadOutlined />}
                        onClick={() => setTick((t) => t + 1)}
                        loading={state.status === 'loading'}
                    />
                </Space>
            </div>

            {state.status === 'loading' ? (
                <div className="qs-sentiment-loading">
                    <Skeleton active paragraph={{ rows: 5 }} />
                    <Text type="secondary">Scoring headlines with FinBERT. The first request can take a minute while the model loads.</Text>
                </div>
            ) : state.status === 'error' ? (
                <Alert
                    className="qs-sentiment-alert"
                    type="error"
                    showIcon
                    message="Sentiment could not be loaded"
                    description={state.error}
                    action={<Button size="small" onClick={() => setTick((t) => t + 1)}>Retry</Button>}
                />
            ) : !summary || summary.n === 0 ? (
                <div className="qs-sentiment-empty">
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`No relevant headlines were returned for ${company.name}.`} />
                    {rawBlock}
                </div>
            ) : (
                <>
                    <div className="qs-sentiment-summary">
                        <div className="qs-sentiment-summary-heading">
                            <span className={`qs-sentiment-mood qs-sentiment-mood--${summary.moodKey}`}>{summary.mood}</span>
                            <Text type="secondary" className="qs-sentiment-summary-counts">
                                {summary.pos} positive {DOT} {summary.neg} negative {DOT} {summary.neu} neutral of {summary.n} headlines
                            </Text>
                        </div>
                        <div
                            className="qs-sentiment-distribution"
                            role="img"
                            aria-label={`${summary.pos} positive, ${summary.neg} negative, ${summary.neu} neutral headlines`}
                        >
                            <div className="qs-sentiment-distribution__segment is-positive" style={{ width: `${(summary.pos / summary.n) * 100}%` }} />
                            <div className="qs-sentiment-distribution__segment is-neutral" style={{ width: `${(summary.neu / summary.n) * 100}%` }} />
                            <div className="qs-sentiment-distribution__segment is-negative" style={{ width: `${(summary.neg / summary.n) * 100}%` }} />
                        </div>
                    </div>

                    <div className="qs-sentiment-items">
                        {items.map((it, i) => {
                            const style = SENTIMENT_LABELS[it.label] || SENTIMENT_LABELS.unknown;
                            const sentiment = ['positive', 'negative', 'neutral'].includes(it.label) ? it.label : 'unknown';
                            const score = it.confidence !== null
                                ? `Confidence ${Math.round(it.confidence * 100)}%`
                                : formatNetScore(it.score);
                            const meta = [it.source, formatDate(it.published)].filter(Boolean).join(` ${DOT} `);
                            const probabilities = ['positive', 'negative', 'neutral']
                                .filter((key) => Number.isFinite(it.probabilities[key]))
                                .map((key) => `${key.slice(0, 3)} ${Math.round(it.probabilities[key] * 100)}%`)
                                .join(` ${DOT} `);
                            return (
                                <div key={it.id || i} className="qs-sentiment-item">
                                    <div className={`qs-sentiment-item__accent is-${sentiment}`} />
                                    <div className="qs-sentiment-item__content">
                                        {it.link ? (
                                            <a className="qs-sentiment-item__headline" href={it.link} target="_blank" rel="noopener noreferrer">{it.title || DASH}</a>
                                        ) : (
                                            <div className="qs-sentiment-item__headline">{it.title || DASH}</div>
                                        )}
                                        {meta ? <Text className="qs-sentiment-item__meta" type="secondary">{meta}</Text> : null}
                                        {it.summary ? <Text className="qs-sentiment-item__summary" type="secondary">{it.summary}</Text> : null}
                                    </div>
                                    <div className="qs-sentiment-item__scoring">
                                        <Tag color={style.tag} style={{ marginRight: 0 }}>{style.text}</Tag>
                                        {score ? <div><Text className="qs-sentiment-item__score" type="secondary">{score}</Text></div> : null}
                                        {probabilities ? <div><Text className="qs-sentiment-item__probabilities" type="secondary">{probabilities}</Text></div> : null}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {summary.unknown > 0 ? (
                        <Text className="qs-sentiment-unknown" type="warning">{summary.unknown} item(s) had a label this panel does not recognise.</Text>
                    ) : null}
                    <Text className="qs-sentiment-attribution" type="secondary">
                        {state.analysis.newsSource || 'News source'} headlines scored by {state.analysis.model || 'the sentiment model'} {DOT} data fetched {state.analysis.fetchedAt ? formatDate(state.analysis.fetchedAt) : 'timestamp unavailable'}. This is the mood of headlines, not a price forecast.
                    </Text>
                    {rawBlock}
                </>
            )}
        </div>
    );
};

export default NewsSentimentPanel;