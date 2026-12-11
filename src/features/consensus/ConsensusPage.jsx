import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Row, Select, Skeleton, Space, Tag, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { API_URL } from '../../services/config';
import { FeedbackButtons } from '../feedback/FeedbackPage';

const { Title, Text } = Typography;
const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];

const voteView = (v) => {
    if (!v) return { text: 'Unavailable / No vote', color: 'default' };
    if (v.status === 'approved') return { text: 'Within limits (R=1)', color: 'green' };
    if (v.status === 'vetoed') return { text: 'Guardrail veto (R=0)', color: 'red' };
    if (v.vote === null || v.vote === undefined) return { text: 'Unavailable / No vote', color: 'default' };
    const base = v.vote === 1 ? { text: 'Bullish', color: 'green' } : v.vote === -1 ? { text: 'Bearish', color: 'red' } : { text: 'Neutral', color: 'blue' };
    return v.counted ? base : { text: `${base.text} (not counted)`, color: 'default' };
};

function VoteCard({ title, vote, line, meta }) {
    const view = voteView(vote);
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 }}>{title}</Text>
            <div style={{ margin: '6px 0' }}><Tag color={view.color} style={{ fontSize: 14, padding: '2px 10px' }}>{view.text}</Tag></div>
            <div><Text type="secondary" style={{ fontSize: 12 }}>{line}</Text></div>
            {meta ? <div style={{ marginTop: 6 }}><Text type="secondary" style={{ fontSize: 11 }}>{meta}</Text></div> : null}
        </Card>
    );
}

export default function ConsensusPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [state, setState] = useState({ loading: true, error: null, data: null });
    const [reloadKey, setReloadKey] = useState(0);

    const reload = useCallback(() => setReloadKey((k) => k + 1), []);

    useEffect(() => {
        let cancelled = false;
        setState({ loading: true, error: null, data: null });
        fetch(`${API_URL}/api/consensus/${encodeURIComponent(symbol)}`)
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error || 'Failed.');
                if (!cancelled) setState({ loading: false, error: null, data: body });
            })
            .catch((err) => { if (!cancelled) setState({ loading: false, error: err.message, data: null }); });
        return () => { cancelled = true; };
    }, [symbol, reloadKey]);

    const d = state.data;
    const c = d?.consensus;
    const activeW = c?.weights || d?.activeWeights;
    const type = !c
        ? 'info'
        : c.verdict.startsWith('Vetoed')
            ? 'error'
            : c.verdict.startsWith('Aligned') || c.verdict.startsWith('Weighted bullish')
                ? 'success'
                : c.verdict.startsWith('Conflict') || c.verdict.startsWith('Weighted bearish')
                    ? 'warning'
                    : 'info';

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <Title level={2} style={{ margin: 0 }}>Consensus <Tag color="purple">LangGraph</Tag></Title>
                <Button icon={<ReloadOutlined />} onClick={reload} loading={state.loading}>Refresh</Button>
            </div>
            <Alert
                type="warning" showIcon style={{ marginBottom: 16 }}
                message="Educational explainer, not advice."
                description="This page checks whether three independent sources agree—the rule-based signal, the LSTM, and FinBERT news sentiment—and applies a deterministic Risk Guardrail (R ∈ {0, 1}) on ATR, annualized volatility, and 60-day drawdown. The LSTM vote counts only if it beat simple baselines in walk-forward testing. Consensus has NOT been backtested and is not a trade recommendation."
            />
            <Space style={{ marginBottom: 16 }}>
                <Text type="secondary">Stock:</Text>
                <Select value={symbol} onChange={setSymbol} style={{ width: 220 }} options={SYMBOLS.map((s) => ({ value: s, label: s }))} />
            </Space>

            {state.loading ? (
                <Card><Skeleton active paragraph={{ rows: 5 }} /><Text type="secondary">Collecting the signals. The first run can take a minute (model and stock list loading).</Text></Card>
            ) : state.error ? (
                <Alert
                    type="error"
                    showIcon
                    message="Could not build the consensus"
                    description={state.error}
                    action={<Button size="small" onClick={reload}>Retry</Button>}
                />
            ) : (
                <>
                    <Alert
                        type={type}
                        showIcon
                        style={{ marginBottom: 16 }}
                        message={(
                            <Space wrap>
                                <b>{c.verdict}</b>
                                {activeW ? (
                                    <Tag color="purple">
                                        Weights v{activeW.version ?? 1}: Rules {(activeW.rules * 100).toFixed(0)}% · LSTM {(activeW.lstm * 100).toFixed(0)}% · Sentiment {(activeW.sentiment * 100).toFixed(0)}%
                                    </Tag>
                                ) : null}
                                {typeof c.weightedScore === 'number' ? <Tag>Score {c.weightedScore > 0 ? '+' : ''}{c.weightedScore}</Tag> : null}
                            </Space>
                        )}
                        description={`${d.symbol}, candle data as of ${d.asOf}`}
                    />
                    <Row gutter={[16, 16]}>
                        <Col xs={24} md={12} xl={6}>
                            <VoteCard
                                title="Rule-based signal"
                                vote={c.votes.rules}
                                line={c.summary[0]}
                                meta={`Data as of ${d.asOf}`}
                            />
                        </Col>
                        <Col xs={24} md={12} xl={6}>
                            <VoteCard
                                title="LSTM"
                                vote={c.votes.lstm}
                                line={c.summary[1]}
                                meta={c.lstm?.ok
                                    ? `Data as of ${c.lstm.asOf}${typeof c.lstm.edge === 'number' ? ` · Edge vs baseline: ${(c.lstm.edge * 100).toFixed(1)} pp` : ''}`
                                    : `Unavailable: ${c.lstm?.error || 'no data'}`}
                            />
                        </Col>
                        <Col xs={24} md={12} xl={6}>
                            <VoteCard
                                title="News sentiment"
                                vote={c.votes.sentiment}
                                line={c.summary[2]}
                                meta={c.sentiment?.ok
                                    ? `Net sentiment: ${(c.sentiment.net * 100).toFixed(0)}% (${c.sentiment.n} headlines)`
                                    : `Unavailable: ${c.sentiment?.error || 'no recent headlines'}`}
                            />
                        </Col>
                        <Col xs={24} md={12} xl={6}>
                            <VoteCard
                                title="Risk guardrail"
                                vote={c.votes.risk}
                                line={c.summary[3] || c.risk?.reasons?.[0] || 'Risk telemetry unavailable.'}
                                meta={c.risk?.ok
                                    ? [
                                        c.risk.metrics?.atr_pct != null ? `ATR ${c.risk.metrics.atr_pct}%` : null,
                                        c.risk.metrics?.volatility_pct != null ? `Vol ${c.risk.metrics.volatility_pct}%` : null,
                                        c.risk.metrics?.max_drawdown_pct != null ? `60D DD ${c.risk.metrics.max_drawdown_pct}%` : null,
                                    ].filter(Boolean).join(' · ')
                                    : 'Limits: ATR ≤ 3.5% · Vol ≤ 35% · 60D DD ≥ -15%'}
                            />
                        </Col>
                    </Row>
                    {d.rule?.reasons?.length ? (
                        <Card size="small" title={`Why the rules said ${d.rule.bias}`} style={{ marginTop: 16 }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {d.rule.reasons.slice(0, 8).map((r, i) => (
                                    typeof r === 'string' ? (
                                        <Text key={i}>{r}</Text>
                                    ) : (
                                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                            <Tag color={r.effect > 0 ? 'success' : r.effect < 0 ? 'error' : 'default'} style={{ minWidth: 42, textAlign: 'center' }}>
                                                {r.effect > 0 ? `+${r.effect}` : r.effect}
                                            </Tag>
                                            <div>
                                                <Text strong>{r.rule}: </Text>
                                                <Text type="secondary">{r.text}</Text>
                                            </div>
                                        </div>
                                    )
                                ))}
                            </div>
                        </Card>
                    ) : null}
                    {c.notes?.length ? (
                        <Card size="small" title="Knowledge-base notes" style={{ marginTop: 16 }}>
                            {c.notes.map((n, i) => (
                                <div key={i} style={{ marginBottom: 8 }}>
                                    <Tag>{n.source}</Tag><Text type="secondary" style={{ fontSize: 12 }}>{n.text}</Text>
                                </div>
                            ))}
                        </Card>
                    ) : null}
                    <Card
                        size="small"
                        title="Record Signal Review (Human-in-the-Loop with Agent Provenance)"
                        style={{ marginTop: 16 }}
                    >
                        <FeedbackButtons
                            symbol={d.symbol}
                            bias={d.rule?.bias || 'neutral'}
                            signalAsOf={d.asOf}
                            signalId={`${d.symbol}:${d.asOf}`}
                            source="consensus"
                            agentVotes={{
                                rules: c.votes?.rules?.vote ?? null,
                                lstm: c.votes?.lstm?.counted ? c.votes.lstm.vote : null,
                                sentiment: c.votes?.sentiment?.counted ? c.votes.sentiment.vote : null,
                                riskApproved: c.votes?.risk?.approved ?? null,
                            }}
                        />
                    </Card>
                </>
            )}
        </div>
    );
}