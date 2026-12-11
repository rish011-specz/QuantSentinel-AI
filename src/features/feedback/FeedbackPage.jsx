import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Empty,
    Input,
    Progress,
    Row,
    Select,
    Space,
    Statistic,
    Table,
    Tabs,
    Tag,
    Typography,
    message,
} from 'antd';
import {
    CheckCircleOutlined,
    CloseCircleOutlined,
    DislikeOutlined,
    HistoryOutlined,
    LikeOutlined,
    QuestionCircleOutlined,
    ReloadOutlined,
    RollbackOutlined,
    SafetyCertificateOutlined,
    ThunderboltOutlined,
} from '@ant-design/icons';
import { API_URL } from '../../services/config';

const { Title, Text, Paragraph } = Typography;
const SYMBOLS = ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'SBIN', 'ITC', 'LT', 'BHARTIARTL', 'HINDUNILVR'];

const VALIDATION_TAG = {
    pending: { color: 'processing', label: 'Pending' },
    validated: { color: 'success', label: 'Validated' },
    rejected: { color: 'default', label: 'Rejected' },
};

const VERDICT_COLOR = {
    agree: 'green',
    disagree: 'red',
    uncertain: 'gold',
};

const RUN_RESULT_COLOR = {
    APPLIED: 'success',
    DRY_RUN: 'processing',
    REJECTED_INSUFFICIENT_DATA: 'warning',
    REJECTED_NO_IMPROVEMENT: 'orange',
};

export function FeedbackButtons({
    symbol,
    bias,
    signalAsOf = null,
    signalId = null,
    source = 'manual',
    agentVotes = null,
    onSaved,
}) {
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const send = async (verdict) => {
        setBusy(true);
        try {
            const res = await fetch(`${API_URL}/api/feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ symbol, bias, verdict, note, signalAsOf, signalId, source, agentVotes }),
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || 'Could not save.');
            message.success(
                `Review #${body.id} saved (${symbol} · ${bias} · ${verdict})${body.ragSynced ? ' & synced to RAG' : ''}.`
            );
            setNote('');
            if (onSaved) onSaved(body);
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Space direction="vertical" style={{ width: '100%' }}>
            <Input
                placeholder="Optional rationale: why do you agree, disagree, or feel uncertain?"
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
            />
            <Space wrap>
                <Button icon={<LikeOutlined />} loading={busy} onClick={() => send('agree')}>
                    I agree
                </Button>
                <Button icon={<DislikeOutlined />} loading={busy} danger onClick={() => send('disagree')}>
                    I disagree
                </Button>
                <Button icon={<QuestionCircleOutlined />} loading={busy} onClick={() => send('uncertain')}>
                    Uncertain
                </Button>
            </Space>
        </Space>
    );
}

const pct = (v) => (typeof v === 'number' ? `${(v * 100).toFixed(1)}%` : '—');

export default function FeedbackPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [bias, setBias] = useState('bullish');
    const [state, setState] = useState({ loading: true, error: null, data: null, learning: null });
    const [busyAction, setBusyAction] = useState(false);

    const load = useCallback(() => {
        setState((prev) => ({ ...prev, loading: !prev.data, error: null }));
        Promise.all([
            fetch(`${API_URL}/api/feedback`).then(async (r) => {
                const b = await r.json();
                if (!r.ok) throw new Error(b.error || 'Could not load reviews.');
                return b;
            }),
            fetch(`${API_URL}/api/feedback/learning/status`).then(async (r) => {
                const b = await r.json();
                if (!r.ok) throw new Error(b.error || 'Could not load learning status.');
                return b;
            }),
        ])
            .then(([data, learning]) => setState({ loading: false, error: null, data, learning }))
            .catch((err) => setState({ loading: false, error: err.message, data: null, learning: null }));
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const handleValidate = async (id, validationStatus) => {
        setBusyAction(true);
        try {
            const res = await fetch(`${API_URL}/api/feedback/${id}/validate`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ validationStatus }),
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || 'Validation update failed.');
            message.success(`Feedback #${id} marked ${validationStatus}.`);
            load();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleLearningRun = async (applyIfValid) => {
        setBusyAction(true);
        try {
            const res = await fetch(`${API_URL}/api/feedback/learning/run`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ applyIfValid }),
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || 'Learning run failed.');
            const r = body.run;
            if (r.applied) {
                message.success(`Applied weight update v${r.appliedVersion}: ${r.reason}`);
            } else {
                message.info(`${r.validationResult}: ${r.reason}`);
            }
            load();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleRollback = async (targetVersion) => {
        setBusyAction(true);
        try {
            const res = await fetch(`${API_URL}/api/feedback/learning/rollback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetVersion }),
            });
            const body = await res.json();
            if (!res.ok) throw new Error(body.error || 'Rollback failed.');
            message.success(`Rolled back to configuration from v${targetVersion} (now active as v${body.activeWeights.version}).`);
            load();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const countVerdict = (v) => (state.data?.summary ?? []).filter((s) => s.verdict === v).reduce((a, s) => a + s.n, 0);
    const agree = countVerdict('agree');
    const disagree = countVerdict('disagree');
    const uncertain = countVerdict('uncertain');
    const stats = state.learning?.stats ?? state.data?.stats ?? { total: 0, validated: 0, pending: 0, rejected: 0, eligibleForLearning: 0, minRequiredForLearning: 10 };
    const activeW = state.learning?.activeWeights;
    const versions = state.learning?.weightVersions ?? [];
    const previousW = versions.find((v) => !v.isActive) ?? null;
    const runs = state.learning?.learningRuns ?? [];
    const lastRun = runs[0] ?? null;

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
                <Title level={2} style={{ margin: 0 }}>
                    Signal Review & HITL Learning <Tag color="blue">Human in the loop</Tag>
                </Title>
                <Button icon={<ReloadOutlined />} onClick={load} loading={state.loading}>Refresh</Button>
            </div>

            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="3-Stage HITL Pipeline — Clear Separation of Storage, RAG Recall & Controlled Weight Adaptation"
                description={
                    <div>
                        <div><Text strong>Stage 1 (SQLite Storage):</Text> Submissions persist in <Text code>feedback.db</Text> as <Tag>Pending</Tag> until explicitly validated (raw disagreement is not automatically treated as training truth).</div>
                        <div><Text strong>Stage 1b (ChromaDB RAG):</Text> Notes are indexed into <Text code>signal-review-hitl</Text> so Quanty & Consensus retrieve qualitative study context.</div>
                        <div><Text strong>Stage 2 (Controlled Weight Adaptation):</Text> When {stats.minRequiredForLearning}+ validated directional reviews with recorded agent votes exist, bounded updates within <Tag>[0.15, 0.65]</Tag> adjust directional weights only after chronological holdout checks. <Text strong>The Risk Guardrail (R ∈ &#123;0, 1&#125;) remains strictly independent and can never be overridden.</Text></div>
                    </div>
                }
            />

            <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                <Col xs={12} sm={8} xl={4}><Card size="small"><Statistic title="Total Reviews" value={stats.total} /></Card></Col>
                <Col xs={12} sm={8} xl={4}><Card size="small"><Statistic title="Validated" value={stats.validated} valueStyle={{ color: '#00e676' }} /></Card></Col>
                <Col xs={12} sm={8} xl={4}><Card size="small"><Statistic title="Pending Review" value={stats.pending} valueStyle={{ color: '#1677ff' }} /></Card></Col>
                <Col xs={12} sm={8} xl={4}><Card size="small"><Statistic title="Uncertain" value={uncertain} /></Card></Col>
                <Col xs={12} sm={8} xl={4}>
                    <Card size="small">
                        <Statistic title="Learning-Eligible" value={`${stats.eligibleForLearning} / ${stats.minRequiredForLearning}`} />
                    </Card>
                </Col>
                <Col xs={12} sm={8} xl={4}>
                    <Card size="small">
                        <Statistic title="Active Weights" value={activeW ? `v${activeW.version}` : '—'} />
                    </Card>
                </Col>
            </Row>

            {state.error ? (
                <Alert
                    type="error"
                    showIcon
                    message="Could not load HITL & learning telemetry"
                    description={state.error}
                    action={<Button size="small" onClick={load}>Retry</Button>}
                />
            ) : (
                <Tabs
                    defaultActiveKey="reviews"
                    items={[
                        {
                            key: 'reviews',
                            label: `Reviews & Validation (${stats.total})`,
                            children: (
                                <Row gutter={[16, 16]}>
                                    <Col xs={24} xl={9}>
                                        <Card title="Submit a signal review" size="small">
                                            <Space direction="vertical" style={{ width: '100%' }}>
                                                <Space wrap>
                                                    <Select value={symbol} onChange={setSymbol} style={{ width: 175 }} options={SYMBOLS.map((s) => ({ value: s, label: s }))} />
                                                    <Select
                                                        value={bias}
                                                        onChange={setBias}
                                                        style={{ width: 155 }}
                                                        options={[
                                                            { value: 'bullish', label: 'Bullish bias' },
                                                            { value: 'bearish', label: 'Bearish bias' },
                                                            { value: 'neutral', label: 'Neutral bias' },
                                                        ]}
                                                    />
                                                </Space>
                                                <Alert
                                                    type="info"
                                                    message={<Text>Reviewing: <Text strong>{symbol}</Text> · <Tag color={bias === 'bullish' ? 'green' : bias === 'bearish' ? 'red' : 'blue'}>{bias}</Tag></Text>}
                                                />
                                                <FeedbackButtons symbol={symbol} bias={bias} source="feedback_page" onSaved={load} />
                                                <Text type="secondary" style={{ fontSize: 11 }}>
                                                    Breakdown: <Text style={{ color: '#00c853' }}>{agree} agree</Text> · <Text style={{ color: '#ff3d5a' }}>{disagree} disagree</Text> · {uncertain} uncertain.
                                                    Tip: Submitting from the <Text strong>Consensus</Text> page also attaches live agent vote provenance required for Stage-2 weight learning.
                                                </Text>
                                            </Space>
                                        </Card>
                                    </Col>
                                    <Col xs={24} xl={15}>
                                        <Card title="Stored Reviews & Validation Queue" size="small">
                                            <Table
                                                size="small"
                                                rowKey="id"
                                                loading={state.loading}
                                                dataSource={state.data?.feedback ?? []}
                                                pagination={{ pageSize: 8 }}
                                                scroll={{ x: 720 }}
                                                columns={[
                                                    { title: 'ID', dataIndex: 'id', width: 55 },
                                                    {
                                                        title: 'Stock / When',
                                                        key: 'stock',
                                                        width: 150,
                                                        render: (_, r) => (
                                                            <div>
                                                                <Text strong>{r.symbol}</Text>{' '}
                                                                <Tag color={r.bias === 'bullish' ? 'green' : r.bias === 'bearish' ? 'red' : 'blue'}>{r.bias}</Tag>
                                                                <div><Text type="secondary" style={{ fontSize: 11 }}>{r.signalAsOf || r.created_at}</Text></div>
                                                            </div>
                                                        ),
                                                    },
                                                    {
                                                        title: 'Verdict',
                                                        dataIndex: 'verdict',
                                                        width: 100,
                                                        render: (v) => <Tag color={VERDICT_COLOR[v] || 'default'}>{v}</Tag>,
                                                    },
                                                    {
                                                        title: 'Provenance',
                                                        key: 'prov',
                                                        width: 130,
                                                        render: (_, r) => (
                                                            <div>
                                                                <Tag>{r.source}</Tag>
                                                                <div>
                                                                    <Text type="secondary" style={{ fontSize: 11 }}>
                                                                        {r.agentVotes ? 'Agent votes saved' : 'No agent votes'}
                                                                    </Text>
                                                                </div>
                                                            </div>
                                                        ),
                                                    },
                                                    {
                                                        title: 'Validation',
                                                        key: 'val',
                                                        width: 190,
                                                        render: (_, r) => {
                                                            const tag = VALIDATION_TAG[r.validationStatus] || VALIDATION_TAG.pending;
                                                            return (
                                                                <Space direction="vertical" size={4}>
                                                                    <Tag color={tag.color}>{tag.label}</Tag>
                                                                    {r.validationStatus === 'pending' ? (
                                                                        <Space size={4}>
                                                                            <Button size="small" type="link" icon={<CheckCircleOutlined />} style={{ padding: 0 }} disabled={busyAction} onClick={() => handleValidate(r.id, 'validated')}>
                                                                                Validate
                                                                            </Button>
                                                                            <Button size="small" type="link" danger icon={<CloseCircleOutlined />} style={{ padding: 0 }} disabled={busyAction} onClick={() => handleValidate(r.id, 'rejected')}>
                                                                                Reject
                                                                            </Button>
                                                                        </Space>
                                                                    ) : null}
                                                                </Space>
                                                            );
                                                        },
                                                    },
                                                    { title: 'Note', dataIndex: 'note', render: (v) => v || '—' },
                                                ]}
                                            />
                                        </Card>
                                    </Col>
                                </Row>
                            ),
                        },
                        {
                            key: 'learning',
                            label: `Learning & Weight Adaptation`,
                            children: (
                                <Space direction="vertical" style={{ width: '100%' }} size={16}>
                                    <Row gutter={[16, 16]}>
                                        <Col xs={24} md={12}>
                                            <Card
                                                size="small"
                                                title={<><SafetyCertificateOutlined /> Current vs. Previous Consensus Weights</>}
                                                extra={activeW ? <Tag color="purple">Active v{activeW.version} ({activeW.source})</Tag> : null}
                                            >
                                                {activeW ? (
                                                    <Space direction="vertical" style={{ width: '100%' }} size={10}>
                                                        {['rules', 'lstm', 'sentiment'].map((k) => (
                                                            <div key={k}>
                                                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                                    <Text strong style={{ textTransform: 'uppercase', fontSize: 12 }}>{k}</Text>
                                                                    <Text>
                                                                        {pct(activeW[k])}
                                                                        {previousW ? <Text type="secondary" style={{ fontSize: 11 }}> (prev v{previousW.version}: {pct(previousW[k])})</Text> : null}
                                                                    </Text>
                                                                </div>
                                                                <Progress percent={Math.round(activeW[k] * 100)} size="small" showInfo={false} />
                                                            </div>
                                                        ))}
                                                        <Alert
                                                            type="success"
                                                            showIcon
                                                            message="Risk Guardrail Independence Preserved"
                                                            description="Directional weights always stay bounded within [15%, 65%] (sum = 100%). Risk Guardrail (R ∈ {0, 1}) is NOT weighted and cannot be weakened or bypassed by feedback."
                                                        />
                                                    </Space>
                                                ) : <Empty description="No weight configuration loaded." />}
                                            </Card>
                                        </Col>
                                        <Col xs={24} md={12}>
                                            <Card
                                                size="small"
                                                title="Controlled Adaptation & Chronological Evaluation"
                                                extra={(
                                                    <Space>
                                                        <Button size="small" loading={busyAction} onClick={() => handleLearningRun(false)}>Dry Run</Button>
                                                        <Button size="small" type="primary" icon={<ThunderboltOutlined />} loading={busyAction} onClick={() => handleLearningRun(true)}>Run Adaptation</Button>
                                                    </Space>
                                                )}
                                            >
                                                {lastRun ? (
                                                    <Space direction="vertical" style={{ width: '100%' }} size={8}>
                                                        <Space wrap>
                                                            <Tag color={RUN_RESULT_COLOR[lastRun.validationResult] || 'default'}>{lastRun.validationResult}</Tag>
                                                            <Text type="secondary" style={{ fontSize: 12 }}>{lastRun.createdAt}</Text>
                                                            <Text type="secondary" style={{ fontSize: 12 }}>Engine: {lastRun.engineVersion}</Text>
                                                        </Space>
                                                        <Paragraph style={{ marginBottom: 4, fontSize: 12 }}>{lastRun.reason}</Paragraph>
                                                        <Row gutter={[8, 8]}>
                                                            <Col span={12}><Statistic title="Baseline Holdout Acc." value={pct(lastRun.baselineAccuracy)} /></Col>
                                                            <Col span={12}><Statistic title="Adapted Holdout Acc." value={pct(lastRun.adaptedAccuracy)} /></Col>
                                                            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>Calibration / Eval: {lastRun.calibrationCount} / {lastRun.evalCount}</Text></Col>
                                                            <Col span={12}><Text type="secondary" style={{ fontSize: 12 }}>Period: {lastRun.evalPeriodStart || '—'} → {lastRun.evalPeriodEnd || '—'}</Text></Col>
                                                        </Row>
                                                        <Text type="secondary" style={{ fontSize: 11 }}>{lastRun.limitations}</Text>
                                                    </Space>
                                                ) : (
                                                    <Empty description={`No learning runs recorded yet (${stats.eligibleForLearning}/${stats.minRequiredForLearning} eligible validated reviews ready).`}>
                                                        <Button size="small" onClick={() => handleLearningRun(false)} loading={busyAction}>Run Evaluation Check</Button>
                                                    </Empty>
                                                )}
                                            </Card>
                                        </Col>
                                    </Row>
                                </Space>
                            ),
                        },
                        {
                            key: 'history',
                            label: `Weights & Run History (${versions.length} versions)`,
                            children: (
                                <Space direction="vertical" style={{ width: '100%' }} size={16}>
                                    <Card size="small" title={<><HistoryOutlined /> Weight Versions & Safe Rollback</>}>
                                        <Table
                                            size="small"
                                            rowKey="version"
                                            pagination={false}
                                            dataSource={versions}
                                            columns={[
                                                { title: 'Version', dataIndex: 'version', render: (v, r) => <Space><Text strong>v{v}</Text>{r.isActive ? <Tag color="green">Active</Tag> : null}</Space> },
                                                { title: 'Source', dataIndex: 'source', render: (s) => <Tag>{s}</Tag> },
                                                { title: 'Rules', dataIndex: 'rules', render: pct },
                                                { title: 'LSTM', dataIndex: 'lstm', render: pct },
                                                { title: 'Sentiment', dataIndex: 'sentiment', render: pct },
                                                { title: 'Reason', dataIndex: 'reason' },
                                                {
                                                    title: 'Action',
                                                    key: 'rb',
                                                    render: (_, r) => !r.isActive ? (
                                                        <Button size="small" icon={<RollbackOutlined />} loading={busyAction} onClick={() => handleRollback(r.version)}>
                                                            Rollback to v{r.version}
                                                        </Button>
                                                    ) : <Text type="secondary">Current</Text>,
                                                },
                                            ]}
                                        />
                                    </Card>
                                    <Card size="small" title="Learning Evaluation Runs">
                                        <Table
                                            size="small"
                                            rowKey="id"
                                            pagination={{ pageSize: 5 }}
                                            dataSource={runs}
                                            columns={[
                                                { title: 'Run #', dataIndex: 'id', width: 70 },
                                                { title: 'Timestamp', dataIndex: 'createdAt', width: 155 },
                                                { title: 'Result', dataIndex: 'validationResult', render: (v) => <Tag color={RUN_RESULT_COLOR[v]}>{v}</Tag> },
                                                { title: 'Samples', key: 'samp', render: (_, r) => `${r.validatedFeedbackCount} valid (${r.calibrationCount}/${r.evalCount})` },
                                                { title: 'Base Acc', dataIndex: 'baselineAccuracy', render: pct },
                                                { title: 'Adapted Acc', dataIndex: 'adaptedAccuracy', render: pct },
                                                { title: 'Reason', dataIndex: 'reason' },
                                            ]}
                                        />
                                    </Card>
                                </Space>
                            ),
                        },
                    ]}
                />
            )}
        </div>
    );
}
