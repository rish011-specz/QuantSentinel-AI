import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Progress, Row, Select, Skeleton, Space, Table, Tag, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { ML_URL } from '../../services/config';

const { Title, Text } = Typography;
const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];
const pct = (x) => `${(x * 100).toFixed(1)}%`;

export default function PredictionPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [state, setState] = useState({ loading: true, error: null, data: null, summary: null });
    const [reloadKey, setReloadKey] = useState(0);

    const reload = useCallback(() => setReloadKey((k) => k + 1), []);

    useEffect(() => {
        let cancelled = false;
        setState((prev) => ({ ...prev, loading: true, error: null }));
        Promise.all([
            fetch(`${ML_URL}/lstm/predict?symbol=${encodeURIComponent(symbol)}`).then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.detail || 'Prediction failed.');
                return body;
            }),
            fetch(`${ML_URL}/lstm/results`)
                .then((res) => (res.ok ? res.json() : null))
                .catch(() => null),
        ])
            .then(([data, summary]) => {
                if (!cancelled) setState({ loading: false, error: null, data, summary });
            })
            .catch((err) => {
                if (!cancelled) {
                    const msg = err.message === 'Failed to fetch'
                        ? 'The ML service is not running. Start it: cd ml-service, then uvicorn main:app --port 8000'
                        : err.message;
                    setState({ loading: false, error: msg, data: null, summary: null });
                }
            });
        return () => { cancelled = true; };
    }, [symbol, reloadKey]);

    const d = state.data;
    const wf = d?.walkForward;
    const bestBaseline = wf ? Math.max(wf.always_majority, wf.persistence) : null;
    const edge = wf ? wf.lstm - bestBaseline : null;
    const staleDays = d?.asOf ? dayjs().diff(dayjs(d.asOf), 'day') : null;

    const rows = wf ? [
        { key: 'lstm', model: 'LSTM', acc: wf.lstm },
        { key: 'maj', model: 'Baseline: always the usual direction', acc: wf.always_majority },
        { key: 'per', model: "Baseline: repeat today's direction", acc: wf.persistence },
    ] : [];

    const allSummaryRows = state.summary?.per_symbol
        ? Object.entries(state.summary.per_symbol).map(([sym, m]) => ({
            key: sym,
            symbol: sym,
            folds: m.folds,
            lstm: m.lstm,
            always_majority: m.always_majority,
            persistence: m.persistence,
        }))
        : [];

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <Title level={2} style={{ margin: 0 }}>AI Prediction <Tag color="orange">Experimental</Tag></Title>
                <Button icon={<ReloadOutlined />} onClick={reload} loading={state.loading}>Refresh</Button>
            </div>

            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Educational experiment. Next-day direction is very hard to predict."
                description="This small LSTM is tested with chronological walk-forward validation and compared with simple baselines below. Classification accuracy does not imply profitability. Treat the output as a demonstration, not a trading signal or investment advice."
            />

            <Space style={{ marginBottom: 16 }}>
                <Text type="secondary">Stock:</Text>
                <Select value={symbol} onChange={setSymbol} style={{ width: 220 }} options={SYMBOLS.map((s) => ({ value: s, label: s }))} />
            </Space>

            {state.loading ? (
                <Card><Skeleton active paragraph={{ rows: 4 }} /><Text type="secondary">Training on past candles, the first time takes a few seconds.</Text></Card>
            ) : state.error ? (
                <Alert
                    type="error"
                    showIcon
                    message="Could not get a prediction"
                    description={state.error}
                    action={<Button size="small" onClick={reload}>Retry</Button>}
                />
            ) : (
                <>
                    {staleDays !== null && staleDays > 4 ? (
                        <Alert
                            type="info"
                            showIcon
                            style={{ marginBottom: 16 }}
                            message={`Data freshness notice: latest exported candle for ${d.symbol} is ${d.asOf} (${staleDays} days old).`}
                            description="Run exportCandles.js to refresh CSV candles in ml-service/data/."
                        />
                    ) : null}
                    <Row gutter={[16, 16]}>
                        <Col xs={24} xl={10}>
                            <Card title={`${d.symbol}: next trading day after ${d.asOf}`}>
                                <div style={{ textAlign: 'center' }}>
                                    <Progress type="dashboard" percent={Math.round(d.probUp * 100)} format={(p) => `${p}% up`} strokeColor={d.direction === 'up' ? '#00c853' : '#ff3d5a'} />
                                    <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Model leans: {d.direction.toUpperCase()}</div>
                                    <div style={{ marginBottom: 8 }}>
                                        <Tag>Margin from 50%: {typeof d.confidenceMargin === 'number' ? `${(d.confidenceMargin * 100).toFixed(1)}%` : `${(Math.abs(d.probUp - 0.5) * 200).toFixed(1)}%`}</Tag>
                                        <Tag>Uncalibrated score</Tag>
                                    </div>
                                    <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                                        Trained on {d.trainedOn} past trading days (end-of-day closes through {d.asOf}).
                                        {d.generatedAt ? ` Computed ${dayjs(d.generatedAt).format('DD MMM YYYY, HH:mm')}.` : ''}
                                    </Text>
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
                                        <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
                                            {wf.folds} test windows of {state.summary?.test_days ?? 60} days each. Coin-flip level is about 50%.
                                        </Text>
                                    </>
                                ) : (
                                    <Alert type="info" showIcon message="No test results yet." description="Run python lstm_eval.py inside ml-service, then reload." />
                                )}
                            </Card>
                        </Col>
                    </Row>

                    {allSummaryRows.length > 0 ? (
                        <Card
                            size="small"
                            style={{ marginTop: 16 }}
                            title={`All 10 stocks: walk-forward evaluation (${state.summary.seq}-day sequence, ${state.summary.test_days}-day test folds)`}
                        >
                            <Table
                                size="small"
                                rowKey="key"
                                pagination={false}
                                scroll={{ x: 600 }}
                                dataSource={allSummaryRows}
                                columns={[
                                    { title: 'Symbol', dataIndex: 'symbol', render: (s) => <Text strong>{s}</Text> },
                                    { title: 'Folds', dataIndex: 'folds', align: 'right' },
                                    { title: 'LSTM', dataIndex: 'lstm', align: 'right', render: pct },
                                    { title: 'Majority baseline', dataIndex: 'always_majority', align: 'right', render: pct },
                                    { title: 'Persistence baseline', dataIndex: 'persistence', align: 'right', render: pct },
                                ]}
                            />
                            {state.summary.average ? (
                                <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                                    10-stock average: LSTM {pct(state.summary.average.lstm)} vs Majority {pct(state.summary.average.always_majority)} vs Persistence {pct(state.summary.average.persistence)}.
                                </Text>
                            ) : null}
                        </Card>
                    ) : null}
                </>
            )}
        </div>
    );
}