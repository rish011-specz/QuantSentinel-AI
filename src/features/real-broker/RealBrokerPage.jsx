import React, { useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Row,
    Select,
    Skeleton,
    Space,
    Statistic,
    Table,
    Tag,
    Typography,
} from 'antd';
import { ApiOutlined, CloudSyncOutlined, SafetyOutlined } from '@ant-design/icons';
import {
    checkBrokerConnection,
    getConnectionStatus,
    syncBrokerAccount,
} from './realBrokerApi';
import './realBroker.css';

const { Title, Text } = Typography;

const STATUS_META = {
    loading: { label: 'Checking', color: 'processing' },
    not_checked: { label: 'Not verified', color: 'default' },
    disconnected: { label: 'Disconnected', color: 'default' },
    connected: { label: 'Connected', color: 'success' },
    expired: { label: 'Token expired', color: 'error' },
    error: { label: 'Connection error', color: 'error' },
};

const currency = (value) => value === null || value === undefined
    ? '—'
    : `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const number = (value) => value === null || value === undefined ? '—' : Number(value).toLocaleString('en-IN');
const time = (value) => value ? new Date(value).toLocaleString('en-IN') : 'Not synchronized';

function DatasetAlert({ dataset, title }) {
    if (!dataset || dataset.status !== 'error') return null;
    return <Alert className="real-broker-dataset-error" type="warning" showIcon message={`${title}: ${dataset.message}`} />;
}

function EmptyTable({ title }) {
    return <div className="real-broker-empty">{title} are not available in this synchronization.</div>;
}

const holdingColumns = [
    { title: 'Instrument', dataIndex: 'symbol', render: (value, row) => <><Text strong>{value || '—'}</Text><br /><Text type="secondary">{row.companyName || row.exchange || '—'}</Text></> },
    { title: 'Quantity', dataIndex: 'quantity', align: 'right', render: number },
    { title: 'Average', dataIndex: 'averagePrice', align: 'right', render: currency },
    { title: 'Last price', dataIndex: 'lastPrice', align: 'right', render: currency },
    { title: 'P&L', dataIndex: 'pnl', align: 'right', render: (value) => <Text type={value < 0 ? 'danger' : 'success'}>{currency(value)}</Text> },
];

const positionColumns = [
    { title: 'Instrument', dataIndex: 'symbol', render: (value, row) => <><Text strong>{value || '—'}</Text><br /><Text type="secondary">{[row.exchange, row.product].filter(Boolean).join(' · ') || '—'}</Text></> },
    { title: 'Quantity', dataIndex: 'quantity', align: 'right', render: number },
    { title: 'Average', dataIndex: 'averagePrice', align: 'right', render: currency },
    { title: 'Last price', dataIndex: 'lastPrice', align: 'right', render: currency },
    { title: 'Unrealised P&L', dataIndex: 'unrealisedPnl', align: 'right', render: (value) => <Text type={value < 0 ? 'danger' : 'success'}>{currency(value)}</Text> },
    { title: 'Realised P&L', dataIndex: 'realisedPnl', align: 'right', render: currency },
];

const orderColumns = [
    { title: 'Time', dataIndex: 'placedAt', render: (value) => value || '—' },
    { title: 'Instrument', dataIndex: 'symbol', render: (value, row) => <><Text strong>{value || '—'}</Text><br /><Text type="secondary">{row.exchange || '—'}</Text></> },
    { title: 'Side', dataIndex: 'side', render: (value) => <Tag color={value === 'BUY' ? 'blue' : value === 'SELL' ? 'orange' : 'default'}>{value || '—'}</Tag> },
    { title: 'Quantity', dataIndex: 'quantity', align: 'right', render: number },
    { title: 'Filled', dataIndex: 'filledQuantity', align: 'right', render: number },
    { title: 'Average price', dataIndex: 'averagePrice', align: 'right', render: currency },
    { title: 'Status', dataIndex: 'status', render: (value) => value || '—' },
];

const quoteColumns = [
    { title: 'Instrument', dataIndex: 'symbol', render: (value, row) => <><Text strong>{value || '—'}</Text><br /><Text type="secondary">{row.exchangeKey || '—'}</Text></> },
    { title: 'Last price', dataIndex: 'lastPrice', align: 'right', render: currency },
    { title: 'Open', dataIndex: 'open', align: 'right', render: currency },
    { title: 'High', dataIndex: 'high', align: 'right', render: currency },
    { title: 'Low', dataIndex: 'low', align: 'right', render: currency },
    { title: 'Previous close', dataIndex: 'previousClose', align: 'right', render: currency },
    { title: 'Quote time', dataIndex: 'asOf', render: (value) => value || '—' },
];

function ReadOnlyTable({ dataset, columns, title }) {
    const data = Array.isArray(dataset?.data) ? dataset.data : [];
    return (
        <>
            <DatasetAlert dataset={dataset} title={title} />
            <Table
                size="small"
                rowKey={(row) => row.instrumentKey || row.orderId || [title, row.symbol, row.exchange, row.product, row.placedAt].join(':')}
                columns={columns}
                dataSource={data}
                pagination={{ pageSize: 8, hideOnSinglePage: true }}
                scroll={{ x: 'max-content' }}
                locale={{ emptyText: <EmptyTable title={title} /> }}
            />
        </>
    );
}

export default function RealBrokerPage() {
    const [connection, setConnection] = useState({ status: 'loading', message: null });
    const [profile, setProfile] = useState(null);
    const [snapshot, setSnapshot] = useState(null);
    const [busy, setBusy] = useState(false);
    const [pageError, setPageError] = useState(null);

    useEffect(() => {
        let cancelled = false;
        getConnectionStatus()
            .then((result) => { if (!cancelled) setConnection(result); })
            .catch((error) => {
                if (!cancelled) {
                    setConnection({ status: 'error', message: error.message });
                    setPageError(error.message);
                }
            });
        return () => { cancelled = true; };
    }, []);

    const verifyConnection = async () => {
        setBusy(true);
        setPageError(null);
        try {
            const result = await checkBrokerConnection();
            setConnection(result);
            setProfile(result.profile || null);
            if (result.status === 'error' || result.status === 'expired') setPageError(result.message);
        } catch (error) {
            setConnection({ status: 'error', message: error.message });
            setPageError(error.message);
        } finally {
            setBusy(false);
        }
    };

    const synchronize = async () => {
        setBusy(true);
        setPageError(null);
        try {
            const result = await syncBrokerAccount();
            setConnection(result);
            setProfile(result.profile || null);
            setSnapshot(result.datasets ? result : null);
            if (result.status === 'error' || result.status === 'expired') setPageError(result.message);
        } catch (error) {
            setConnection({ status: 'error', message: error.message });
            setPageError(error.message);
        } finally {
            setBusy(false);
        }
    };

    const status = STATUS_META[connection.status] || STATUS_META.error;
    const funds = snapshot?.datasets?.funds?.data;
    const marketData = snapshot?.datasets?.marketData;
    const connectionError = pageError || (
        ['error', 'expired'].includes(connection.status) ? connection.message : null
    );

    if (connection.status === 'loading') {
        return <div className="real-broker-page"><Card><Skeleton active paragraph={{ rows: 4 }} /></Card></div>;
    }

    return (
        <main className="real-broker-page">
            <header className="real-broker-header">
                <div>
                    <Space size={10} align="center">
                        <ApiOutlined className="real-broker-title-icon" />
                        <Title level={2}>Real Broker Connection</Title>
                    </Space>
                    <Text type="secondary">Read-only broker account and market data. This module cannot place, modify, or cancel broker orders.</Text>
                </div>
                <Tag color="blue" icon={<SafetyOutlined />}>READ-ONLY · NO ORDER PLACEMENT</Tag>
            </header>

            {connectionError && (
                <Alert
                    className="real-broker-page-error"
                    type={connection.status === 'expired' ? 'warning' : 'error'}
                    showIcon
                    message={connectionError}
                />
            )}

            <Card className="real-broker-connection-card">
                <Row gutter={[20, 18]} align="middle">
                    <Col xs={24} md={8}>
                        <Text type="secondary">Broker</Text>
                        <Select
                            className="real-broker-select"
                            value="upstox"
                            options={[
                                { value: 'upstox', label: 'Upstox Analytics API · Read-only' },
                                { value: 'zerodha', label: 'Zerodha · Not integrated', disabled: true },
                                { value: 'dhan', label: 'Dhan · Not integrated', disabled: true },
                            ]}
                            aria-label="Broker selection"
                        />
                    </Col>
                    <Col xs={24} md={5}>
                        <Text type="secondary">Connection status</Text>
                        <div className="real-broker-status"><Tag color={status.color}>{status.label}</Tag></div>
                    </Col>
                    <Col xs={24} md={11}>
                        <Space wrap>
                            <Button onClick={verifyConnection} loading={busy}>Verify connection</Button>
                            <Button type="primary" icon={<CloudSyncOutlined />} onClick={synchronize} loading={busy} disabled={connection.status !== 'connected'}>
                                Sync account data
                            </Button>
                            <Button href="https://account.upstox.com/developer/apps#analytics" target="_blank" rel="noreferrer">
                                Upstox Developer Apps
                            </Button>
                        </Space>
                    </Col>
                </Row>
                <div className="real-broker-sync-meta">
                    <Text type="secondary">Last check: {time(connection.lastCheckedAt)}</Text>
                    <Text type="secondary">Last synchronization: {time(connection.lastSyncedAt || snapshot?.lastSyncedAt)}</Text>
                </div>
            </Card>

            {(connection.status === 'disconnected' || connection.status === 'not_checked' || connection.status === 'expired') && (
                <Alert
                    className="real-broker-setup-alert"
                    type={connection.status === 'expired' ? 'warning' : 'info'}
                    showIcon
                    message={connection.status === 'expired' ? 'Refresh the Upstox Analytics Token' : 'Connect using an Upstox read-only Analytics Token'}
                    description={
                        <ol>
                            <li>Generate an Analytics Token in Upstox Developer Apps. Upstox describes this token as read-only and valid for one year.</li>
                            <li>Store it only as <code>UPSTOX_ANALYTICS_TOKEN</code> in <code>server/.env</code> or a deployment secret store, then set <code>UPSTOX_BROKER_READONLY_ENABLED=true</code>.</li>
                            <li>Restart the backend and select <strong>Verify connection</strong>. Do not paste tokens into this page.</li>
                            <li>Upstox requires static-IP allowlisting for some user, portfolio, and order APIs. Account data remains unavailable until those permissions and network requirements are satisfied.</li>
                        </ol>
                    }
                />
            )}

            <Row gutter={[16, 16]} className="real-broker-overview">
                <Col xs={24} md={12} xl={8}>
                    <Card title="Account profile">
                        {profile ? (
                            <div className="real-broker-profile">
                                <Text strong>{profile.userName || 'Upstox account'}</Text>
                                <Text type="secondary">Account ID: {profile.accountId || 'Not provided'}</Text>
                                <Text type="secondary">Broker: {profile.broker}</Text>
                                <Text type="secondary">Enabled exchanges: {profile.exchanges?.join(', ') || 'Not provided'}</Text>
                            </div>
                        ) : <Text type="secondary">Verify the connection to retrieve the permitted account profile.</Text>}
                    </Card>
                </Col>
                <Col xs={24} md={12} xl={8}>
                    <Card title="Available funds">
                        {funds ? (
                            <Row gutter={[12, 12]}>
                                <Col span={12}><Statistic title="Available margin" prefix="₹" value={funds.availableMargin ?? '—'} precision={2} /></Col>
                                <Col span={12}><Statistic title="Used margin" prefix="₹" value={funds.usedMargin ?? '—'} precision={2} /></Col>
                                <Col span={12}><Statistic title="Pay-in today" prefix="₹" value={funds.payinAmount ?? '—'} precision={2} /></Col>
                                <Col span={12}><Statistic title="Notional cash" prefix="₹" value={funds.notionalCash ?? '—'} precision={2} /></Col>
                            </Row>
                        ) : <DatasetAlert dataset={snapshot?.datasets?.funds} title="Funds" />}
                        {!funds && !snapshot && <Text type="secondary">Synchronize to retrieve broker-reported funds and margin.</Text>}
                    </Card>
                </Col>
                <Col xs={24} md={12} xl={8}>
                    <Card title="Market data status">
                        <Space direction="vertical">
                            <Tag color={marketData?.status === 'available' ? 'success' : 'default'}>
                                {marketData?.status === 'available'
                                    ? 'Snapshot available'
                                    : marketData?.status === 'empty'
                                        ? 'No quote instruments'
                                        : marketData?.status === 'error'
                                            ? 'Unavailable'
                                            : 'Not synchronized'}
                            </Tag>
                            <Text type="secondary">Read-only quote snapshots for instruments returned by the broker. Market quotes are not guaranteed to be real-time.</Text>
                            {marketData?.omittedInstrumentCount > 0 && <Text type="warning">{marketData.omittedInstrumentCount} instruments omitted (API limit: 500 per request).</Text>}
                        </Space>
                    </Card>
                </Col>
            </Row>

            <Card title="Holdings" className="real-broker-section">
                <ReadOnlyTable dataset={snapshot?.datasets?.holdings} columns={holdingColumns} title="Holdings" />
            </Card>
            <Card title="Positions" className="real-broker-section">
                <ReadOnlyTable dataset={snapshot?.datasets?.positions} columns={positionColumns} title="Positions" />
            </Card>
            <Card title="Order history · current trading day" className="real-broker-section">
                <Alert className="real-broker-note" type="info" showIcon message="Read-only order book" description="Upstox's documented retrieve-all endpoint returns orders for the current trading day; older order history is not represented here." />
                <ReadOnlyTable dataset={snapshot?.datasets?.orders} columns={orderColumns} title="Orders" />
            </Card>
            <Card title="Live market quote snapshots" className="real-broker-section">
                <ReadOnlyTable dataset={marketData} columns={quoteColumns} title="Market quotes" />
            </Card>

            <Alert
                type="warning"
                showIcon
                message="Separate from Paper Trading and the Compliant Execution Gate"
                description="This page only reads broker data through documented GET endpoints. It has no real BUY/SELL, order modification, cancellation, automated trading, or SEBI certification capability. Paper Trading remains simulated."
            />
        </main>
    );
}
