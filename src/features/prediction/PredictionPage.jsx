import React, { useEffect, useState } from 'react';
import { Alert, Card, Col, Progress, Row, Select, Skeleton, Table, Tag, Typography } from 'antd';

const { Title, Text } = Typography;
const ML_URL = 'http://localhost:8000';
const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];
const pct = (x) => `${(x * 100).toFixed(1)}%`;

export default function PredictionPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [state, setState] = useState({ loading: true, error: null, data: null });

    useEffect(() => {
        let cancelled = false;
        setState({ loading: true, error: null, data: null });
        fetch(`${ML_URL}/lstm/predict?symbol=${symbol}`)
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.detail || 'Prediction failed.');
                if (!cancelled) setState({ loading: false, error: null, data: body });
            })
            .catch((err) => {
                if (!cancelled) {
                    const msg = err.message === 'Failed to fetch'
                        ? 'The ML service is not running. Start it: cd ml-service, then uvicorn main:app --port 8000'
                        : err.message;
                    setState({ loading: false, error: msg, data: null });
                }
            });
        return () => { cancelled = true; };
    }, [symbol]);

    const d = state.data;
    const wf = d?.walkForward;
    const bestBaseline = wf ? Math.max(wf.always_majority, wf.persistence) : null;
    const edge = wf ? wf.lstm - bestBaseline : null;

    const rows = wf ? [
        { key: 'lstm', model: 'LSTM', acc: wf.lstm },
        { key: 'maj', model: 'Baseline: always the usual direction', acc: wf.always_majority },
        { key: 'per', model: "Baseline: repeat today's direction", acc: wf.persistence },
    ] : [];

    return (
        <div className="qs-content fade-in">
            <Title level={2} style={{ marginTop: 0 }}>AI Prediction <Tag color="orange">Experimental</Tag></Title>

            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Educational experiment. Next-day direction is very hard to predict."
                description="This small LSTM is tested with walk-forward validation and compared with simple baselines below. Treat the output as a demonstration, not a signal. Not investment advice."
            />

            <div style={{ marginBottom: 16 }}>
                <Select value={symbol} onChange={setSymbol} style={{ width: 220 }} options={SYMBOLS.map((s) => ({ value: s, label: s }))} />
            </div>

            {state.loading ? (
                <Card><Skeleton active paragraph={{ rows: 4 }} /><Text type="secondary">Training on past candles, the first time takes a few seconds.</Text></Card>
            ) : state.error ? (
                <Alert type="error" showIcon message="Could not get a prediction" description={state.error} />
            ) : (
                <Row gutter={[16, 16]}>
                    <Col xs={24} xl={10}>
                        <Card title={`${d.symbol}: next trading day after ${d.asOf}`}>
                            <div style={{ textAlign: 'center' }}>
                                <Progress type="dashboard" percent={Math.round(d.probUp * 100)} format={(p) => `${p}% up`} strokeColor={d.direction === 'up' ? '#00c853' : '#ff3d5a'} />
                                <div style={{ fontSize: 18, fontWeight: 700 }}>Model leans: {d.direction.toUpperCase()}</div>
                                <Text type="secondary" style={{ fontSize: 12 }}>Probability from the model, trained on {d.trainedOn} past days. Data is end-of-day and may be a few days old.</Text>
                            </div>
                        </Card>
                    </Col>
                    <Col xs={24} xl={14}>
                        <Card title="How good has this model really been? (walk-forward, unseen days)">
                            {wf ? (
                                <>
                                    <Table size="small" pagination={false} rowKey="key" dataSource={rows}
                                        columns={[
                                            { title: 'Method', dataIndex: 'model' },
                                            { title: 'Direction accuracy', dataIndex: 'acc', align: 'right', render: (v) => <b>{pct(v)}</b> },
                                        ]} />
                                    <Alert
                                        style={{ marginTop: 12 }}
                                        type={edge > 0.02 ? 'info' : 'warning'}
                                        showIcon
                                        message={edge > 0.02
                                            ? `LSTM was ${(edge * 100).toFixed(1)} points above the best baseline on this stock. This is one stock and one period, not proof.`
                                            : 'The LSTM did not clearly beat the simple baselines on this stock. Treat its output as noise.'}
                                    />
                                    <Text type="secondary" style={{ fontSize: 12 }}>{wf.folds} test windows of 60 days each. Coin-flip level is about 50%.</Text>
                                </>
                            ) : (
                                <Alert type="info" showIcon message="No test results yet." description="Run python lstm_eval.py inside ml-service, then reload." />
                            )}
                        </Card>
                    </Col>
                </Row>
            )}
        </div>
    );
}