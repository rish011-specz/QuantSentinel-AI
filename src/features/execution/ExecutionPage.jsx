// src/features/execution/ExecutionPage.jsx
// Compliant Execution Gate (PRACTICE only): pre-trade controls, a named human confirmation, a kill switch
// and a tamper-evident audit log. No real order is placed and no real money is involved.
// The controls are modelled on regulated pre-trade controls for education; this is not a certified SEBI compliance engine.

import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Input,
    InputNumber,
    Popconfirm,
    Row,
    Segmented,
    Skeleton,
    Space,
    Switch,
    Table,
    Tabs,
    Tag,
    Typography,
    message,
} from 'antd';
import dayjs from 'dayjs';
import {
    cancelOrder,
    confirmOrder,
    getAudit,
    getProposals,
    getStatus,
    proposeOrder,
    saveSettings,
    setKillSwitch,
    verifyAudit,
} from './executionApi';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';

const STATUS_COLOR = {
    PENDING: 'gold',
    CONFIRMING: 'blue',
    EXECUTED: 'green',
    REJECTED: 'red',
    EXPIRED: 'default',
    CANCELLED: 'default',
};

const LIMIT_FIELDS = [
    { key: 'maxQuantity', label: 'Max shares per order', min: 1 },
    { key: 'maxOrderValue', label: 'Max ₹ per order', min: 100 },
    { key: 'maxPositionPercent', label: 'Max % of account in one stock', min: 1 },
    { key: 'minCashPercent', label: 'Min % cash after a BUY', min: 0 },
    { key: 'riskPerTradePercent', label: 'Max % loss at stop-loss', min: 0.1 },
    { key: 'maxOrdersPerDay', label: 'Max orders per day', min: 1 },
    { key: 'maxDailyTurnover', label: 'Max ₹ turnover per day', min: 100 },
    { key: 'stalePriceMaxDays', label: 'Max price age (days)', min: 1 },
    { key: 'confirmTtlMinutes', label: 'Confirm within (minutes)', min: 1 },
];

function Stat({ title, value, color, caption }) {
    return (
        <Card size="small" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 11 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

function Checklist({ checks }) {
    return (
        <Table
            size="small"
            pagination={false}
            rowKey="code"
            dataSource={checks}
            columns={[
                {
                    title: 'Control',
                    dataIndex: 'label',
                    width: 210,
                    render: (value, row) => (
                        <Space>
                            <Tag color={row.status === 'PASS' ? 'green' : 'red'} style={{ margin: 0 }}>
                                {row.status}
                            </Tag>
                            <span>{value}</span>
                        </Space>
                    ),
                },
                { title: 'Why', dataIndex: 'detail', render: (value, row) => <Text type={row.status === 'FAIL' ? 'danger' : 'secondary'}>{value}</Text> },
            ]}
        />
    );
}

const emptyTicket = { symbol: '', side: 'BUY', quantity: null, stopPrice: null };

export default function ExecutionPage() {
    const [status, setStatus] = useState({ loading: true, error: null, data: null });
    const [proposals, setProposals] = useState([]);
    const [audit, setAudit] = useState([]);
    const [chain, setChain] = useState(null);
    const [ticket, setTicket] = useState(emptyTicket);
    const [who, setWho] = useState('');
    const [current, setCurrent] = useState(null); // the proposal on screen: { proposal, error }
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(Date.now());
    const [limits, setLimits] = useState({});

    const load = useCallback(async () => {
        try {
            const [s, p, a, v] = await Promise.all([getStatus(), getProposals(), getAudit(), verifyAudit()]);
            setStatus({ loading: false, error: null, data: s });
            setLimits(s.settings);
            setProposals(p.proposals);
            setAudit(a.entries);
            setChain(v);
        } catch (err) {
            setStatus({ loading: false, error: err.message, data: null });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const name = who.trim();
    const proposal = current?.proposal ?? null;
    const secondsLeft = proposal?.status === 'PENDING' ? Math.max(0, Math.round((Date.parse(proposal.expiresAt) - now) / 1000)) : null;

    const needName = () => {
        if (!name) {
            message.warning('Enter your name first. Every action is recorded against it in the audit log.');
            return false;
        }
        return true;
    };

    const handlePropose = async () => {
        if (!ticket.symbol.trim() || !ticket.quantity) {
            message.warning('Enter a stock symbol and a quantity first.');
            return;
        }
        if (!needName()) return;
        setBusy(true);
        setCurrent(null);
        try {
            const data = await proposeOrder({ ...ticket, requestedBy: name });
            setCurrent({ proposal: data.proposal, error: null });
        } catch (err) {
            if (err.status === 422 && err.data?.proposal) setCurrent({ proposal: err.data.proposal, error: err.message });
            else setCurrent({ proposal: null, error: err.message });
        } finally {
            setBusy(false);
            load();
        }
    };

    const handleConfirm = async () => {
        if (!needName()) return;
        setBusy(true);
        try {
            const data = await confirmOrder(proposal.id, name);
            message.success(data.message);
            setCurrent({ proposal: data.proposal, error: null });
            setTicket(emptyTicket);
        } catch (err) {
            if (err.status === 422 && err.data?.proposal) setCurrent({ proposal: err.data.proposal, error: err.message });
            else {
                message.error(err.message);
                setCurrent((c) => (c ? { ...c, error: err.message } : c));
            }
        } finally {
            setBusy(false);
            load();
        }
    };

    const handleCancel = async () => {
        setBusy(true);
        try {
            const data = await cancelOrder(proposal.id, name || 'user');
            setCurrent({ proposal: data.proposal, error: null });
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
            load();
        }
    };

    const handleKill = async (halted) => {
        if (!needName()) return;
        setBusy(true);
        try {
            await setKillSwitch(halted, name, halted ? 'Halted from the Execution page' : 'Resumed from the Execution page');
            message.success(halted ? 'Trading halted.' : 'Trading resumed.');
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
            load();
        }
    };

    const handleSaveLimits = async () => {
        if (!needName()) return;
        const patch = {};
        for (const field of LIMIT_FIELDS) patch[field.key] = limits[field.key];
        patch.requireStopLossOnBuy = limits.requireStopLossOnBuy;
        patch.requireGuardrailForBuy = limits.requireGuardrailForBuy;
        setBusy(true);
        try {
            await saveSettings(patch, name);
            message.success('Limits saved and recorded in the audit log.');
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
            load();
        }
    };

    if (status.loading) {
        return (
            <div className="qs-content fade-in">
                <Skeleton active />
            </div>
        );
    }
    if (status.error) {
        return (
            <div className="qs-content fade-in">
                <Alert type="error" showIcon message="Could not load the execution gate." description={status.error} />
            </div>
        );
    }

    const s = status.data;
    const halted = s.killSwitch;

    const proposalColumns = [
        { title: 'When', dataIndex: 'createdAt', render: (v) => dayjs(v).format('DD MMM, HH:mm:ss') },
        { title: 'Side', dataIndex: 'side', render: (v) => <Tag color={v === 'BUY' ? 'green' : 'red'}>{v}</Tag> },
        { title: 'Stock', dataIndex: 'symbol' },
        { title: 'Qty', dataIndex: 'quantity', align: 'right' },
        { title: 'Status', dataIndex: 'status', render: (v) => <Tag color={STATUS_COLOR[v]}>{v}</Tag> },
        { title: 'By', dataIndex: 'decidedBy', render: (v) => v ?? '—' },
        { title: 'Reason', dataIndex: 'reason', render: (v) => (v ? <Text type="secondary" style={{ fontSize: 12 }}>{v}</Text> : '—') },
    ];

    const auditColumns = [
        { title: '#', dataIndex: 'id', width: 50 },
        { title: 'Time', dataIndex: 'ts', render: (v) => dayjs(v).format('DD MMM, HH:mm:ss') },
        { title: 'Event', dataIndex: 'event', render: (v) => <Tag>{v}</Tag> },
        { title: 'Actor', dataIndex: 'actor' },
        { title: 'Order', dataIndex: 'proposalId', render: (v) => v ?? '—' },
        { title: 'Hash', dataIndex: 'hash', render: (v) => <Text code style={{ fontSize: 11 }}>{v.slice(0, 12)}…</Text> },
    ];

    const chainOk = chain?.ok === true;

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                <Title level={3} style={{ margin: 0 }}>
                    Compliant Execution
                </Title>
                <Tag color="gold">PRACTICE BROKER · NO REAL ORDERS</Tag>
            </div>
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Every order passes pre-trade controls, then a named person confirms it, then the controls run again before the practice fill."
                description="The controls are modelled on the kinds of checks regulated brokers run (order limits, exposure limits, daily limits, a kill switch, an audit trail). They are an educational model, not a certified SEBI compliance engine. A live broker is not built, and nothing here can send a real order."
            />
            {halted ? (
                <Alert type="error" showIcon style={{ marginBottom: 16 }} message="TRADING IS HALTED. The kill switch is on, so every new order is refused." />
            ) : null}

            <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                <Col xs={12} md={6}>
                    <Stat title="Broker mode" value={s.mode} caption="Practice account, end-of-day prices" />
                </Col>
                <Col xs={12} md={6}>
                    <Stat title="Live broker" value="Not built" color={s.liveBrokerEnabled ? RED : GREEN} caption="Cannot be switched on (future work)" />
                </Col>
                <Col xs={12} md={6}>
                    <Card size="small" style={{ height: '100%' }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Kill switch
                        </Text>
                        <div style={{ marginTop: 4 }}>
                            <Popconfirm
                                title={halted ? 'Resume trading?' : 'Halt all trading?'}
                                okText={halted ? 'Resume' : 'Halt'}
                                onConfirm={() => handleKill(!halted)}
                            >
                                <Button danger={!halted} type={halted ? 'primary' : 'default'} loading={busy} size="small">
                                    {halted ? 'Resume trading' : 'Halt trading'}
                                </Button>
                            </Popconfirm>
                        </div>
                    </Card>
                </Col>
                <Col xs={12} md={6}>
                    <Stat
                        title="Audit log"
                        value={chainOk ? 'Verified' : 'BROKEN'}
                        color={chainOk ? GREEN : RED}
                        caption={chainOk ? `${chain.count} entries, hash chain intact` : `Chain broken at entry #${chain?.brokenAt}`}
                    />
                </Col>
            </Row>

            <Row gutter={[12, 12]}>
                <Col xs={24} lg={10}>
                    <Card size="small" title="Order ticket">
                        <Space direction="vertical" style={{ width: '100%' }} size={10}>
                            <Input placeholder="Your name (recorded in the audit log)" value={who} onChange={(e) => setWho(e.target.value)} maxLength={40} />
                            <Input
                                placeholder="NSE symbol, e.g. TCS"
                                value={ticket.symbol}
                                onChange={(e) => setTicket({ ...ticket, symbol: e.target.value.toUpperCase() })}
                                maxLength={20}
                            />
                            <Segmented block options={['BUY', 'SELL']} value={ticket.side} onChange={(v) => setTicket({ ...ticket, side: v })} />
                            <InputNumber style={{ width: '100%' }} placeholder="Quantity (shares)" min={1} precision={0} value={ticket.quantity} onChange={(v) => setTicket({ ...ticket, quantity: v })} />
                            <InputNumber
                                style={{ width: '100%' }}
                                placeholder={ticket.side === 'BUY' ? 'Stop-loss price (required for BUY)' : 'Stop-loss (not used for SELL)'}
                                min={0}
                                disabled={ticket.side === 'SELL'}
                                value={ticket.stopPrice}
                                onChange={(v) => setTicket({ ...ticket, stopPrice: v })}
                            />
                            <Button type="primary" block loading={busy && !proposal} onClick={handlePropose} disabled={busy}>
                                Run pre-trade checks
                            </Button>
                            {busy && !proposal ? (
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    A BUY also asks the Risk Guardrail (LangGraph consensus), which can take up to a minute.
                                </Text>
                            ) : null}
                        </Space>
                    </Card>
                </Col>

                <Col xs={24} lg={14}>
                    <Card size="small" title="Result">
                        {!proposal && !current?.error ? (
                            <Text type="secondary">Fill in the ticket and run the checks. Nothing is placed until a named person confirms.</Text>
                        ) : null}
                        {current?.error && !proposal ? <Alert type="error" showIcon message={current.error} /> : null}
                        {proposal ? (
                            <Space direction="vertical" style={{ width: '100%' }} size={10}>
                                <Space wrap>
                                    <Tag color={STATUS_COLOR[proposal.status]}>{proposal.status}</Tag>
                                    <Text strong>
                                        {proposal.side} {proposal.quantity} {proposal.symbol}
                                    </Text>
                                    {proposal.refPrice ? <Text type="secondary">at ₹{proposal.refPrice} (close {proposal.priceDate})</Text> : null}
                                </Space>
                                <Checklist checks={proposal.checks} />
                                {proposal.status === 'REJECTED' ? <Alert type="error" showIcon message="Refused. No order was placed." /> : null}
                                {proposal.status === 'EXECUTED' ? (
                                    <Alert type="success" showIcon message={`Practice order executed (order #${proposal.paperOrderId}). Recorded in the audit log.`} />
                                ) : null}
                                {proposal.status === 'PENDING' ? (
                                    <Space direction="vertical" style={{ width: '100%' }}>
                                        <Alert
                                            type="info"
                                            showIcon
                                            message={secondsLeft > 0 ? `Waiting for confirmation. Expires in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}.` : 'This proposal has expired. Run the checks again.'}
                                        />
                                        <Space>
                                            <Button type="primary" loading={busy} disabled={secondsLeft === 0} onClick={handleConfirm}>
                                                Confirm as {name || '…'} and execute (practice)
                                            </Button>
                                            <Button disabled={busy} onClick={handleCancel}>
                                                Cancel
                                            </Button>
                                        </Space>
                                    </Space>
                                ) : null}
                                {current?.error && proposal.status === 'PENDING' ? <Alert type="error" showIcon message={current.error} /> : null}
                            </Space>
                        ) : null}
                    </Card>
                </Col>
            </Row>

            <Card size="small" style={{ marginTop: 12 }}>
                <Tabs
                    items={[
                        {
                            key: 'proposals',
                            label: 'Orders',
                            children: <Table size="small" rowKey="id" dataSource={proposals} columns={proposalColumns} pagination={{ pageSize: 8, hideOnSinglePage: true }} />,
                        },
                        {
                            key: 'audit',
                            label: 'Audit log',
                            children: (
                                <Space direction="vertical" style={{ width: '100%' }}>
                                    <Space>
                                        <Button size="small" onClick={load}>
                                            Re-verify chain
                                        </Button>
                                        <Text type="secondary" style={{ fontSize: 12 }}>
                                            Append-only. Each entry stores a hash of the one before it, so an edit or removal is detected. Tamper-evident, not tamper-proof.
                                        </Text>
                                    </Space>
                                    <Table size="small" rowKey="id" dataSource={audit} columns={auditColumns} pagination={{ pageSize: 8, hideOnSinglePage: true }} />
                                </Space>
                            ),
                        },
                        {
                            key: 'limits',
                            label: 'Limits',
                            children: (
                                <Space direction="vertical" style={{ width: '100%' }} size={12}>
                                    <Row gutter={[12, 12]}>
                                        {LIMIT_FIELDS.map((field) => (
                                            <Col xs={24} sm={12} md={8} key={field.key}>
                                                <Text type="secondary" style={{ fontSize: 12 }}>
                                                    {field.label}
                                                </Text>
                                                <InputNumber style={{ width: '100%' }} min={field.min} value={limits[field.key]} onChange={(v) => setLimits({ ...limits, [field.key]: v })} />
                                            </Col>
                                        ))}
                                    </Row>
                                    <Space size={24} wrap>
                                        <Space>
                                            <Switch checked={limits.requireStopLossOnBuy} onChange={(v) => setLimits({ ...limits, requireStopLossOnBuy: v })} />
                                            <Text>Require a stop-loss on every BUY</Text>
                                        </Space>
                                        <Space>
                                            <Switch checked={limits.requireGuardrailForBuy} onChange={(v) => setLimits({ ...limits, requireGuardrailForBuy: v })} />
                                            <Text>Require Risk Guardrail approval (R = 1) for every BUY</Text>
                                        </Space>
                                    </Space>
                                    <Button type="primary" loading={busy} onClick={handleSaveLimits}>
                                        Save limits (recorded in the audit log)
                                    </Button>
                                </Space>
                            ),
                        },
                    ]}
                />
            </Card>
        </div>
    );
}
