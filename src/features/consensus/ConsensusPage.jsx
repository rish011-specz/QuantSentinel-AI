import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Row,
    Select,
    Skeleton,
    Space,
    Tag,
    Typography,
} from 'antd';
import {
    ArrowRightOutlined,
    CheckCircleOutlined,
    CommentOutlined,
    DatabaseOutlined,
    LineChartOutlined,
    ReloadOutlined,
    SafetyCertificateOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { API_URL } from '../../services/config';
import { FeedbackButtons } from '../feedback/FeedbackPage';
import EducationHelpButton from '../education/EducationHelpButton';
import './consensus.css';

const { Title, Text } = Typography;

const COMPANIES = {
    RELIANCE: 'Reliance Industries',
    TCS: 'Tata Consultancy Services',
    HDFCBANK: 'HDFC Bank',
    INFY: 'Infosys',
    ICICIBANK: 'ICICI Bank',
    SBIN: 'State Bank of India',
    ITC: 'ITC Limited',
    LT: 'Larsen and Toubro',
    BHARTIARTL: 'Bharti Airtel',
    HINDUNILVR: 'Hindustan Unilever',
};

const AGENTS = [
    { id: 'lstm', title: 'LSTM', icon: <LineChartOutlined /> },
    { id: 'sentiment', title: 'Sentiment analysis', icon: <CommentOutlined /> },
    { id: 'risk', title: 'Risk assessment', icon: <SafetyCertificateOutlined /> },
    { id: 'rag', title: 'RAG retrieval', icon: <DatabaseOutlined /> },
    { id: 'decision', title: 'Decision', icon: <CheckCircleOutlined /> },
];

function voteView(vote) {
    if (vote?.status === 'approved') return { text: 'Guardrail approved', color: 'green' };
    if (vote?.status === 'vetoed') return { text: 'Guardrail veto', color: 'red' };
    if (!vote || vote.vote === null || vote.vote === undefined) return { text: 'No vote returned', color: 'default' };
    const result = vote.vote === 1
        ? { text: 'Bullish', color: 'green' }
        : vote.vote === -1
            ? { text: 'Bearish', color: 'red' }
            : { text: 'Neutral', color: 'blue' };
    return vote.counted ? result : { ...result, text: `${result.text} · not counted` };
}

function formattedDate(value) {
    if (!value) return 'Not returned';
    const parsed = dayjs(value);
    if (!parsed.isValid()) return 'Not returned';
    return parsed.format(String(value).includes('T') ? 'DD MMM YYYY, HH:mm' : 'DD MMM YYYY');
}

function formattedNumber(value, decimals = 2) {
    return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(decimals) : 'Not returned';
}

function formattedPercent(value, decimals = 1) {
    return typeof value === 'number' && Number.isFinite(value) ? `${(value * 100).toFixed(decimals)}%` : 'Not returned';
}

function agentStatus(agentId, consensus) {
    if (agentId === 'lstm') {
        return consensus.lstm?.ok
            ? { label: 'Output received', color: 'green', output: voteView(consensus.votes?.lstm).text }
            : { label: 'Unavailable', color: 'default', output: 'No model output' };
    }
    if (agentId === 'sentiment') {
        return consensus.sentiment?.ok
            ? { label: 'Output received', color: 'green', output: voteView(consensus.votes?.sentiment).text }
            : { label: 'Unavailable', color: 'default', output: 'No sentiment vote' };
    }
    if (agentId === 'risk') {
        if (!consensus.risk?.ok) return { label: 'Unavailable', color: 'default', output: 'No risk assessment' };
        if (consensus.risk.status === 'vetoed') return { label: 'Vetoed', color: 'red', output: voteView(consensus.votes?.risk).text };
        return { label: 'Assessed', color: 'green', output: voteView(consensus.votes?.risk).text };
    }
    if (agentId === 'rag') {
        const noteCount = Array.isArray(consensus.notes) ? consensus.notes.length : null;
        return noteCount > 0
            ? { label: 'Notes returned', color: 'blue', output: `${noteCount} note${noteCount === 1 ? '' : 's'}` }
            : { label: 'No notes returned', color: 'default', output: 'Knowledge-base output is empty' };
    }
    return typeof consensus.verdict === 'string' && consensus.verdict
        ? { label: 'Decision returned', color: 'purple', output: consensus.verdict }
        : { label: 'Unavailable', color: 'default', output: 'No decision returned' };
}

function DataPoint({ label, value }) {
    return (
        <div className="qs-consensus-data-point">
            <Text type="secondary">{label}</Text>
            <Text className="qs-consensus-data-value">{value}</Text>
        </div>
    );
}

function AgentDetails({ agentId, data }) {
    const consensus = data.consensus;
    if (agentId === 'lstm') {
        return (
            <Row gutter={[12, 12]}>
                <Col xs={24} sm={12}><DataPoint label="Model probability of an up day" value={formattedPercent(consensus.lstm?.probUp)} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Walk-forward edge vs baseline" value={typeof consensus.lstm?.edge === 'number' ? `${(consensus.lstm.edge * 100).toFixed(1)} percentage points` : 'Not available'} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Consensus vote" value={voteView(consensus.votes?.lstm).text} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Model data as of" value={formattedDate(consensus.lstm?.asOf)} /></Col>
                {consensus.lstm?.error ? <Col span={24}><Text type="secondary">{consensus.lstm.error}</Text></Col> : null}
            </Row>
        );
    }
    if (agentId === 'sentiment') {
        const sentiment = consensus.sentiment || {};
        return (
            <Row gutter={[12, 12]}>
                <Col xs={24} sm={12}><DataPoint label="Positive headlines" value={Number.isFinite(sentiment.pos) ? String(sentiment.pos) : 'Not returned'} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Negative headlines" value={Number.isFinite(sentiment.neg) ? String(sentiment.neg) : 'Not returned'} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Neutral headlines" value={Number.isFinite(sentiment.neu) ? String(sentiment.neu) : 'Not returned'} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Net sentiment" value={formattedPercent(sentiment.net)} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Vote" value={voteView(consensus.votes?.sentiment).text} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Headlines fetched" value={formattedDate(sentiment.fetchedAt)} /></Col>
                {sentiment.error ? <Col span={24}><Text type="secondary">{sentiment.error}</Text></Col> : null}
            </Row>
        );
    }
    if (agentId === 'risk') {
        const metrics = consensus.risk?.metrics || {};
        const reasons = Array.isArray(consensus.risk?.reasons) ? consensus.risk.reasons : [];
        return (
            <>
                <Row gutter={[12, 12]}>
                    <Col xs={24} sm={12}><DataPoint label="Guardrail status" value={consensus.risk?.status || 'Not returned'} /></Col>
                    <Col xs={24} sm={12}><DataPoint label="Daily ATR" value={metrics.atr_pct == null ? 'Not available' : `${formattedNumber(metrics.atr_pct)}%`} /></Col>
                    <Col xs={24} sm={12}><DataPoint label="Annualized volatility" value={metrics.volatility_pct == null ? 'Not available' : `${formattedNumber(metrics.volatility_pct)}%`} /></Col>
                    <Col xs={24} sm={12}><DataPoint label="60-day maximum drawdown" value={metrics.max_drawdown_pct == null ? 'Not available' : `${formattedNumber(metrics.max_drawdown_pct)}%`} /></Col>
                </Row>
                {reasons.length > 0 ? (
                    <div className="qs-consensus-reasons">
                        {reasons.map((reason, index) => <Text key={`${reason}-${index}`} type="secondary">{reason}</Text>)}
                    </div>
                ) : null}
            </>
        );
    }
    if (agentId === 'rag') {
        const notes = Array.isArray(consensus.notes) ? consensus.notes : [];
        return notes.length ? (
            <div className="qs-consensus-notes">
                {notes.map((note, index) => (
                    <div className="qs-consensus-note" key={`${note.source || 'note'}-${index}`}>
                        <Tag>{note.source || 'Knowledge base'}</Tag>
                        <Text>{note.text || 'No excerpt returned.'}</Text>
                    </div>
                ))}
            </div>
        ) : <Text type="secondary">No knowledge-base notes were returned for this snapshot.</Text>;
    }

    const weights = consensus.weights || data.activeWeights;
    const summary = Array.isArray(consensus.summary) ? consensus.summary : [];
    return (
        <>
            <Row gutter={[12, 12]}>
                <Col xs={24} sm={12}><DataPoint label="Final decision" value={consensus.verdict || 'Not returned'} /></Col>
                <Col xs={24} sm={12}><DataPoint label="Weighted directional score" value={formattedNumber(consensus.weightedScore)} /></Col>
            </Row>
            <div className="qs-consensus-votes">
                {['rules', 'lstm', 'sentiment', 'risk'].map((source) => (
                    <div className="qs-consensus-vote" key={source}>
                        <Text type="secondary">{source === 'rules' ? 'Rule signal input' : source === 'risk' ? 'Risk guardrail' : source.toUpperCase()}</Text>
                        <Tag color={voteView(consensus.votes?.[source]).color}>{voteView(consensus.votes?.[source]).text}</Tag>
                    </div>
                ))}
            </div>
            {weights ? (
                <div className="qs-consensus-weight-line">
                    <Text type="secondary">Configured weights{weights.version ? ` · v${weights.version}` : ''}:</Text>
                    <Text>Rules {formattedPercent(weights.rules, 0)} · LSTM {formattedPercent(weights.lstm, 0)} · Sentiment {formattedPercent(weights.sentiment, 0)}</Text>
                </div>
            ) : null}
            {summary.length ? (
                <div className="qs-consensus-reasons">
                    {summary.map((line, index) => <Text key={`${line}-${index}`} type="secondary">{line}</Text>)}
                </div>
            ) : null}
        </>
    );
}

export default function ConsensusPage({ initialSymbol = null, onNavigate }) {
    const [symbol, setSymbol] = useState(initialSymbol || 'TCS');
    const [expandedAgent, setExpandedAgent] = useState('decision');
    const [state, setState] = useState({ loading: true, error: null, data: null, receivedAt: null });
    const [reloadKey, setReloadKey] = useState(0);

    const reload = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        if (initialSymbol) setSymbol(initialSymbol.toUpperCase());
    }, [initialSymbol]);

    useEffect(() => {
        let cancelled = false;
        setState({ loading: true, error: null, data: null, receivedAt: null });
        fetch(`${API_URL}/api/consensus/${encodeURIComponent(symbol)}`)
            .then(async (response) => {
                const body = await response.json();
                if (!response.ok) {
                    throw new Error([body.error || 'Failed to load consensus.', body.detail].filter(Boolean).join(' — '));
                }
                if (!body.consensus) throw new Error('The API response did not contain a consensus result.');
                if (!cancelled) {
                    setState({ loading: false, error: null, data: body, receivedAt: new Date().toISOString() });
                }
            })
            .catch((error) => {
                if (!cancelled) setState({ loading: false, error: error.message, data: null, receivedAt: null });
            });
        return () => { cancelled = true; };
    }, [symbol, reloadKey]);

    const data = state.data;
    const consensus = data?.consensus;
    const verdict = consensus?.verdict || 'No decision returned';
    const verdictType = verdict.startsWith('Vetoed')
        ? 'error'
        : verdict.startsWith('Aligned') || verdict.startsWith('Weighted bullish')
            ? 'success'
            : verdict.startsWith('Conflict') || verdict.startsWith('Weighted bearish')
                ? 'warning'
                : 'info';
    const selectedCompany = COMPANIES[symbol];
    const activeStatus = consensus ? agentStatus('decision', consensus) : null;

    return (
        <div className="qs-content fade-in qs-consensus-page">
            <header className="qs-consensus-header">
                <div>
                    <Space align="center" size={10} wrap>
                        <Title level={2} className="qs-consensus-title">AI Consensus</Title>
                        <Tag color="purple">Five-node pipeline</Tag>
                    </Space>
                    <Text type="secondary">A transparent snapshot of model, sentiment, risk, retrieval and decision outputs.</Text>
                </div>
                <Space wrap className="qs-consensus-controls">
                    <EducationHelpButton onNavigate={onNavigate} lesson="fundamental-analysis" label="Understanding AI consensus" />
                    <Select
                        aria-label="Select consensus stock"
                        showSearch
                        optionFilterProp="label"
                        value={symbol}
                        onChange={(value) => { setSymbol(value); setExpandedAgent('decision'); }}
                        options={Object.entries(COMPANIES).map(([value, name]) => ({ value, label: `${value} · ${name}` }))}
                        className="qs-consensus-select"
                    />
                    <Button type="primary" icon={<ReloadOutlined />} onClick={reload} loading={state.loading}>Refresh consensus</Button>
                </Space>
            </header>

            <Alert
                type="warning"
                showIcon
                className="qs-consensus-disclaimer"
                message="Educational information only — not financial advice."
                description="The weighted score is directional, not a calibrated confidence value. The risk node is a guardrail, not a buy/sell vote. This endpoint returns a completed snapshot and does not stream per-agent progress. Consensus has not been backtested and is not a trade recommendation."
            />

            {state.loading ? (
                <Card className="qs-consensus-loading">
                    <Skeleton active paragraph={{ rows: 5 }} />
                    <Text type="secondary">Requesting the completed consensus snapshot. The first run may take longer while models and market data load.</Text>
                </Card>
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
                    <section className="qs-consensus-overview" aria-label="Consensus overview">
                        <Card className="qs-consensus-verdict-card">
                            <Text className="qs-consensus-eyebrow">Consensus status</Text>
                            <div className="qs-consensus-verdict">
                                <Tag color={activeStatus.color}>{verdict}</Tag>
                            </div>
                            <Text type="secondary">{symbol}{selectedCompany ? ` · ${selectedCompany}` : ''}</Text>
                        </Card>
                        <Card className="qs-consensus-stat-card">
                            <Text className="qs-consensus-eyebrow">Weighted directional score</Text>
                            <div className="qs-consensus-stat-value">{formattedNumber(consensus.weightedScore)}</div>
                            <Text type="secondary">Not a confidence percentage</Text>
                        </Card>
                        <Card className="qs-consensus-stat-card">
                            <Text className="qs-consensus-eyebrow">Market data as of</Text>
                            <div className="qs-consensus-stat-value">{formattedDate(data.asOf)}</div>
                            <Text type="secondary">End-of-day candles</Text>
                        </Card>
                        <Card className="qs-consensus-stat-card">
                            <Text className="qs-consensus-eyebrow">Snapshot received</Text>
                            <div className="qs-consensus-stat-value">{formattedDate(state.receivedAt)}</div>
                            <Text type="secondary">Browser receipt time · not an API timestamp</Text>
                        </Card>
                    </section>

                    <Card className="qs-consensus-pipeline-card" title="Multi-agent pipeline">
                        <Text type="secondary" className="qs-consensus-pipeline-intro">
                            Five sequential nodes are shown in execution order. Select a node to inspect its returned output.
                        </Text>
                        <div className="qs-consensus-pipeline" aria-label="Five-node consensus pipeline">
                            {AGENTS.map((agent, index) => {
                                const status = agentStatus(agent.id, consensus);
                                const isExpanded = expandedAgent === agent.id;
                                return (
                                    <React.Fragment key={agent.id}>
                                        <button
                                            type="button"
                                            className={`qs-consensus-node${isExpanded ? ' is-selected' : ''}`}
                                            aria-expanded={isExpanded}
                                            aria-controls="qs-consensus-agent-detail"
                                            onClick={() => setExpandedAgent(isExpanded ? null : agent.id)}
                                        >
                                            <span className="qs-consensus-node-icon">{agent.icon}</span>
                                            <span className="qs-consensus-node-title">{agent.title}</span>
                                            <Tag color={status.color}>{status.label}</Tag>
                                            <span className="qs-consensus-node-output">{status.output}</span>
                                        </button>
                                        {index < AGENTS.length - 1 ? <ArrowRightOutlined className="qs-consensus-flow-arrow" aria-hidden="true" /> : null}
                                    </React.Fragment>
                                );
                            })}
                        </div>
                        <div className="qs-consensus-input-note">
                            <Tag color="blue">Decision input</Tag>
                            <Text type="secondary">
                                Rule-based signal: {data.rule?.bias || 'Not returned'} · It is an input to the graph, not an additional pipeline node.
                            </Text>
                        </div>
                        {expandedAgent ? (
                            <div id="qs-consensus-agent-detail" className="qs-consensus-agent-detail">
                                <div className="qs-consensus-detail-heading">
                                    <Title level={5}>{AGENTS.find((agent) => agent.id === expandedAgent)?.title} output</Title>
                                    <Button type="text" size="small" onClick={() => setExpandedAgent(null)}>Collapse</Button>
                                </div>
                                <AgentDetails agentId={expandedAgent} data={data} />
                            </div>
                        ) : null}
                    </Card>

                    {data.rule?.reasons?.length ? (
                        <Card className="qs-consensus-rules-card" title={`Rule signal rationale · ${data.rule.bias || 'not classified'}`}>
                            <div className="qs-consensus-reasons">
                                {data.rule.reasons.slice(0, 8).map((reason, index) => (
                                    typeof reason === 'string' ? (
                                        <Text key={`${reason}-${index}`}>{reason}</Text>
                                    ) : (
                                        <div className="qs-consensus-rule-reason" key={`${reason.rule || 'rule'}-${index}`}>
                                            <Tag color={reason.effect > 0 ? 'green' : reason.effect < 0 ? 'red' : 'default'}>
                                                {reason.effect > 0 ? `+${reason.effect}` : reason.effect}
                                            </Tag>
                                            <Text><strong>{reason.rule}: </strong>{reason.text}</Text>
                                        </div>
                                    )
                                ))}
                            </div>
                        </Card>
                    ) : null}

                    <Card className="qs-consensus-feedback-card" title="Record signal review">
                        <Text type="secondary" className="qs-consensus-feedback-copy">
                            Submit a human review with the decision and agent provenance attached.
                        </Text>
                        <FeedbackButtons
                            symbol={data.symbol}
                            bias={data.rule?.bias || 'neutral'}
                            signalAsOf={data.asOf}
                            signalId={`${data.symbol}:${data.asOf}`}
                            source="consensus"
                            agentVotes={{
                                rules: consensus.votes?.rules?.vote ?? null,
                                lstm: consensus.votes?.lstm?.counted ? consensus.votes.lstm.vote : null,
                                sentiment: consensus.votes?.sentiment?.counted ? consensus.votes.sentiment.vote : null,
                                riskApproved: consensus.votes?.risk?.approved ?? null,
                            }}
                        />
                    </Card>
                </>
            )}
        </div>
    );
}
