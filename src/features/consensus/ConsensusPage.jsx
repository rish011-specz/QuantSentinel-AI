import React, { useEffect, useState } from 'react';
import { Alert, Card, Col, Row, Select, Skeleton, Tag, Typography } from 'antd';

const { Title, Text } = Typography;
const API = 'http://localhost:3001';
const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];

const voteView = (v) => {
    if (!v || v.vote === null || v.vote === undefined) return { text: 'No vote', color: 'default' };
    const base = v.vote === 1 ? { text: 'Bullish', color: 'green' } : v.vote === -1 ? { text: 'Bearish', color: 'red' } : { text: 'Neutral', color: 'blue' };
    return v.counted ? base : { text: `${base.text} (not counted)`, color: 'default' };
};

function VoteCard({ title, vote, line }) {
    const view = voteView(vote);
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 }}>{title}</Text>
            <div style={{ margin: '6px 0' }}><Tag color={view.color} style={{ fontSize: 14, padding: '2px 10px' }}>{view.text}</Tag></div>
            <Text type="secondary" style={{ fontSize: 12 }}>{line}</Text>
        </Card>
    );
}

export default function ConsensusPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [state, setState] = useState({ loading: true, error: null, data: null });

    useEffect(() => {
        let cancelled = false;
        setState({ loading: true, error: null, data: null });
        fetch(`${API}/api/consensus/${symbol}`)
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error || 'Failed.');
                if (!cancelled) setState({ loading: false, error: null, data: body });
            })
            .catch((err) => { if (!cancelled) setState({ loading: false, error: err.message, data: null }); });
        return () => { cancelled = true; };
    }, [symbol]);

    const d = state.data;
    const c = d?.consensus;
    const type = !c ? 'info' : c.verdict.startsWith('Aligned') ? 'success' : c.verdict.startsWith('Conflict') ? 'warning' : 'info';

    return (
        <div className="qs-content fade-in">
            <Title level={2} style={{ marginTop: 0 }}>Consensus <Tag color="purple">LangGraph</Tag></Title>
            <Alert
                type="warning" showIcon style={{ marginBottom: 16 }}
                message="Educational explainer, not advice."
                description="This page only checks whether three sources agree: the rule-based signal, the LSTM and news sentiment. The LSTM counts only if it beat simple baselines in testing. The agreement has NOT been backtested and does not mean a stock will rise or fall."
            />
            <div style={{ marginBottom: 16 }}>
                <Select value={symbol} onChange={setSymbol} style={{ width: 220 }} options={SYMBOLS.map((s) => ({ value: s, label: s }))} />
            </div>

            {state.loading ? (
                <Card><Skeleton active paragraph={{ rows: 5 }} /><Text type="secondary">Collecting the signals. The first run can take a minute (model and stock list loading).</Text></Card>
            ) : state.error ? (
                <Alert type="error" showIcon message="Could not build the consensus" description={state.error} />
            ) : (
                <>
                    <Alert type={type} showIcon style={{ marginBottom: 16 }} message={<b>{c.verdict}</b>} description={`${d.symbol}, data as of ${d.asOf}`} />
                    <Row gutter={[16, 16]}>
                        <Col xs={24} md={8}><VoteCard title="Rule-based signal" vote={c.votes.rules} line={c.summary[0]} /></Col>
                        <Col xs={24} md={8}><VoteCard title="LSTM" vote={c.votes.lstm} line={c.summary[1]} /></Col>
                        <Col xs={24} md={8}><VoteCard title="News sentiment" vote={c.votes.sentiment} line={c.summary[2]} /></Col>
                    </Row>
                    {d.rule?.reasons ? (
                        <Card size="small" title="Why the rules said " style={{ marginTop: 16 }}>
                            <ul style={{ margin: 0, paddingLeft: 18 }}>
                                {d.rule.reasons.slice(0, 6).map((r, i) => <li key={i}>{typeof r === 'string' ? r : JSON.stringify(r)}</li>)}
                            </ul>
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
                </>
            )}
        </div>
    );
}