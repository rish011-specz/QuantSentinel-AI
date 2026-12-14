import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Collapse,
    Empty,
    Input,
    Modal,
    Progress,
    Row,
    Segmented,
    Select,
    Skeleton,
    Space,
    Statistic,
    Switch,
    Table,
    Tabs,
    Tag,
    Timeline,
    Typography,
    message,
} from 'antd';
import {
    ApiOutlined,
    CheckCircleOutlined,
    ClockCircleOutlined,
    CloseCircleOutlined,
    DownOutlined,
    FileTextOutlined,
    ReloadOutlined,
    RightOutlined,
    SafetyCertificateOutlined,
    WarningOutlined,
} from '@ant-design/icons';
import { API_URL } from '../../services/config';

const { Title, Text, Paragraph } = Typography;

const STATUS_COLOR = {
    Complete: 'success',
    Partial: 'warning',
    'Not Started': 'default',
    'In Progress': 'processing',
    'Implemented': 'cyan',
    'Testing Required': 'orange',
    'Testing Failed': 'error',
    'Verified Complete': 'success',
    'Blocked': 'red',
};

const PRIORITY_COLOR = {
    Critical: 'red',
    High: 'orange',
    Medium: 'blue',
    Low: 'default',
};

const CARD_STYLE = {
    height: '100%',
    background: 'var(--gradient-card)',
    border: '1px solid var(--border-card)',
    boxShadow: 'var(--shadow-card)',
};

const GATE_LABELS = [
    ['implemented', 'Core Implemented'],
    ['automatedTested', 'Automated Suite'],
    ['buildAndApiVerified', 'Build & API E2E'],
    ['browserVerified', 'Chrome DOM Check'],
];

function GateBadges({ gates = {}, frontendGates }) {
    const cleanCopy = frontendGates ? Boolean(frontendGates.noMockOrStaleCopy) : true;
    return (
        <Space wrap size={[6, 6]}>
            {GATE_LABELS.map(([key, label]) => {
                const ok = Boolean(gates[key]);
                return (
                    <Tag key={key} color={ok ? 'success' : 'default'} icon={ok ? <CheckCircleOutlined /> : <ClockCircleOutlined />}>
                        {label}
                    </Tag>
                );
            })}
            <Tag color={cleanCopy ? 'cyan' : 'warning'} icon={cleanCopy ? <CheckCircleOutlined /> : <WarningOutlined />}>
                {cleanCopy ? 'No Stale/Mock Copy' : 'Stale Copy Found'}
            </Tag>
        </Space>
    );
}

function ModuleDetailBlock({ record }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
                <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>Verification Gates</Text>
                <div style={{ marginTop: 6 }}>
                    <GateBadges gates={record.gates} frontendGates={record.frontendGates} />
                </div>
            </div>
            <Row gutter={[12, 8]}>
                <Col xs={24} md={12}>
                    <Text type="secondary" style={{ fontSize: 11 }}>UI Component: </Text>
                    <Text code style={{ fontSize: 12 }}>{record.uiFile || 'N/A'}</Text>
                </Col>
                <Col xs={24} md={12}>
                    <Text type="secondary" style={{ fontSize: 11 }}>Backend Routes: </Text>
                    {record.backendRoutes?.length
                        ? record.backendRoutes.map((r) => <Tag key={r} style={{ fontSize: 11 }}>{r}</Tag>)
                        : <Text type="secondary" style={{ fontSize: 12 }}>Static / Client-only</Text>}
                </Col>
            </Row>
            <div>
                <Text strong style={{ fontSize: 12 }}>Observed Evidence: </Text>
                <Text style={{ fontSize: 12 }}>{record.evidence}</Text>
            </div>
            <div>
                <Text type="warning" strong style={{ fontSize: 12 }}>Pending Work: </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>{record.pending}</Text>
            </div>
        </div>
    );
}

function PillarCard({ label, pct, hint }) {
    const stroke = pct === 100 ? '#00e676' : pct >= 80 ? '#00d4ff' : pct >= 60 ? '#1677ff' : '#ff9800';
    return (
        <Card size="small" style={CARD_STYLE}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text strong>{label}</Text>
                <Text strong style={{ fontFamily: 'var(--font-mono)', color: stroke }}>{pct}%</Text>
            </div>
            <Progress percent={pct} showInfo={false} strokeColor={stroke} size="small" />
            <Text type="secondary" style={{ fontSize: 11, display: 'block', marginTop: 6 }}>{hint}</Text>
        </Card>
    );
}

export default function ProgressPage() {
    const [state, setState] = useState({ loading: true, refreshing: false, error: null, data: null });
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [priorityFilter, setPriorityFilter] = useState('ALL');
    const [search, setSearch] = useState('');
    const [moduleView, setModuleView] = useState('cards');
    const [expandedCards, setExpandedCards] = useState({});
    const [failedSuitesOnly, setFailedSuitesOnly] = useState(false);
    const [docModal, setDocModal] = useState({ open: false, loading: false, error: null, doc: null, requestedPath: '' });

    const load = useCallback((isManual = false) => {
        setState((prev) => ({
            ...prev,
            loading: !prev.data,
            refreshing: Boolean(prev.data),
            error: null,
        }));
        fetch(`${API_URL}/api/progress`, { cache: 'no-store' })
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error || 'Could not load project progress.');
                setState({ loading: false, refreshing: false, error: null, data: body });
                if (isManual) message.success(`Audit refreshed (${body.computed?.overallPct}% overall)`);
            })
            .catch((err) => setState({ loading: false, refreshing: false, error: err.message, data: null }));
    }, []);

    useEffect(() => { load(false); }, [load]);

    const openDoc = useCallback((docPath) => {
        if (!docPath) return;
        setDocModal({ open: true, loading: true, error: null, doc: null, requestedPath: docPath });
        fetch(`${API_URL}/api/progress/doc?path=${encodeURIComponent(docPath)}`, { cache: 'no-store' })
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error || 'Could not load document.');
                setDocModal({ open: true, loading: false, error: null, doc: body, requestedPath: docPath });
            })
            .catch((err) => setDocModal({ open: true, loading: false, error: err.message, doc: null, requestedPath: docPath }));
    }, []);

    const toggleCard = (name) => setExpandedCards((prev) => ({ ...prev, [name]: !prev[name] }));

    const data = state.data;
    const computed = data?.computed;

    const filteredModules = useMemo(() => {
        const list = computed?.modules ?? [];
        const q = search.trim().toLowerCase();
        return list.filter((m) => {
            if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
            if (q && !m.name.toLowerCase().includes(q) && !m.evidence.toLowerCase().includes(q) && !m.routeKey.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [computed, statusFilter, search]);

    const filteredRemaining = useMemo(() => {
        const list = data?.remainingWork ?? [];
        if (priorityFilter === 'ALL') return list;
        return list.filter((r) => r.priority === priorityFilter);
    }, [data, priorityFilter]);

    const filteredSuites = useMemo(() => {
        const suites = data?.testing?.suites ?? [];
        if (!failedSuitesOnly) return suites;
        return suites.filter((s) => (Number(s.failed) || 0) > 0 || (Number(s.skipped) || 0) > 0);
    }, [data, failedSuitesOnly]);

    if (state.loading) {
        return (
            <div className="qs-content fade-in">
                <Card style={CARD_STYLE}><Skeleton active paragraph={{ rows: 9 }} /></Card>
            </div>
        );
    }

    if (state.error) {
        return (
            <div className="qs-content fade-in">
                <Alert
                    type="error"
                    showIcon
                    message="Could not load Project Progress telemetry"
                    description={state.error}
                    action={<Button size="small" onClick={() => load(true)}>Retry</Button>}
                />
            </div>
        );
    }

    if (!data || !computed) {
        return (
            <div className="qs-content fade-in">
                <Card style={CARD_STYLE}>
                    <Empty description="No audit records available in PROJECT_PROGRESS.json">
                        <Button onClick={() => load(true)}>Reload Audit</Button>
                    </Empty>
                </Card>
            </div>
        );
    }

    const cats = computed.categories;
    const tests = computed.testingTotals;
    const build = data.testing.productionBuild;
    const apiInt = data.testing.apiIntegration;
    const browser = data.testing.browserVerification;
    const pendingTasks = (data.remainingWork ?? []).filter((r) => r.status !== 'Complete');
    const criticalTasks = pendingTasks.filter((r) => r.priority === 'Critical' || r.priority === 'High');
    const documentationItems = data.documentationItems ?? [];
    const incompleteDocumentation = documentationItems.filter((d) => d.status !== 'Verified Complete').length;
    const documentationHint = `${documentationItems.length - incompleteDocumentation}/${documentationItems.length} verified; ${incompleteDocumentation} incomplete`;
    const inProgressSynopsisObjective = (data.synopsisObjectives ?? []).find((objective) => objective.status === 'In Progress');

    const moduleCols = [
        {
            title: 'Module',
            dataIndex: 'name',
            key: 'name',
            width: 190,
            render: (v, r) => (
                <div>
                    <Text strong>{v}</Text>
                    <div><Text type="secondary" style={{ fontSize: 11 }}>{r.routeKey}</Text></div>
                </div>
            ),
        },
        {
            title: 'Status',
            dataIndex: 'status',
            key: 'status',
            width: 145,
            render: (st) => <Tag color={STATUS_COLOR[st] || 'default'}>{st}</Tag>,
        },
        {
            title: 'Verified Score',
            key: 'completionPct',
            width: 175,
            sorter: (a, b) => a.completionPct - b.completionPct,
            render: (_, r) => (
                <div>
                    <Progress percent={r.completionPct} size="small" status={r.completionPct === 100 ? 'success' : 'normal'} />
                    <Text type="secondary" style={{ fontSize: 11 }}>{r.gatesMet}/{r.gatesTotal} gates · FE {r.frontendPct}%</Text>
                </div>
            ),
        },
        {
            title: 'Observed Evidence',
            dataIndex: 'evidence',
            key: 'evidence',
            render: (v) => <Text style={{ fontSize: 12 }}>{v}</Text>,
        },
        {
            title: 'Pending',
            dataIndex: 'pending',
            key: 'pending',
            render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v}</Text>,
        },
    ];

    const techCols = [
        { title: 'Component', dataIndex: 'name', key: 'name', width: 205, render: (v) => <Text strong>{v}</Text> },
        { title: 'Layer', dataIndex: 'category', key: 'category', width: 100, render: (v) => <Tag color="blue">{v === 'ai_ml' ? 'AI / ML' : v}</Tag> },
        { title: 'Status', dataIndex: 'status', key: 'status', width: 145, render: (st) => <Tag color={STATUS_COLOR[st] || 'default'}>{st}</Tag> },
        { title: 'Score', dataIndex: 'completionPct', key: 'completionPct', width: 130, render: (p) => <Progress percent={p} size="small" /> },
        {
            title: 'Evidence & Gaps',
            key: 'evidence',
            render: (_, r) => (
                <div>
                    <Text style={{ fontSize: 12 }}>{r.evidence}</Text>
                    {r.gap ? <div><Text type="warning" style={{ fontSize: 11 }}>Gap: {r.gap}</Text></div> : null}
                </div>
            ),
        },
    ];

    const synopsisCols = [
        { title: '#', dataIndex: 'id', key: 'id', width: 45 },
        { title: 'Original Synopsis Objective', dataIndex: 'objective', key: 'objective', width: 215, render: (v) => <Text strong>{v}</Text> },
        { title: 'Actual Implementation', dataIndex: 'implementation', key: 'implementation', render: (v) => <Text style={{ fontSize: 12 }}>{v}</Text> },
        { title: 'Status', dataIndex: 'status', key: 'status', width: 145, render: (st) => <Tag color={STATUS_COLOR[st] || 'default'}>{st}</Tag> },
        { title: 'Score', dataIndex: 'completionPct', key: 'completionPct', width: 85, render: (p) => <Text style={{ fontFamily: 'var(--font-mono)' }}>{p}%</Text> },
        { title: 'Remaining Work', dataIndex: 'remainingWork', key: 'remainingWork', render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v}</Text> },
    ];

    const suiteCols = [
        { title: 'Test Suite', dataIndex: 'name', key: 'name', render: (v) => <Text code style={{ fontSize: 12 }}>{v}</Text> },
        { title: 'Area', dataIndex: 'area', key: 'area', width: 195 },
        { title: 'Total', dataIndex: 'total', key: 'total', align: 'right', width: 75 },
        { title: 'Passed', dataIndex: 'passed', key: 'passed', align: 'right', width: 80, render: (v) => <Tag color="green">{v}</Tag> },
        { title: 'Failed', dataIndex: 'failed', key: 'failed', align: 'right', width: 80, render: (v) => <Tag color={v > 0 ? 'red' : 'default'}>{v}</Tag> },
        { title: 'Skipped', dataIndex: 'skipped', key: 'skipped', align: 'right', width: 80, render: (v) => <Tag color={v > 0 ? 'orange' : 'default'}>{v}</Tag> },
    ];

    return (
        <div className="qs-content fade-in">
            {/* Control Centre Banner */}
            <Card
                size="small"
                style={{
                    ...CARD_STYLE,
                    marginBottom: 16,
                    borderLeft: '3px solid var(--accent-cyan)',
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                        <Space wrap align="center" size={8}>
                            <Title level={2} style={{ margin: 0 }}>Project Progress & Control Centre</Title>
                            <Tag color="cyan" icon={<SafetyCertificateOutlined />}>Evidence-Backed Audit</Tag>
                        </Space>
                        <div style={{ marginTop: 4 }}>
                            <Space wrap size={8}>
                                <Text type="secondary">Last Audit: <Text code>{data.auditedAt}</Text></Text>
                                <Text type="secondary">Target Deadline: <Tag color="blue">{data.targetDeadline}</Tag></Text>
                                {data.fetchedAt ? <Text type="secondary">API Synced: <Text code>{data.fetchedAt}</Text></Text> : null}
                            </Space>
                        </div>
                    </div>
                    <Button type="primary" icon={<ReloadOutlined />} loading={state.refreshing} onClick={() => load(true)}>
                        Refresh Audit
                    </Button>
                </div>
            </Card>

            {tests.failed > 0 ? (
                <Alert
                    type="error"
                    showIcon
                    icon={<CloseCircleOutlined />}
                    style={{ marginBottom: 16 }}
                    message={`${tests.failed} automated test(s) failed across ${tests.failedSuites?.length || 0} suite(s)`}
                    description="See Testing Statistics below for exact failing suites."
                />
            ) : null}

            <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                message="Zero-Fabrication Engineering Policy"
                description="All completion figures are computed dynamically from verified test results and artifact gates in PROJECT_PROGRESS.json. A module is marked Verified Complete only when all four gates have evidence. Automated Chrome DOM verification remains blocked (browser tool quota 429), so any browser gate that is true is a manual check by the author with screenshots in reports/."
            />

            {/* A. Overall Completion Dashboard */}
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                <Col xs={24} sm={12} xl={6}>
                    <Card size="small" style={CARD_STYLE}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                            <Progress type="circle" percent={computed.overallPct} size={76} strokeColor={{ '0%': '#1677ff', '100%': '#00d4ff' }} />
                            <div>
                                <Text type="secondary" style={{ fontSize: 12 }}>Overall Project Completion</Text>
                                <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{computed.overallPct}%</div>
                                <Text type="secondary" style={{ fontSize: 11 }}>Mean of 6 independent pillars</Text>
                            </div>
                        </div>
                    </Card>
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <Card size="small" style={CARD_STYLE}>
                        <Text type="secondary" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Synopsis Objectives
                        </Text>
                        <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: 6 }}>
                            {computed.synopsis.completed}/{computed.synopsis.total} COMPLETED — {computed.synopsis.strictPct}%
                        </div>
                        <Progress percent={computed.synopsis.strictPct} showInfo={false} strokeColor="#00e676" style={{ margin: '8px 0 2px' }} />
                        <Text type="secondary" style={{ fontSize: 11 }}>
                            {computed.synopsis.remaining} {computed.synopsis.remaining === 1 ? 'objective' : 'objectives'} remaining · {computed.synopsis.inProgress} In Progress
                        </Text>
                    </Card>
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <Card size="small" style={CARD_STYLE}>
                        <Statistic
                            title="Automated Test Health"
                            value={`${tests.passed} / ${tests.total}`}
                            valueStyle={{ color: tests.failed === 0 ? '#00e676' : '#ff3d5a', fontFamily: 'var(--font-mono)' }}
                        />
                        <Space wrap size={4} style={{ marginTop: 10 }}>
                            <Tag color="green">{tests.suites} suites</Tag>
                            <Tag color={tests.failed > 0 ? 'red' : 'default'}>{tests.failed} failed</Tag>
                            <Tag color={tests.skipped > 0 ? 'orange' : 'default'}>{tests.skipped} skipped</Tag>
                        </Space>
                    </Card>
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <Card size="small" style={CARD_STYLE}>
                        <Statistic
                            title="Critical / High Pending"
                            value={criticalTasks.length}
                            suffix={`/ ${pendingTasks.length} pending`}
                            valueStyle={{ color: '#ff9800', fontFamily: 'var(--font-mono)' }}
                        />
                        <Space wrap size={4} style={{ marginTop: 10 }}>
                            <Tag color="red">{pendingTasks.filter((r) => r.priority === 'Critical').length} Critical</Tag>
                            <Tag color="orange">{pendingTasks.filter((r) => r.priority === 'High').length} High</Tag>
                            <Tag color="blue">{pendingTasks.filter((r) => r.priority === 'Medium').length} Med</Tag>
                            <Tag color={PRIORITY_COLOR.Low}>{pendingTasks.filter((r) => r.priority === 'Low').length} Low</Tag>
                        </Space>
                    </Card>
                </Col>
            </Row>

            {inProgressSynopsisObjective ? (
                <Card
                    size="small"
                    style={{
                        ...CARD_STYLE,
                        marginBottom: 16,
                        borderLeft: '3px solid #1677ff',
                    }}
                    title={(
                        <Space wrap size={8}>
                            <SafetyCertificateOutlined style={{ color: '#1677ff' }} />
                            <span>{inProgressSynopsisObjective.id === 4 ? 'SEBI COMPLIANT EXECUTION' : inProgressSynopsisObjective.objective}</span>
                        </Space>
                    )}
                    extra={<Tag color={STATUS_COLOR[inProgressSynopsisObjective.status]}>{inProgressSynopsisObjective.status}</Tag>}
                >
                    <Row gutter={[16, 8]} align="middle">
                        <Col xs={24} md={8}>
                            <Text strong>Implementation progress</Text>
                            <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-mono)', marginTop: 4 }}>
                                {inProgressSynopsisObjective.completionPct}%
                            </div>
                            <Progress percent={inProgressSynopsisObjective.completionPct} showInfo={false} strokeColor="#1677ff" />
                        </Col>
                        <Col xs={24} md={16}>
                            <Text strong>Remaining</Text>
                            <Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
                                {inProgressSynopsisObjective.remainingWork}
                            </Paragraph>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Educational controls on the simulated practice broker only; no live broker execution or SEBI certification.
                            </Text>
                        </Col>
                    </Row>
                </Card>
            ) : null}

            <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                <Col xs={24} sm={12} lg={8} xl={4}><PillarCard label="Frontend" pct={cats.frontendPct} hint="20 UI routes; Chrome walkthrough pending" /></Col>
                <Col xs={24} sm={12} lg={8} xl={4}><PillarCard label="Backend" pct={cats.backendPct} hint="Express, SQLite, Upstox, Backtest V2" /></Col>
                <Col xs={24} sm={12} lg={8} xl={4}><PillarCard label="AI / ML" pct={cats.aiMlPct} hint="LSTM, FinBERT, LangGraph, RAG; HITL stage-2 open" /></Col>
                <Col xs={24} sm={12} lg={8} xl={4}><PillarCard label="Integration" pct={cats.integrationPct} hint="10/10 flows 100%; React→Node verified" /></Col>
                <Col xs={24} sm={12} lg={8} xl={4}><PillarCard label="Testing" pct={cats.testingPct} hint="Unit + E2E + Build (3/4); Browser UI blocked" /></Col>
                <Col xs={24} sm={12} lg={8} xl={4}><PillarCard label="Documentation" pct={cats.documentationPct} hint={documentationHint} /></Col>
            </Row>

            {/* Quick Priority Strip */}
            {criticalTasks.length > 0 ? (
                <Card
                    size="small"
                    title={<><WarningOutlined style={{ color: '#ff3d5a' }} /> Critical & High Priority Gates Before Submission</>}
                    style={{ ...CARD_STYLE, marginBottom: 16 }}
                >
                    <Row gutter={[12, 12]}>
                        {criticalTasks.map((t) => (
                            <Col xs={24} md={12} key={t.id}>
                                <div style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-subtle)', height: '100%' }}>
                                    <Space wrap size={6}>
                                        <Tag color={PRIORITY_COLOR[t.priority]}>{t.priority}</Tag>
                                        <Text strong>{t.id}: {t.title}</Text>
                                    </Space>
                                    <div style={{ marginTop: 4 }}><Text type="secondary" style={{ fontSize: 12 }}>{t.whatToDo}</Text></div>
                                </div>
                            </Col>
                        ))}
                    </Row>
                </Card>
            ) : null}

            <Tabs
                defaultActiveKey="modules"
                items={[
                    {
                        key: 'modules',
                        label: `Modules (${computed.modules.length})`,
                        children: (
                            <Card size="small" style={CARD_STYLE}>
                                <Space wrap style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
                                    <Space wrap>
                                        <Select
                                            value={statusFilter}
                                            onChange={setStatusFilter}
                                            style={{ width: 195 }}
                                            options={[
                                                { value: 'ALL', label: 'All statuses' },
                                                ...Object.keys(STATUS_COLOR).map((s) => ({ value: s, label: `${s} (${computed.moduleStatusCounts[s] ?? 0})` })),
                                            ]}
                                        />
                                        <Input.Search
                                            placeholder="Filter module, route or evidence..."
                                            allowClear
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            style={{ width: 250 }}
                                        />
                                    </Space>
                                    <Space wrap>
                                        <Segmented
                                            value={moduleView}
                                            onChange={setModuleView}
                                            options={[
                                                { label: 'Cards (Expandable)', value: 'cards' },
                                                { label: 'Table View', value: 'table' },
                                            ]}
                                        />
                                    </Space>
                                </Space>

                                {filteredModules.length === 0 ? (
                                    <Empty description="No modules match the active status or search filters." />
                                ) : moduleView === 'cards' ? (
                                    <Row gutter={[12, 12]}>
                                        {filteredModules.map((m) => {
                                            const isOpen = Boolean(expandedCards[m.name]);
                                            return (
                                                <Col xs={24} md={12} xl={8} key={m.name}>
                                                    <Card
                                                        size="small"
                                                        style={{
                                                            height: '100%',
                                                            background: 'var(--bg-secondary)',
                                                            border: '1px solid var(--border-subtle)',
                                                        }}
                                                    >
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                                            <div>
                                                                <Text strong style={{ fontSize: 15 }}>{m.name}</Text>
                                                                <div><Text type="secondary" style={{ fontSize: 11 }}>{m.routeKey}</Text></div>
                                                            </div>
                                                            <Tag color={STATUS_COLOR[m.status]}>{m.status}</Tag>
                                                        </div>
                                                        <div style={{ margin: '10px 0 6px' }}>
                                                            <Progress
                                                                percent={m.completionPct}
                                                                size="small"
                                                                status={m.completionPct === 100 ? 'success' : 'normal'}
                                                            />
                                                            <Text type="secondary" style={{ fontSize: 11 }}>
                                                                {m.gatesMet}/{m.gatesTotal} verification gates · Frontend rubric {m.frontendPct}%
                                                            </Text>
                                                        </div>
                                                        <Paragraph ellipsis={isOpen ? false : { rows: 2 }} style={{ fontSize: 12, marginBottom: 8 }}>
                                                            {m.evidence}
                                                        </Paragraph>
                                                        <Button
                                                            type="link"
                                                            size="small"
                                                            style={{ padding: 0 }}
                                                            icon={isOpen ? <DownOutlined /> : <RightOutlined />}
                                                            onClick={() => toggleCard(m.name)}
                                                        >
                                                            {isOpen ? 'Hide module details' : 'Expand gates & routes'}
                                                        </Button>
                                                        {isOpen ? (
                                                            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                                                                <ModuleDetailBlock record={m} />
                                                            </div>
                                                        ) : null}
                                                    </Card>
                                                </Col>
                                            );
                                        })}
                                    </Row>
                                ) : (
                                    <Table
                                        size="small"
                                        rowKey="name"
                                        columns={moduleCols}
                                        dataSource={filteredModules}
                                        pagination={false}
                                        scroll={{ x: 860 }}
                                        expandable={{
                                            expandedRowRender: (record) => <ModuleDetailBlock record={record} />,
                                        }}
                                    />
                                )}
                            </Card>
                        ),
                    },
                    {
                        key: 'technical',
                        label: `Technical & Integration (${data.technical.length})`,
                        children: (
                            <Space direction="vertical" style={{ width: '100%' }} size={16}>
                                <Card size="small" style={CARD_STYLE} title="Technical Architecture Components">
                                    <Table size="small" rowKey="name" columns={techCols} dataSource={data.technical} pagination={false} scroll={{ x: 800 }} />
                                </Card>
                                <Card size="small" style={CARD_STYLE} title={<><ApiOutlined /> End-to-End Integration Flows ({data.integrationFlows.length} Flows)</>}>
                                    <Table
                                        size="small"
                                        rowKey="name"
                                        pagination={false}
                                        dataSource={data.integrationFlows}
                                        columns={[
                                            { title: 'Flow', dataIndex: 'name', key: 'name', width: 270, render: (v) => <Text strong>{v}</Text> },
                                            { title: 'Status', dataIndex: 'status', key: 'status', width: 150, render: (st) => <Tag color={STATUS_COLOR[st]}>{st}</Tag> },
                                            { title: 'Score', dataIndex: 'completionPct', key: 'completionPct', width: 90, render: (p) => `${p}%` },
                                            { title: 'Verification Evidence', dataIndex: 'evidence', key: 'evidence' },
                                        ]}
                                    />
                                </Card>
                            </Space>
                        ),
                    },
                    {
                        key: 'testing',
                        label: `Testing (${tests.passed}/${tests.total})`,
                        children: (
                            <Space direction="vertical" style={{ width: '100%' }} size={16}>
                                <Row gutter={[12, 12]}>
                                    <Col xs={24} md={8}>
                                        <Card size="small" style={CARD_STYLE} title={<><CheckCircleOutlined style={{ color: '#00e676' }} /> Production Build</>}>
                                            <Tag color={STATUS_COLOR[build.status]}>{build.status}</Tag>
                                            <Paragraph style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>
                                                <Text code>{build.command}</Text> transformed {build.modulesTransformed} modules in {build.durationSeconds}s. {build.note}
                                            </Paragraph>
                                        </Card>
                                    </Col>
                                    <Col xs={24} md={8}>
                                        <Card size="small" style={CARD_STYLE} title={<><CheckCircleOutlined style={{ color: '#00e676' }} /> API Integration</>}>
                                            <Tag color={STATUS_COLOR[apiInt.status]}>{apiInt.status}</Tag>
                                            <Paragraph style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>{apiInt.note}</Paragraph>
                                        </Card>
                                    </Col>
                                    <Col xs={24} md={8}>
                                        <Card size="small" style={CARD_STYLE} title={<><WarningOutlined style={{ color: '#ff3d5a' }} /> Browser Verification</>}>
                                            <Tag color={STATUS_COLOR[browser.status]}>{browser.status}</Tag>
                                            <Paragraph style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>{browser.note}</Paragraph>
                                        </Card>
                                    </Col>
                                </Row>
                                <Card
                                    size="small"
                                    style={CARD_STYLE}
                                    title={`Executed Test Suites (${tests.suites} files · ${tests.passed} passed · ${tests.failed} failed · ${tests.skipped} skipped)`}
                                    extra={(
                                        <Space size={6}>
                                            <Text type="secondary" style={{ fontSize: 12 }}>Failed / skipped only</Text>
                                            <Switch size="small" checked={failedSuitesOnly} onChange={setFailedSuitesOnly} />
                                        </Space>
                                    )}
                                >
                                    {filteredSuites.length === 0 ? (
                                        <Empty description="All executed test suites passed with 0 failures and 0 skipped tests." />
                                    ) : (
                                        <Table size="small" rowKey="name" columns={suiteCols} dataSource={filteredSuites} pagination={false} scroll={{ x: 700 }} />
                                    )}
                                </Card>
                            </Space>
                        ),
                    },
                    {
                        key: 'synopsis',
                        label: `Synopsis & Docs (${computed.synopsis.verified}/${computed.synopsis.total})`,
                        children: (
                            <Space direction="vertical" style={{ width: '100%' }} size={16}>
                                <Card size="small" style={CARD_STYLE} title="Original Synopsis Objective Tracker (QuantSentinel_Synopsis_Filled.pdf)">
                                    <Table size="small" rowKey="id" columns={synopsisCols} dataSource={data.synopsisObjectives} pagination={false} scroll={{ x: 860 }} />
                                </Card>
                                <Card size="small" style={CARD_STYLE} title="Documentation & Submission Deliverables (Click to Inspect Repository Files)">
                                    <Table
                                        size="small"
                                        rowKey="name"
                                        pagination={false}
                                        dataSource={data.documentationItems}
                                        columns={[
                                            {
                                                title: 'Document / Deliverable',
                                                dataIndex: 'name',
                                                key: 'name',
                                                render: (v, r) => r.viewable && r.docPath ? (
                                                    <Button type="link" size="small" icon={<FileTextOutlined />} style={{ padding: 0 }} onClick={() => openDoc(r.docPath)}>
                                                        {v}
                                                    </Button>
                                                ) : (
                                                    <Text type="secondary">{v} (external file)</Text>
                                                ),
                                            },
                                            { title: 'Status', dataIndex: 'status', key: 'status', width: 150, render: (st) => <Tag color={STATUS_COLOR[st]}>{st}</Tag> },
                                            { title: 'Completion', dataIndex: 'completionPct', key: 'completionPct', width: 140, render: (p) => <Progress percent={p} size="small" /> },
                                        ]}
                                    />
                                </Card>
                            </Space>
                        ),
                    },
                    {
                        key: 'remaining',
                        label: `Submission Gates (${data.remainingWork.length})`,
                        children: (
                            <Card size="small" style={CARD_STYLE} title="Submission Gates and Remaining Work">
                                <Space style={{ marginBottom: 12 }}>
                                    <Text type="secondary">Priority:</Text>
                                    <Select
                                        value={priorityFilter}
                                        onChange={setPriorityFilter}
                                        style={{ width: 165 }}
                                        options={['ALL', 'Critical', 'High', 'Medium', 'Low'].map((p) => ({ value: p, label: p === 'ALL' ? 'All priorities' : p }))}
                                    />
                                </Space>
                                {filteredRemaining.length === 0 ? (
                                    <Empty description="No submission gates match this priority." />
                                ) : (
                                    <Table
                                        size="small"
                                        rowKey="id"
                                        pagination={false}
                                        dataSource={filteredRemaining}
                                        scroll={{ x: 820 }}
                                        columns={[
                                            { title: 'ID', dataIndex: 'id', key: 'id', width: 85 },
                                            { title: 'Priority', dataIndex: 'priority', key: 'priority', width: 100, render: (p) => <Tag color={PRIORITY_COLOR[p]}>{p}</Tag> },
                                            { title: 'Status', dataIndex: 'status', key: 'status', width: 110, render: (st) => <Tag color={STATUS_COLOR[st] || 'default'}>{st || 'Partial'}</Tag> },
                                            { title: 'Submission / Remaining Gate', dataIndex: 'title', key: 'title', width: 260, render: (v) => <Text strong>{v}</Text> },
                                            { title: 'Why Needed', dataIndex: 'why', key: 'why', render: (v) => <Text style={{ fontSize: 12 }}>{v}</Text> },
                                            { title: 'Action Required', dataIndex: 'whatToDo', key: 'whatToDo', render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v}</Text> },
                                        ]}
                                    />
                                )}
                            </Card>
                        ),
                    },
                    {
                        key: 'history',
                        label: `Activity Timeline (${data.developmentLog.length})`,
                        children: (
                            <Space direction="vertical" style={{ width: '100%' }} size={16}>
                                <Card size="small" style={CARD_STYLE} title="Development & Verification Log">
                                    <Timeline
                                        items={data.developmentLog.map((entry) => ({
                                            color: String(entry.testResults ?? '').includes('PASSED') ? 'green' : 'blue',
                                            children: (
                                                <div>
                                                    <Space wrap>
                                                        <Tag>{entry.timestamp}</Tag>
                                                        <Text strong>{entry.feature}</Text>
                                                        <Tag color={String(entry.testResults ?? '').includes('PASSED') ? 'green' : 'blue'}>{entry.testResults || 'N/A'}</Tag>
                                                    </Space>
                                                    <Paragraph style={{ marginTop: 6, marginBottom: 6, fontSize: 13 }}>{entry.description}</Paragraph>
                                                    <div style={{ marginBottom: 4 }}>
                                                        <Text type="secondary" style={{ fontSize: 12 }}>Tests: {entry.testsPerformed}</Text>
                                                    </div>
                                                    <Space wrap size={[4, 4]}>
                                                        {(entry.filesModified ?? []).map((f) => <Tag key={f} style={{ fontSize: 11 }}>{f}</Tag>)}
                                                    </Space>
                                                </div>
                                            ),
                                        }))}
                                    />
                                </Card>
                                <Collapse
                                    size="small"
                                    items={[{
                                        key: 'methodology',
                                        label: 'Calculation Formulas & Rubric Transparency',
                                        children: (
                                            <Space direction="vertical" size={4}>
                                                {Object.entries(data.methodology).map(([k, v]) => (
                                                    <div key={k}><Text strong>{k}: </Text><Text type="secondary">{v}</Text></div>
                                                ))}
                                            </Space>
                                        ),
                                    }]}
                                />
                            </Space>
                        ),
                    },
                ]}
            />

            <Modal
                open={docModal.open}
                title={<><FileTextOutlined /> {docModal.requestedPath}</>}
                width={860}
                onCancel={() => setDocModal((prev) => ({ ...prev, open: false }))}
                footer={[
                    <Button key="close" onClick={() => setDocModal((prev) => ({ ...prev, open: false }))}>Close</Button>,
                ]}
            >
                {docModal.loading ? (
                    <Skeleton active paragraph={{ rows: 8 }} />
                ) : docModal.error ? (
                    <Alert type="error" showIcon message="Unable to inspect document" description={docModal.error} />
                ) : docModal.doc ? (
                    <div>
                        <Space wrap style={{ marginBottom: 10 }}>
                            <Tag>{(docModal.doc.sizeBytes / 1024).toFixed(1)} KB</Tag>
                            <Text type="secondary" style={{ fontSize: 12 }}>Modified: {docModal.doc.modifiedAt}</Text>
                        </Space>
                        <pre
                            style={{
                                maxHeight: '62vh',
                                overflow: 'auto',
                                padding: 12,
                                borderRadius: 8,
                                background: 'var(--bg-primary)',
                                border: '1px solid var(--border-subtle)',
                                fontSize: 12,
                                fontFamily: 'var(--font-mono)',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                            }}
                        >
                            {docModal.doc.content}
                        </pre>
                    </div>
                ) : null}
            </Modal>
        </div>
    );
}


