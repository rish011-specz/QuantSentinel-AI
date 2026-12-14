import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Descriptions,
    Empty,
    Input,
    Progress,
    Row,
    Select,
    Skeleton,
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
    DatabaseOutlined,
    DislikeOutlined,
    ExperimentOutlined,
    HistoryOutlined,
    InfoCircleOutlined,
    LikeOutlined,
    QuestionCircleOutlined,
    ReloadOutlined,
    RollbackOutlined,
    SearchOutlined,
    SafetyCertificateOutlined,
    ThunderboltOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { API_URL } from '../../services/config';
import './feedback.css';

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

const pct = (value) => (typeof value === 'number' && Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : '—');
const count = (value) => (typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : '—');
const formatDate = (value) => (value && dayjs(value).isValid() ? dayjs(value).format('D MMM YYYY, HH:mm') : '—');

function isLearningEligible(record) {
    return record.validationStatus === 'validated'
        && ['agree', 'disagree'].includes(record.verdict)
        && ['bullish', 'bearish'].includes(record.bias)
        && record.agentVotes !== null
        && record.agentVotes !== undefined;
}

function getLearningOutcome(lastRun, stats) {
    if (lastRun?.applied) {
        return { label: `Model updated to v${lastRun.appliedVersion}`, color: 'success' };
    }
    if (lastRun?.validationResult === 'DRY_RUN') {
        return { label: 'Dry run; weights unchanged', color: 'processing' };
    }
    if (lastRun?.validationResult === 'REJECTED_NO_IMPROVEMENT') {
        return { label: 'No holdout improvement; weights unchanged', color: 'warning' };
    }
    if (lastRun?.validationResult === 'REJECTED_INSUFFICIENT_DATA') {
        return { label: 'Insufficient samples; weights unchanged', color: 'warning' };
    }
    if (lastRun) {
        return { label: lastRun.validationResult || 'Outcome recorded', color: 'error' };
    }
    if (stats.eligibleForLearning >= stats.minRequiredForLearning) {
        return { label: 'Eligible; no learning run recorded', color: 'processing' };
    }
    if (stats.pending > 0) {
        return { label: 'Validation pending', color: 'warning' };
    }
    return { label: 'Insufficient samples', color: 'warning' };
}

function getRecordLearningStatus(record) {
    if (record.validationStatus === 'pending') return { label: 'Validation pending', color: 'processing' };
    if (isLearningEligible(record)) return { label: 'Eligible for learning', color: 'success' };
    if (record.validationStatus === 'rejected') return { label: 'Rejected', color: 'default' };
    return { label: 'Not eligible', color: 'default' };
}

function MetricCard({ title, value, caption, tone, statusColor }) {
    return (
        <Card size="small" className={`qs-feedback-stat ${tone ? `qs-feedback-stat--${tone}` : ''}`}>
            <Text className="qs-feedback-stat__label">{title}</Text>
            {statusColor ? (
                <Tag color={statusColor} className="qs-feedback-stat__status">{value}</Tag>
            ) : (
                <Statistic value={value} />
            )}
            <Text type="secondary" className="qs-feedback-stat__caption">{caption}</Text>
        </Card>
    );
}

function ExpandedFeedback({ record }) {
    const votes = record.agentVotes && typeof record.agentVotes === 'object'
        ? Object.entries(record.agentVotes)
        : [];

    return (
        <div className="qs-feedback-expanded">
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} colon={false}>
                <Descriptions.Item label="Signal reference">{record.signalId || 'No signal ID recorded'}</Descriptions.Item>
                <Descriptions.Item label="Signal date">{formatDate(record.signalAsOf)}</Descriptions.Item>
                <Descriptions.Item label="Submitted">{formatDate(record.created_at)}</Descriptions.Item>
                <Descriptions.Item label="Validated">{formatDate(record.validatedAt)}</Descriptions.Item>
                <Descriptions.Item label="Source">{record.source || 'Not recorded'}</Descriptions.Item>
                <Descriptions.Item label="Validation note">{record.validationNote || 'No validation note recorded'}</Descriptions.Item>
            </Descriptions>
            <div className="qs-feedback-expanded__block">
                <Text strong>Reviewer note</Text>
                <Paragraph>{record.note || 'No reviewer note recorded.'}</Paragraph>
            </div>
            <div className="qs-feedback-expanded__block">
                <Text strong>Agent vote provenance</Text>
                {votes.length ? (
                    <Space wrap>
                        {votes.map(([agent, vote]) => <Tag key={agent}>{agent}: {String(vote)}</Tag>)}
                    </Space>
                ) : <Text type="secondary">No agent votes are attached to this record.</Text>}
            </div>
        </div>
    );
}

function ExpandedRun({ run }) {
    return (
        <div className="qs-feedback-expanded">
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} colon={false}>
                <Descriptions.Item label="Engine">{run.engineVersion || '—'}</Descriptions.Item>
                <Descriptions.Item label="Applied">{run.applied ? `Yes, v${run.appliedVersion}` : 'No; active weights were not updated'}</Descriptions.Item>
                <Descriptions.Item label="Evaluation period">{run.evalPeriodStart || '—'} to {run.evalPeriodEnd || '—'}</Descriptions.Item>
                <Descriptions.Item label="Baseline / adapted consistency">{pct(run.baselineConsistency)} / {pct(run.adaptedConsistency)}</Descriptions.Item>
                <Descriptions.Item label="Previous weights">{run.previousWeights ? JSON.stringify(run.previousWeights) : '—'}</Descriptions.Item>
                <Descriptions.Item label="Proposed weights">{run.proposedWeights ? JSON.stringify(run.proposedWeights) : '—'}</Descriptions.Item>
                <Descriptions.Item label="Applied weights">{run.appliedWeights ? JSON.stringify(run.appliedWeights) : '—'}</Descriptions.Item>
            </Descriptions>
            <div className="qs-feedback-expanded__block">
                <Text strong>Evaluation reason</Text>
                <Paragraph>{run.reason || 'No reason recorded.'}</Paragraph>
                {run.limitations ? <Text type="secondary">{run.limitations}</Text> : null}
            </div>
        </div>
    );
}

export default function FeedbackPage() {
    const [symbol, setSymbol] = useState('TCS');
    const [bias, setBias] = useState('bullish');
    const [state, setState] = useState({ loading: true, refreshing: false, error: null, data: null, learning: null });
    const [busyAction, setBusyAction] = useState(false);
    const [actionError, setActionError] = useState(null);
    const [searchText, setSearchText] = useState('');
    const [validationFilter, setValidationFilter] = useState('all');
    const [eligibilityFilter, setEligibilityFilter] = useState('all');

    const load = useCallback(async () => {
        setState((previous) => ({
            ...previous,
            loading: !previous.data,
            refreshing: Boolean(previous.data),
            error: null,
        }));
        try {
            const [data, learning] = await Promise.all([
                fetch(`${API_URL}/api/feedback`).then(async (response) => {
                    const body = await response.json();
                    if (!response.ok) throw new Error(body.error || 'Could not load reviews.');
                    return body;
                }),
                fetch(`${API_URL}/api/feedback/learning/status`).then(async (response) => {
                    const body = await response.json();
                    if (!response.ok) throw new Error(body.error || 'Could not load learning status.');
                    return body;
                }),
            ]);
            setState({ loading: false, refreshing: false, error: null, data, learning });
        } catch (error) {
            setState((previous) => ({
                ...previous,
                loading: false,
                refreshing: false,
                error: error.message || 'The feedback and learning APIs could not be reached.',
            }));
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const handleValidate = async (id, validationStatus) => {
        setBusyAction(true);
        setActionError(null);
        try {
            const response = await fetch(`${API_URL}/api/feedback/${id}/validate`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ validationStatus }),
            });
            const body = await response.json();
            if (!response.ok) throw new Error(body.error || 'Validation update failed.');
            message.success(`Feedback #${id} marked ${validationStatus}.`);
            await load();
        } catch (error) {
            setActionError(`Validation request failed: ${error.message}`);
            message.error(error.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleLearningRun = async (applyIfValid) => {
        setBusyAction(true);
        setActionError(null);
        try {
            const response = await fetch(`${API_URL}/api/feedback/learning/run`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ applyIfValid }),
            });
            const body = await response.json();
            if (!response.ok) throw new Error(body.error || 'Learning run failed.');
            const run = body.run;
            if (run.applied) {
                message.success(`Applied weight update v${run.appliedVersion}: ${run.reason}`);
            } else {
                message.info(`${run.validationResult}: ${run.reason}`);
            }
            await load();
        } catch (error) {
            setActionError(`No successful learning-run response was received: ${error.message}. Refresh to verify persisted history.`);
            message.error(error.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleRollback = async (targetVersion) => {
        setBusyAction(true);
        setActionError(null);
        try {
            const response = await fetch(`${API_URL}/api/feedback/learning/rollback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetVersion }),
            });
            const body = await response.json();
            if (!response.ok) throw new Error(body.error || 'Rollback failed.');
            message.success(`Rolled back to configuration from v${targetVersion} (now active as v${body.activeWeights.version}).`);
            await load();
        } catch (error) {
            setActionError(`Weight rollback failed: ${error.message}`);
            message.error(error.message);
        } finally {
            setBusyAction(false);
        }
    };

    const stats = state.learning?.stats ?? state.data?.stats ?? null;
    const summary = state.data?.summary ?? [];
    const countVerdict = (verdict) => summary
        .filter((entry) => entry.verdict === verdict)
        .reduce((total, entry) => total + (Number(entry.n) || 0), 0);
    const agree = countVerdict('agree');
    const disagree = countVerdict('disagree');
    const uncertain = countVerdict('uncertain');
    const activeWeights = state.learning?.activeWeights;
    const versions = state.learning?.weightVersions ?? [];
    const previousWeights = versions.find((version) => !version.isActive) ?? null;
    const runs = state.learning?.learningRuns ?? [];
    const lastRun = runs[0] ?? null;
    const auditLog = state.learning?.auditLog ?? [];
    const outcome = stats ? getLearningOutcome(lastRun, stats) : null;
    const minimumSamples = stats?.minRequiredForLearning;

    const filteredReviews = useMemo(() => {
        const query = searchText.trim().toLowerCase();
        return (state.data?.feedback ?? []).filter((record) => {
            const matchesQuery = !query || [
                record.symbol,
                record.bias,
                record.verdict,
                record.note,
                record.signalId,
                record.signalAsOf,
                record.source,
                record.validationStatus,
                record.validationNote,
            ].some((value) => String(value ?? '').toLowerCase().includes(query));
            const matchesValidation = validationFilter === 'all' || record.validationStatus === validationFilter;
            const matchesEligibility = eligibilityFilter === 'all'
                || (eligibilityFilter === 'eligible' ? isLearningEligible(record) : !isLearningEligible(record));
            return matchesQuery && matchesValidation && matchesEligibility;
        });
    }, [eligibilityFilter, searchText, state.data, validationFilter]);

    const resetReviewFilters = () => {
        setSearchText('');
        setValidationFilter('all');
        setEligibilityFilter('all');
    };

    const feedbackColumns = [
        {
            title: 'Stock',
            dataIndex: 'symbol',
            key: 'symbol',
            sorter: (a, b) => String(a.symbol).localeCompare(String(b.symbol)),
            render: (value, record) => (
                <div>
                    <Text strong>{value}</Text>
                    <div><Tag color={record.bias === 'bullish' ? 'green' : record.bias === 'bearish' ? 'red' : 'blue'}>{record.bias}</Tag></div>
                </div>
            ),
        },
        {
            title: 'Reference',
            key: 'reference',
            render: (_, record) => (
                <div>
                    <Text>{record.signalId || 'Manual review'}</Text>
                    <div><Text type="secondary">{record.signalAsOf ? `Signal: ${record.signalAsOf}` : 'No signal date'}</Text></div>
                </div>
            ),
        },
        {
            title: 'Feedback',
            dataIndex: 'verdict',
            key: 'verdict',
            sorter: (a, b) => String(a.verdict).localeCompare(String(b.verdict)),
            render: (value) => <Tag color={VERDICT_COLOR[value] || 'default'}>{value}</Tag>,
        },
        {
            title: 'Category / Source',
            dataIndex: 'source',
            key: 'source',
            sorter: (a, b) => String(a.source || '').localeCompare(String(b.source || '')),
            render: (value) => value ? <Tag>{value}</Tag> : '—',
        },
        {
            title: 'Submitted',
            dataIndex: 'created_at',
            key: 'created_at',
            sorter: (a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0),
            render: formatDate,
        },
        {
            title: 'Validation',
            dataIndex: 'validationStatus',
            key: 'validationStatus',
            sorter: (a, b) => String(a.validationStatus).localeCompare(String(b.validationStatus)),
            render: (value, record) => {
                const tag = VALIDATION_TAG[value] || VALIDATION_TAG.pending;
                return (
                    <Space direction="vertical" size={4}>
                        <Tag color={tag.color}>{tag.label}</Tag>
                        {value === 'pending' ? (
                            <Space size={4}>
                                <Button
                                    aria-label={`Validate feedback ${record.id}`}
                                    size="small"
                                    type="link"
                                    icon={<CheckCircleOutlined />}
                                    disabled={busyAction}
                                    onClick={() => handleValidate(record.id, 'validated')}
                                >Validate</Button>
                                <Button
                                    aria-label={`Reject feedback ${record.id}`}
                                    size="small"
                                    type="link"
                                    danger
                                    icon={<CloseCircleOutlined />}
                                    disabled={busyAction}
                                    onClick={() => handleValidate(record.id, 'rejected')}
                                >Reject</Button>
                            </Space>
                        ) : null}
                    </Space>
                );
            },
        },
        {
            title: 'Learning eligibility',
            key: 'eligibility',
            sorter: (a, b) => getRecordLearningStatus(a).label.localeCompare(getRecordLearningStatus(b).label),
            render: (_, record) => {
                const status = getRecordLearningStatus(record);
                return <Tag color={status.color}>{status.label}</Tag>;
            },
        },
    ];

    const runColumns = [
        { title: 'Run', dataIndex: 'id', width: 75, render: (value) => `#${value}` },
        { title: 'Timestamp', dataIndex: 'createdAt', sorter: (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0), render: formatDate },
        { title: 'Evaluation result', dataIndex: 'validationResult', render: (value) => <Tag color={RUN_RESULT_COLOR[value] || 'default'}>{value}</Tag> },
        {
            title: 'Samples',
            key: 'samples',
            render: (_, run) => (
                <div>
                    <Text>{count(run.validatedFeedbackCount)} eligible</Text>
                    <div><Text type="secondary">{count(run.calibrationCount)} training / {count(run.evalCount)} holdout</Text></div>
                </div>
            ),
        },
        { title: 'Baseline holdout accuracy', dataIndex: 'baselineAccuracy', render: pct },
        { title: 'Adapted holdout accuracy', dataIndex: 'adaptedAccuracy', render: pct },
    ];

    const auditColumns = [
        { title: 'Event', dataIndex: 'action', render: (value) => <Tag>{String(value || '').replaceAll('_', ' ')}</Tag> },
        { title: 'Actor', dataIndex: 'actor', render: (value) => value || '—' },
        { title: 'Timestamp', dataIndex: 'createdAt', sorter: (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0), render: formatDate },
        {
            title: 'Details',
            dataIndex: 'detail',
            render: (value) => {
                const details = value && typeof value === 'object' ? JSON.stringify(value) : '';
                return details ? `${details.slice(0, 140)}${details.length > 140 ? '…' : ''}` : '—';
            },
        },
    ];

    const weightColumns = [
        {
            title: 'Version',
            dataIndex: 'version',
            render: (value, record) => <Space><Text strong>v{value}</Text>{record.isActive ? <Tag color="green">Active</Tag> : null}</Space>,
        },
        { title: 'Created', dataIndex: 'createdAt', sorter: (a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0), render: formatDate },
        { title: 'Source', dataIndex: 'source', render: (value) => <Tag>{value}</Tag> },
        { title: 'Rules', dataIndex: 'rules', render: pct },
        { title: 'LSTM', dataIndex: 'lstm', render: pct },
        { title: 'Sentiment', dataIndex: 'sentiment', render: pct },
        { title: 'Reason', dataIndex: 'reason', render: (value) => value || '—' },
        {
            title: 'Action',
            key: 'rollback',
            render: (_, version) => !version.isActive ? (
                <Button size="small" icon={<RollbackOutlined />} loading={busyAction} onClick={() => handleRollback(version.version)}>
                    Rollback to v{version.version}
                </Button>
            ) : <Text type="secondary">Current</Text>,
        },
    ];

    const workflowSteps = stats ? [
        {
            title: 'Feedback collection',
            status: `${count(stats.total)} stored`,
            detail: 'Stored reviews are an input record, not a model update.',
            tone: 'blue',
        },
        {
            title: 'Validation',
            status: `${count(stats.validated)} validated · ${count(stats.pending)} pending`,
            detail: `${count(stats.rejected)} rejected; validation is an explicit human action.`,
            tone: stats.pending ? 'amber' : 'teal',
        },
        {
            title: 'Sample eligibility',
            status: `${count(stats.eligibleForLearning)} / ${count(minimumSamples)} minimum`,
            detail: 'Requires validated directional feedback with agent-vote provenance.',
            tone: stats.eligibleForLearning >= minimumSamples ? 'teal' : 'amber',
        },
        {
            title: 'Chronological split',
            status: lastRun ? `${count(lastRun.calibrationCount)} training / ${count(lastRun.evalCount)} holdout` : 'No run recorded',
            detail: lastRun
                ? `${lastRun.evalPeriodStart || '—'} to ${lastRun.evalPeriodEnd || '—'}`
                : 'Training and holdout counts are not available until an evaluation run.',
            tone: lastRun ? 'violet' : 'neutral',
        },
        {
            title: 'Learning evaluation',
            status: lastRun?.validationResult || 'Not run',
            detail: lastRun?.reason || 'No evaluation result is recorded.',
            tone: lastRun?.applied ? 'teal' : lastRun ? 'amber' : 'neutral',
        },
        {
            title: 'Model update',
            status: lastRun?.applied
                ? `Applied v${lastRun.appliedVersion}`
                : activeWeights ? `Unchanged at v${activeWeights.version}` : 'Not available',
            detail: lastRun?.applied
                ? 'A model-weight version was created by this run.'
                : 'Feedback collection and a rejected or dry run do not update active weights.',
            tone: lastRun?.applied ? 'teal' : 'neutral',
        },
    ] : [];

    return (
        <div className="qs-content fade-in qs-feedback-page">
            <header className="qs-feedback-header">
                <div>
                    <Space wrap size={10}>
                        <Title level={2} className="qs-feedback-title">Feedback & Continual Learning</Title>
                        <Tag color="blue">Human-in-the-loop</Tag>
                    </Space>
                    <Text type="secondary">Review signals, validate evidence, and inspect the existing learning lifecycle.</Text>
                </div>
                <Button
                    icon={<ReloadOutlined />}
                    onClick={() => void load()}
                    loading={state.loading || state.refreshing}
                >Refresh data</Button>
            </header>

            {state.error && state.data ? (
                <Alert
                    className="qs-feedback-alert"
                    type="warning"
                    showIcon
                    message="Refresh failed; showing the last successful response"
                    description={state.error}
                    action={<Button size="small" onClick={() => void load()}>Retry</Button>}
                />
            ) : null}
            {state.error && !state.data ? (
                <Alert
                    className="qs-feedback-alert"
                    type="error"
                    showIcon
                    message="Could not load feedback and learning telemetry"
                    description={state.error}
                    action={<Button size="small" onClick={() => void load()}>Retry</Button>}
                />
            ) : null}
            {actionError ? (
                <Alert
                    className="qs-feedback-alert"
                    type="error"
                    showIcon
                    message="Action was not confirmed"
                    description={actionError}
                    closable
                    onClose={() => setActionError(null)}
                />
            ) : null}

            {state.loading && !state.data ? (
                <div className="qs-feedback-loading" aria-label="Loading feedback and learning data">
                    <Skeleton active paragraph={{ rows: 2 }} />
                    <Skeleton active paragraph={{ rows: 5 }} />
                </div>
            ) : null}

            {state.data && stats && state.learning ? (
                <>
                    <Alert
                        className="qs-feedback-alert"
                        type="info"
                        showIcon
                        icon={<InfoCircleOutlined />}
                        message="Feedback collection is not model retraining"
                        description={
                            <span>
                                Reviews remain pending until explicitly validated. Learning eligibility additionally requires directional feedback with agent votes; evaluations use chronological training and holdout samples. The active model changes only when a run is recorded as applied. The API reports RAG sync at submission time only; it does not persist per-review sync status.
                            </span>
                        }
                    />

                    <Row gutter={[12, 12]} className="qs-feedback-metrics">
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Feedback submissions" value={count(stats.total)} caption="All stored records" /></Col>
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Positive feedback" value={count(agree)} caption="Agree verdicts" tone="positive" /></Col>
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Negative feedback" value={count(disagree)} caption="Disagree verdicts" tone="negative" /></Col>
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Uncertain" value={count(uncertain)} caption="Uncertain verdicts" tone="amber" /></Col>
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Pending validation" value={count(stats.pending)} caption="Awaiting human review" tone="blue" /></Col>
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Validated feedback" value={count(stats.validated)} caption="Not all validated records are learning-eligible" tone="positive" /></Col>
                        <Col xs={12} sm={8} xl={6}><MetricCard title="Learning-eligible samples" value={`${count(stats.eligibleForLearning)} / ${count(minimumSamples)}`} caption="Eligible / minimum required" tone="violet" /></Col>
                        <Col xs={12} sm={8} xl={6}>
                            <MetricCard
                                title="Learning status"
                                value={outcome.label}
                                caption={lastRun ? `Latest run: ${formatDate(lastRun.createdAt)}` : 'No learning run recorded'}
                                tone="status"
                                statusColor={outcome.color}
                            />
                        </Col>
                    </Row>

                    <Tabs
                        className="qs-feedback-tabs"
                        defaultActiveKey="reviews"
                        items={[
                            {
                                key: 'reviews',
                                label: `Feedback & Validation (${count(stats.total)})`,
                                children: (
                                    <Row gutter={[16, 16]}>
                                        <Col xs={24} xl={8}>
                                            <Card title={<><LikeOutlined /> Submit a signal review</>} size="small" className="qs-feedback-card">
                                                <Space direction="vertical" className="qs-feedback-form">
                                                    <Space wrap>
                                                        <Select
                                                            aria-label="Review stock symbol"
                                                            value={symbol}
                                                            onChange={setSymbol}
                                                            options={SYMBOLS.map((value) => ({ value, label: value }))}
                                                        />
                                                        <Select
                                                            aria-label="Review signal bias"
                                                            value={bias}
                                                            onChange={setBias}
                                                            options={[
                                                                { value: 'bullish', label: 'Bullish bias' },
                                                                { value: 'bearish', label: 'Bearish bias' },
                                                                { value: 'neutral', label: 'Neutral bias' },
                                                            ]}
                                                        />
                                                    </Space>
                                                    <Alert
                                                        type="info"
                                                        showIcon
                                                        message={<>Reviewing <Text strong>{symbol}</Text> · <Tag color={bias === 'bullish' ? 'green' : bias === 'bearish' ? 'red' : 'blue'}>{bias}</Tag></>}
                                                        description="Submissions from this form do not include agent votes. Use a signal-linked review when provenance is available."
                                                    />
                                                    <FeedbackButtons
                                                        symbol={symbol}
                                                        bias={bias}
                                                        source="feedback_page"
                                                        onSaved={() => void load()}
                                                    />
                                                    <Text type="secondary" className="qs-feedback-form__hint">
                                                        Agree and disagree are reviewer verdicts, not market outcomes. A review without agent-vote provenance cannot become an eligible learning sample.
                                                    </Text>
                                                </Space>
                                            </Card>
                                        </Col>
                                        <Col xs={24} xl={16}>
                                            <Card
                                                size="small"
                                                className="qs-feedback-card"
                                                title={<><DatabaseOutlined /> Stored feedback</>}
                                                extra={<Text type="secondary">Latest 100 records; aggregate metrics cover all records.</Text>}
                                            >
                                                <div className="qs-feedback-filters">
                                                    <Input
                                                        aria-label="Search reviews"
                                                        allowClear
                                                        prefix={<SearchOutlined />}
                                                        placeholder="Search symbol, note, source, reference..."
                                                        value={searchText}
                                                        onChange={(event) => setSearchText(event.target.value)}
                                                    />
                                                    <Select
                                                        aria-label="Validation status"
                                                        value={validationFilter}
                                                        onChange={setValidationFilter}
                                                        options={[
                                                            { value: 'all', label: 'All validation statuses' },
                                                            { value: 'pending', label: 'Pending' },
                                                            { value: 'validated', label: 'Validated' },
                                                            { value: 'rejected', label: 'Rejected' },
                                                        ]}
                                                    />
                                                    <Select
                                                        aria-label="Learning eligibility filter"
                                                        value={eligibilityFilter}
                                                        onChange={setEligibilityFilter}
                                                        options={[
                                                            { value: 'all', label: 'All sample states' },
                                                            { value: 'eligible', label: 'Learning-eligible' },
                                                            { value: 'not-eligible', label: 'Not learning-eligible' },
                                                        ]}
                                                    />
                                                    <Button onClick={resetReviewFilters}>Reset</Button>
                                                </div>
                                                <Table
                                                    aria-label="Feedback records"
                                                    className="qs-feedback-table"
                                                    size="small"
                                                    rowKey="id"
                                                    loading={state.refreshing}
                                                    dataSource={filteredReviews}
                                                    columns={feedbackColumns}
                                                    pagination={{
                                                        pageSize: 8,
                                                        showSizeChanger: true,
                                                        pageSizeOptions: [8, 16, 32],
                                                        showTotal: (total) => `${total} matching records`,
                                                    }}
                                                    scroll={{ x: 1050 }}
                                                    locale={{ emptyText: <Empty description="No feedback records match these filters." /> }}
                                                    expandable={{
                                                        expandedRowRender: (record) => <ExpandedFeedback record={record} />,
                                                        expandIcon: ({ expanded, onExpand, record }) => (
                                                            <Button
                                                                type="link"
                                                                size="small"
                                                                aria-label={`${expanded ? 'Collapse' : 'Expand'} review ${record.id}`}
                                                                onClick={(event) => onExpand(record, event)}
                                                            >{expanded ? 'Hide' : 'Details'}</Button>
                                                        ),
                                                    }}
                                                />
                                            </Card>
                                        </Col>
                                    </Row>
                                ),
                            },
                            {
                                key: 'learning',
                                label: 'Continual Learning',
                                children: (
                                    <Space direction="vertical" size={16} className="qs-feedback-tab-content">
                                        <Card
                                            size="small"
                                            className="qs-feedback-card"
                                            title={<><ExperimentOutlined /> Human-in-the-loop learning workflow</>}
                                            extra={<Tag color={outcome.color}>{outcome.label}</Tag>}
                                        >
                                            <div className="qs-feedback-workflow">
                                                {workflowSteps.map((step, index) => (
                                                    <article className={`qs-feedback-step qs-feedback-step--${step.tone}`} key={step.title}>
                                                        <span className="qs-feedback-step__number">{String(index + 1).padStart(2, '0')}</span>
                                                        <Text strong className="qs-feedback-step__title">{step.title}</Text>
                                                        <Text className="qs-feedback-step__status">{step.status}</Text>
                                                        <Text type="secondary" className="qs-feedback-step__detail">{step.detail}</Text>
                                                    </article>
                                                ))}
                                            </div>
                                            <Text type="secondary" className="qs-feedback-limit">
                                                Pipeline status is derived from the current API response. A rejected or dry run records an evaluation, not a model update.
                                            </Text>
                                        </Card>

                                        <Row gutter={[16, 16]}>
                                            <Col xs={12} md={8} xl={4}>
                                                <MetricCard title="Eligible samples" value={count(stats.eligibleForLearning)} caption={`${count(minimumSamples)} required`} tone="violet" />
                                            </Col>
                                            <Col xs={12} md={8} xl={4}>
                                                <MetricCard title="Validated records" value={count(stats.validated)} caption="May include ineligible reviews" tone="positive" />
                                            </Col>
                                            <Col xs={12} md={8} xl={4}>
                                                <MetricCard title="Training samples" value={lastRun ? count(lastRun.calibrationCount) : '—'} caption="Latest recorded chronological split" />
                                            </Col>
                                            <Col xs={12} md={8} xl={4}>
                                                <MetricCard title="Holdout samples" value={lastRun ? count(lastRun.evalCount) : '—'} caption="Latest recorded chronological split" tone="amber" />
                                            </Col>
                                            <Col xs={12} md={8} xl={4}>
                                                <MetricCard title="Active weight version" value={activeWeights ? `v${activeWeights.version}` : '—'} caption={activeWeights?.source || 'No active weights returned'} tone="blue" />
                                            </Col>
                                            <Col xs={12} md={8} xl={4}>
                                                <MetricCard title="Learning outcome" value={outcome.label} caption={lastRun ? `Recorded ${formatDate(lastRun.createdAt)}` : 'No run recorded'} tone="status" statusColor={outcome.color} />
                                            </Col>
                                        </Row>

                                        {lastRun ? (
                                            <Row gutter={[16, 16]}>
                                                <Col xs={24} xl={12}>
                                                    <Card
                                                        size="small"
                                                        className="qs-feedback-card"
                                                        title={<><SafetyCertificateOutlined /> Latest evaluation</>}
                                                        extra={<Tag color={RUN_RESULT_COLOR[lastRun.validationResult] || 'default'}>{lastRun.validationResult}</Tag>}
                                                    >
                                                        <Space direction="vertical" className="qs-feedback-run-summary">
                                                            <Text>{lastRun.reason}</Text>
                                                            <Row gutter={[12, 12]}>
                                                                <Col xs={12}><Statistic title="Baseline holdout accuracy" value={pct(lastRun.baselineAccuracy)} /></Col>
                                                                <Col xs={12}><Statistic title="Adapted holdout accuracy" value={pct(lastRun.adaptedAccuracy)} /></Col>
                                                                <Col xs={12}><Statistic title="Baseline consistency" value={pct(lastRun.baselineConsistency)} /></Col>
                                                                <Col xs={12}><Statistic title="Adapted consistency" value={pct(lastRun.adaptedConsistency)} /></Col>
                                                            </Row>
                                                            <Text type="secondary">Evaluation period: {lastRun.evalPeriodStart || '—'} to {lastRun.evalPeriodEnd || '—'}</Text>
                                                            <Text type="secondary">{lastRun.limitations || 'No limitations returned.'}</Text>
                                                        </Space>
                                                    </Card>
                                                </Col>
                                                <Col xs={24} xl={12}>
                                                    <Card
                                                        size="small"
                                                        className="qs-feedback-card"
                                                        title="Directional consensus weights"
                                                        extra={<Tag color="purple">{activeWeights ? `Active v${activeWeights.version}` : 'Unavailable'}</Tag>}
                                                    >
                                                        {activeWeights ? (
                                                            <Space direction="vertical" className="qs-feedback-weights">
                                                                {['rules', 'lstm', 'sentiment'].map((agent) => (
                                                                    <div key={agent}>
                                                                        <div className="qs-feedback-weight-label">
                                                                            <Text strong>{agent.toUpperCase()}</Text>
                                                                            <Text>
                                                                                {pct(activeWeights[agent])}
                                                                                {previousWeights ? <Text type="secondary"> · previous v{previousWeights.version}: {pct(previousWeights[agent])}</Text> : null}
                                                                            </Text>
                                                                        </div>
                                                                        <Progress percent={Math.round(activeWeights[agent] * 100)} size="small" showInfo={false} />
                                                                    </div>
                                                                ))}
                                                                <Alert
                                                                    type="success"
                                                                    showIcon
                                                                    message="Risk Guardrail remains independent"
                                                                    description="Only directional weights are displayed here. The risk guardrail is not weighted by this learning workflow."
                                                                />
                                                            </Space>
                                                        ) : <Empty description="No active weight configuration was returned." />}
                                                    </Card>
                                                </Col>
                                            </Row>
                                        ) : (
                                            <Card size="small" className="qs-feedback-card">
                                                <Empty description="No learning evaluation runs have been recorded.">
                                                    <Button size="small" onClick={() => void handleLearningRun(false)} loading={busyAction}>
                                                        Run evaluation check (dry run)
                                                    </Button>
                                                </Empty>
                                            </Card>
                                        )}

                                        <Card
                                            size="small"
                                            className="qs-feedback-card"
                                            title="Controlled evaluation actions"
                                            extra={activeWeights ? <Tag color="purple">Active weight version v{activeWeights.version}</Tag> : null}
                                        >
                                            <Space wrap>
                                                <Button loading={busyAction} onClick={() => void handleLearningRun(false)}>Dry run (no model update)</Button>
                                                <Button type="primary" icon={<ThunderboltOutlined />} loading={busyAction} onClick={() => void handleLearningRun(true)}>
                                                    Evaluate & apply only if valid
                                                </Button>
                                            </Space>
                                            <Text type="secondary" className="qs-feedback-limit">
                                                The existing API validates a chronological holdout before applying a proposed directional-weight change. No action is taken automatically by collecting feedback.
                                            </Text>
                                        </Card>
                                    </Space>
                                ),
                            },
                            {
                                key: 'history',
                                label: `Learning History (${runs.length})`,
                                children: (
                                    <Space direction="vertical" size={16} className="qs-feedback-tab-content">
                                        <Card size="small" className="qs-feedback-card" title={<><HistoryOutlined /> Learning evaluation runs</>} extra={<Text type="secondary">Latest 25 records</Text>}>
                                            <Table
                                                size="small"
                                                rowKey="id"
                                                dataSource={runs}
                                                columns={runColumns}
                                                pagination={{ pageSize: 8, showSizeChanger: true, pageSizeOptions: [8, 16, 25] }}
                                                scroll={{ x: 950 }}
                                                locale={{ emptyText: <Empty description="No learning runs recorded." /> }}
                                                expandable={{
                                                    expandedRowRender: (run) => <ExpandedRun run={run} />,
                                                    expandIcon: ({ expanded, onExpand, record }) => (
                                                        <Button
                                                            type="link"
                                                            size="small"
                                                            aria-label={`${expanded ? 'Collapse' : 'Expand'} learning run ${record.id}`}
                                                            onClick={(event) => onExpand(record, event)}
                                                        >{expanded ? 'Hide' : 'Details'}</Button>
                                                    ),
                                                }}
                                            />
                                        </Card>
                                        <Card size="small" className="qs-feedback-card" title="Weight versions" extra={<Text type="secondary">Latest 25 configurations</Text>}>
                                            <Table
                                                size="small"
                                                rowKey="version"
                                                dataSource={versions}
                                                columns={weightColumns}
                                                pagination={{ pageSize: 8, showSizeChanger: true, pageSizeOptions: [8, 16, 25] }}
                                                scroll={{ x: 1050 }}
                                                locale={{ emptyText: <Empty description="No weight versions returned." /> }}
                                            />
                                        </Card>
                                        <Card size="small" className="qs-feedback-card" title="HITL audit events" extra={<Text type="secondary">Latest 30 events</Text>}>
                                            <Table
                                                size="small"
                                                rowKey="id"
                                                dataSource={auditLog}
                                                columns={auditColumns}
                                                pagination={{ pageSize: 8, showSizeChanger: true, pageSizeOptions: [8, 16, 30] }}
                                                scroll={{ x: 720 }}
                                                locale={{ emptyText: <Empty description="No audit events returned." /> }}
                                                expandable={{
                                                    expandedRowRender: (entry) => (
                                                        <pre className="qs-feedback-audit-detail">{JSON.stringify(entry.detail ?? {}, null, 2)}</pre>
                                                    ),
                                                    expandIcon: ({ expanded, onExpand, record }) => (
                                                        <Button
                                                            type="link"
                                                            size="small"
                                                            aria-label={`${expanded ? 'Collapse' : 'Expand'} audit event ${record.id}`}
                                                            onClick={(event) => onExpand(record, event)}
                                                        >{expanded ? 'Hide' : 'Details'}</Button>
                                                    ),
                                                }}
                                            />
                                        </Card>
                                        <Text type="secondary" className="qs-feedback-limit">
                                            The status API returns at most 25 runs, 25 weight versions, and 30 audit events; the dashboard does not infer events beyond those records.
                                        </Text>
                                    </Space>
                                ),
                            },
                        ]}
                    />
                </>
            ) : null}
        </div>
    );
}
