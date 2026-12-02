import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Input, Row, Select, Space, Table, Tag, Typography, message } from 'antd';
import { DislikeOutlined, LikeOutlined } from '@ant-design/icons';

const { Title, Text } = Typography;
const API = 'http://localhost:3001';
const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];

export function FeedbackButtons({ symbol, bias, onSaved }) {
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const send = async (verdict) => {
        setBusy(true);
        try {
            const res = await fetch(`${API}/api/feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ symbol, bias, verdict, note }),
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || 'Could not save.');
            message.success('Review saved. Thank you.');
            setNote('');
            if (onSaved) onSaved();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Input placeholder="Optional note: why do you agree or disagree?" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
            <Space>
                <Button icon={<LikeOutlined />} loading={busy} onClick={() => send('agree')}>I agree with this signal</Button>
                <Button icon={<DislikeOutlined />} loading={busy} danger onClick={() => send('disagree')}>I disagree</Button>
            </Space>
        </Space>
    );
}

export default function FeedbackPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [bias, setBias] = useState('bullish');
    const [state, setState] = useState({ loading: true, error: null, data: null });

    const load = useCallback(() => {
        fetch(`${API}/api/feedback`)
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error || 'Could not load.');
                setState({ loading: false, error: null, data: body });
            })
            .catch((err) => setState({ loading: false, error: err.message, data: null }));
    }, []);
    useEffect(() => { load(); }, [load]);

    const count = (v) => (state.data?.summary ?? []).filter((s) => s.verdict === v).reduce((a, s) => a + s.n, 0);
    const agree = count('agree');
    const disagree = count('disagree');
    const total = agree + disagree;

    return (
        <div className="qs-content fade-in">
            <Title level={2} style={{ marginTop: 0 }}>Signal Review <Tag color="blue">Human in the loop</Tag></Title>
            <Alert
                type="info" showIcon style={{ marginBottom: 16 }}
                message="You are the reviewer."
                description="The rule-based signals are only suggestions. Record whether you agree or disagree. Reviews are saved in a local database. They are collected for study and do not change the signal rules."
            />
            <Row gutter={[16, 16]}>
                <Col xs={24} xl={10}>
                    <Card title="Review a signal">
                        <Space direction="vertical" style={{ width: '100%' }}>
                            <Space wrap>
                                <Select value={symbol} onChange={setSymbol} style={{ width: 180 }} options={SYMBOLS.map((s) => ({ value: s, label: s }))} />
                                <Select value={bias} onChange={setBias} style={{ width: 140 }}
                                    options={['bullish', 'bearish', 'neutral'].map((b) => ({ value: b, label: b }))} />
                            </Space>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Pick the stock and the signal you saw on the AI Signals page, then give your verdict.
                            </Text>
                            <FeedbackButtons symbol={symbol} bias={bias} onSaved={load} />
                        </Space>
                    </Card>
                    <Card size="small" style={{ marginTop: 16 }} title="Totals">
                        <Text strong>{total}</Text> reviews: <Text style={{ color: '#00c853' }}>{agree} agree</Text>, <Text style={{ color: '#ff3d5a' }}>{disagree} disagree</Text>
                    </Card>
                </Col>
                <Col xs={24} xl={14}>
                    <Card title="Recent reviews" size="small">
                        {state.error ? (
                            <Alert type="error" showIcon message="Could not load reviews" description={state.error} />
                        ) : (
                            <Table size="small" rowKey="id" loading={state.loading} dataSource={state.data?.feedback ?? []} pagination={{ pageSize: 8 }}
                                columns={[
                                    { title: 'When', dataIndex: 'created_at' },
                                    { title: 'Stock', dataIndex: 'symbol' },
                                    { title: 'Signal', dataIndex: 'bias' },
                                    { title: 'Verdict', dataIndex: 'verdict', render: (v) => <Tag color={v === 'agree' ? 'green' : 'red'}>{v}</Tag> },
                                    { title: 'Note', dataIndex: 'note' },
                                ]} />
                        )}
                    </Card>
                </Col>
            </Row>
        </div>
    );
}