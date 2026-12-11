// src/components/NewsSentimentPanel.jsx
// Real headlines from Google News, scored by FinBERT (Python service on port 8000).
// Everything shown comes from the service response. Nothing is invented.

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Empty, Select, Skeleton, Space, Tag, Typography, theme } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { ML_URL } from '../services/config';

const { Text } = Typography;
const MOOD_BAND = 0.2; // net sentiment beyond +/-0.2 counts as a clear mood
const DASH = '\u2014';
const DOT = '\u00B7';

const COMPANIES = [
    { symbol: 'RELIANCE', name: 'Reliance Industries', must: 'Reliance' },
    { symbol: 'TCS', name: 'Tata Consultancy Services', must: 'TCS' },
    { symbol: 'HDFCBANK', name: 'HDFC Bank', must: 'HDFC' },
    { symbol: 'INFY', name: 'Infosys', must: 'Infosys' },
    { symbol: 'ICICIBANK', name: 'ICICI Bank', must: 'ICICI' },
    { symbol: 'SBIN', name: 'State Bank of India', must: 'SBI' },
    { symbol: 'ITC', name: 'ITC Limited', must: 'ITC' },
    { symbol: 'LT', name: 'Larsen and Toubro', must: 'L&T' },
    { symbol: 'BHARTIARTL', name: 'Bharti Airtel', must: 'Airtel' },
    { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', must: 'Hindustan Unilever' },
];

const LABELS = {
    positive: { text: 'Positive', color: '#00c853', tag: 'green' },
    negative: { text: 'Negative', color: '#ff3d5a', tag: 'red' },
    neutral: { text: 'Neutral', color: '#8c9bb5', tag: 'default' },
    unknown: { text: 'Unrecognised', color: '#8c9bb5', tag: 'default' },
};

// The response shape is not fixed, so find the list of items that carry a "label".
function findItems(o) {
    if (Array.isArray(o)) {
        if (o.length && o.every((x) => x && typeof x === 'object') && o.some((x) => 'label' in x)) return o;
        for (const x of o) {
            const r = findItems(x);
            if (r) return r;
        }
    } else if (o && typeof o === 'object') {
        for (const v of Object.values(o)) {
            const r = findItems(v);
            if (r) return r;
        }
    }
    return null;
}

const asText = (v) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : v.name || v.title || '');

function normalise(it) {
    const raw = String(it.label ?? it.sentiment ?? '').toLowerCase();
    const label = LABELS[raw] && raw !== 'unknown' ? raw : 'unknown';
    let score = [it.score, it.confidence, it.probability].find((v) => typeof v === 'number');
    if (score === undefined && it.scores && typeof it.scores === 'object' && typeof it.scores[label] === 'number') score = it.scores[label];
    return {
        title: asText(it.title ?? it.headline ?? it.text),
        link: it.link ?? it.url ?? null,
        source: asText(it.source ?? it.publisher),
        published: it.published ?? it.date ?? it.pubDate ?? it.published_at ?? null,
        label,
        score,
    };
}

function formatDate(v) {
    if (!v) return '';
    const d = dayjs(v);
    return d.isValid() ? d.format('DD MMM, HH:mm') : String(v).slice(0, 25);
}

function formatScore(s) {
    if (typeof s !== 'number' || !Number.isFinite(s)) return null;
    return s >= 0 && s <= 1 ? `Confidence ${Math.round(s * 100)}%` : `Score ${s.toFixed(2)}`;
}

const NewsSentimentPanel = () => {
    const { token } = theme.useToken();
    const [symbol, setSymbol] = useState('TCS');
    const [tick, setTick] = useState(0);
    const [state, setState] = useState({ status: 'loading', error: null, items: [], raw: null, at: null });
    const company = COMPANIES.find((c) => c.symbol === symbol) ?? COMPANIES[0];

    useEffect(() => {
        let cancelled = false;
        let timedOut = false;
        const ctrl = new AbortController();
        const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, 120000);
        setState((p) => ({ ...p, status: 'loading', error: null }));
        const url = `${ML_URL}/sentiment?company=${encodeURIComponent(company.name)}&must=${encodeURIComponent(company.must)}&limit=10`;
        fetch(url, { signal: ctrl.signal })
            .then(async (res) => {
                const body = await res.json().catch(() => null);
                if (!res.ok) {
                    const d = body?.detail;
                    throw new Error(d ? (typeof d === 'string' ? d : JSON.stringify(d)) : `HTTP ${res.status}`);
                }
                return body;
            })
            .then((body) => {
                if (cancelled) return;
                const found = findItems(body) ?? [];
                setState({ status: 'done', error: null, items: found.map(normalise), raw: body, at: Date.now() });
            })
            .catch((err) => {
                if (cancelled) return;
                let msg = err.message;
                if (timedOut) msg = 'The service took longer than 2 minutes. The model may still be loading. Try again.';
                else if (err.name === 'TypeError' || msg === 'Failed to fetch') msg = 'The sentiment service is not running. Start it: cd ml-service, then uvicorn main:app --port 8000';
                setState({ status: 'error', error: msg, items: [], raw: null, at: null });
            })
            .finally(() => clearTimeout(timer));
        return () => { cancelled = true; clearTimeout(timer); ctrl.abort(); };
    }, [company, tick]);

    const summary = useMemo(() => {
        const items = state.items;
        const n = items.length;
        const count = (l) => items.filter((i) => i.label === l).length;
        const pos = count('positive');
        const neg = count('negative');
        const neu = count('neutral');
        const net = n ? (pos - neg) / n : 0;
        const mood = net > MOOD_BAND ? 'Positive' : net < -MOOD_BAND ? 'Negative' : 'Mixed or neutral';
        const moodColor = net > MOOD_BAND ? LABELS.positive.color : net < -MOOD_BAND ? LABELS.negative.color : LABELS.neutral.color;
        return { n, pos, neg, neu, unknown: n - pos - neg - neu, mood, moodColor };
    }, [state.items]);

    const label = { fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: token.colorTextSecondary };

    const rawBlock = state.raw ? (
        <details style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontSize: 12, color: token.colorTextSecondary }}>Show raw service response</summary>
            <pre style={{ fontSize: 11, maxHeight: 200, overflow: 'auto', margin: '6px 0 0', color: token.colorTextSecondary }}>
                {JSON.stringify(state.raw, null, 2).slice(0, 2500)}
            </pre>
        </details>
    ) : null;

    return (
        <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                <span style={label}>News sentiment</span>
                <Space size={8} wrap>
                    <Select
                        size="small"
                        value={symbol}
                        onChange={setSymbol}
                        style={{ width: 210 }}
                        options={COMPANIES.map((c) => ({ value: c.symbol, label: `${c.name} (${c.symbol})` }))}
                    />
                    <Button size="small" icon={<ReloadOutlined />} onClick={() => setTick((t) => t + 1)} loading={state.status === 'loading'} />
                </Space>
            </div>

            {state.status === 'loading' ? (
                <>
                    <Skeleton active paragraph={{ rows: 5 }} />
                    <Text type="secondary" style={{ fontSize: 12 }}>Scoring headlines with FinBERT. The first request can take a minute while the model loads.</Text>
                </>
            ) : state.status === 'error' ? (
                <Alert
                    type="error"
                    showIcon
                    message="Sentiment could not be loaded"
                    description={state.error}
                    action={<Button size="small" onClick={() => setTick((t) => t + 1)}>Retry</Button>}
                />
            ) : summary.n === 0 ? (
                <>
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`No relevant headlines were returned for ${company.name}.`} />
                    {rawBlock}
                </>
            ) : (
                <>
                    <div style={{ marginBottom: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 20, fontWeight: 700, color: summary.moodColor }}>{summary.mood}</span>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                {summary.pos} positive {DOT} {summary.neg} negative {DOT} {summary.neu} neutral of {summary.n} headlines
                            </Text>
                        </div>
                        <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 8, background: token.colorFillSecondary }} title={`${summary.pos} positive, ${summary.neg} negative, ${summary.neu} neutral`}>
                            <div style={{ width: `${(summary.pos / summary.n) * 100}%`, background: LABELS.positive.color }} />
                            <div style={{ width: `${(summary.neu / summary.n) * 100}%`, background: LABELS.neutral.color }} />
                            <div style={{ width: `${(summary.neg / summary.n) * 100}%`, background: LABELS.negative.color }} />
                        </div>
                    </div>

                    <div>
                        {state.items.map((it, i) => {
                            const style = LABELS[it.label];
                            const score = formatScore(it.score);
                            const meta = [it.source, formatDate(it.published)].filter(Boolean).join(` ${DOT} `);
                            return (
                                <div key={i} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: `1px solid ${token.colorBorderSecondary}`, alignItems: 'flex-start' }}>
                                    <div style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, background: style.color, flex: '0 0 3px' }} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        {it.link ? (
                                            <a href={it.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, lineHeight: 1.4, color: token.colorText, display: 'block' }}>{it.title || DASH}</a>
                                        ) : (
                                            <div style={{ fontSize: 14, lineHeight: 1.4 }}>{it.title || DASH}</div>
                                        )}
                                        {meta ? <Text type="secondary" style={{ fontSize: 12 }}>{meta}</Text> : null}
                                    </div>
                                    <div style={{ flex: '0 0 auto', textAlign: 'right' }}>
                                        <Tag color={style.tag} style={{ marginRight: 0 }}>{style.text}</Tag>
                                        {score ? <div><Text type="secondary" style={{ fontSize: 11 }}>{score}</Text></div> : null}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {summary.unknown > 0 ? (
                        <Text type="warning" style={{ fontSize: 12, display: 'block' }}>{summary.unknown} item(s) had a label this panel does not recognise.</Text>
                    ) : null}
                    <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                        Google News headlines (about the last 7 days) scored by FinBERT {DOT} updated {state.at ? dayjs(state.at).format('HH:mm') : DASH}. This is the mood of headlines, not a price forecast.
                    </Text>
                    {rawBlock}
                </>
            )}
        </div>
    );
};

export default NewsSentimentPanel;