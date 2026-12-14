// src/components/portfolio/AlertsPanel.jsx
// Saved portfolio alerts. They are checked against MANUAL prices when this tab loads or refreshes.
// There is no live monitoring and nothing is sent to the user.

import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Empty,
    Form,
    Input,
    InputNumber,
    Popconfirm,
    Select,
    Skeleton,
    Space,
    Statistic,
    Switch,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import {
    createAlert,
    deleteAlert,
    fetchAlerts,
    fetchHoldings,
    setAlertActive,
} from '../../services/portfolioApi';
import { currentAlertStatus, filterAlerts } from './alertFilters';
import './alerts.css';

const { Text } = Typography;

const STATUS = {
    triggered: { color: 'red', label: 'Triggered' },
    ok: { color: 'green', label: 'Not triggered' },
    unavailable: { color: 'default', label: 'Cannot check' },
    paused: { color: 'default', label: 'Paused' },
};

export { filterAlerts } from './alertFilters';

function formatThreshold(alert) {
    if (alert.unit === '%') return `${alert.threshold}%`;
    return `₹${Number(alert.threshold).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function AlertForm({ types, stocks, onCreated, messageApi }) {
    const [form] = Form.useForm();
    const [saving, setSaving] = useState(false);
    const selectedType = Form.useWatch('type', form);
    const meta = types.find((item) => item.type === selectedType);

    const handleAdd = async () => {
        let values;
        try {
            values = await form.validateFields();
        } catch {
            return;
        }
        setSaving(true);
        try {
            await createAlert({
                type: values.type,
                threshold: values.threshold,
                stock_id: meta?.needsStock ? values.stockId : undefined,
            });
            messageApi.success('Alert saved.');
            form.resetFields();
            onCreated();
        } catch (err) {
            messageApi.error(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Form form={form} layout="vertical">
            <Space align="start" wrap>
                <Form.Item name="type" label="Alert type" rules={[{ required: true, message: 'Choose an alert type' }]}>
                    <Select
                        style={{ width: 280 }}
                        placeholder="Choose..."
                        options={types.map((item) => ({
                            value: item.type,
                            label: item.unavailable ? `${item.label} (cannot be checked yet)` : item.label,
                        }))}
                    />
                </Form.Item>

                {meta?.needsStock ? (
                    <Form.Item name="stockId" label="Stock" rules={[{ required: true, message: 'Choose a stock' }]}>
                        <Select style={{ width: 220 }} placeholder="Choose a stock" options={stocks} />
                    </Form.Item>
                ) : null}

                <Form.Item
                    name="threshold"
                    label="Threshold"
                    rules={[
                        { required: true, message: 'Enter a threshold' },
                        {
                            validator: (_, value) =>
                                value === null || value === undefined || value > 0
                                    ? Promise.resolve()
                                    : Promise.reject(new Error('Must be greater than 0')),
                        },
                    ]}
                >
                    <Space.Compact className="qs-alert-threshold">
                        {meta?.unit ? <span className="qs-alert-threshold-unit">{meta.unit}</span> : null}
                        <InputNumber
                            aria-label="Threshold value"
                            style={{ width: 180 }}
                            min={0}
                            max={meta?.unit === '%' ? 100 : undefined}
                        />
                    </Space.Compact>
                </Form.Item>

                <Form.Item label=" " colon={false}>
                    <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd} loading={saving}>
                        Add alert
                    </Button>
                </Form.Item>
            </Space>

            {meta?.unavailable ? (
                <Alert
                    type="info"
                    showIcon
                    message="This alert can be saved, but it cannot be checked yet."
                    description={meta.unavailable}
                />
            ) : null}
        </Form>
    );
}

export default function AlertsPanel({ refreshKey }) {
    const [data, setData] = useState(null);
    const [stocks, setStocks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [query, setQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [messageApi, contextHolder] = message.useMessage();

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [alertData, holdingData] = await Promise.all([fetchAlerts(), fetchHoldings()]);
            setData(alertData);
            setStocks(
                holdingData.holdings.map((holding) => ({
                    value: holding.stockId,
                    label: `${holding.symbol} · ${holding.exchange}`,
                }))
            );
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load, refreshKey]);

    const handleToggle = async (alert, active) => {
        try {
            await setAlertActive(alert.id, active);
            load();
        } catch (err) {
            messageApi.error(err.message);
        }
    };

    const handleDelete = async (alert) => {
        try {
            await deleteAlert(alert.id);
            messageApi.success('Alert deleted.');
            load();
        } catch (err) {
            messageApi.error(err.message);
        }
    };

    if (error) {
        return (
            <>
                {contextHolder}
                <Alert
                    type="error"
                    showIcon
                    message="Could not load your alerts"
                    description={error}
                    action={
                        <Button size="small" onClick={load}>
                            Retry
                        </Button>
                    }
                />
            </>
        );
    }

    if (loading && !data) {
        return (
            <>
                {contextHolder}
                <Card>
                    <Skeleton active paragraph={{ rows: 6 }} />
                </Card>
            </>
        );
    }

    const triggered = data.alerts.filter((alert) => alert.active && alert.status === 'triggered');
    const paused = data.alerts.filter((alert) => !alert.active).length;
    const unavailable = data.alerts.filter((alert) => alert.active && alert.status === 'unavailable').length;
    const visibleAlerts = filterAlerts(data.alerts, query, statusFilter, categoryFilter);

    const columns = [
        {
            title: 'Alert',
            key: 'alert',
            width: 260,
            render: (_, alert) => (
                <div className="qs-alert-name">
                    {alert.symbol ? (
                        <Text strong>{alert.symbol} · {alert.exchange}</Text>
                    ) : null}
                    <Text>{alert.label} <Text strong>{formatThreshold(alert)}</Text></Text>
                </div>
            ),
        },
        {
            title: 'Category',
            key: 'category',
            render: (_, alert) => <Tag color={alert.symbol ? 'blue' : 'purple'}>{alert.symbol ? 'Stock-specific' : 'Portfolio'}</Tag>,
        },
        {
            title: 'Status',
            key: 'status',
            render: (_, alert) => {
                const status = currentAlertStatus(alert);
                return <Tag color={STATUS[status]?.color}>{STATUS[status]?.label ?? status}</Tag>;
            },
        },
        {
            title: 'Latest check',
            dataIndex: 'message',
            render: (text) => <Text type="secondary">{text}</Text>,
        },
        {
            title: 'Active',
            key: 'active',
            render: (_, alert) => <Switch checked={alert.active} onChange={(checked) => handleToggle(alert, checked)} />,
        },
        {
            title: '',
            key: 'delete',
            render: (_, alert) => (
                <Popconfirm title="Delete this alert?" okText="Delete" onConfirm={() => handleDelete(alert)}>
                    <Button size="small" danger>
                        Delete
                    </Button>
                </Popconfirm>
            ),
        },
    ];

    return (
        <div>
            {contextHolder}
            <Alert
                type="warning"
                showIcon
                className="qs-alert-disclosure"
                message="Live price alerts are not active"
                description={data.monitoring.note}
            />

            <Alert
                type="info"
                showIcon
                className="qs-alert-disclosure"
                message="Current API capabilities"
                description="You can create, pause/resume and delete alerts. Threshold editing and historical alert events are not provided; a Triggered label shows the latest evaluation only."
            />

            {triggered.length > 0 ? (
                <Alert
                    type="error"
                    showIcon
                    className="qs-alert-disclosure"
                    message={`${triggered.length} alert${triggered.length === 1 ? ' is' : 's are'} triggered right now`}
                    description="Current evaluation only, based on the manually entered prices and recorded holdings returned by the API."
                />
            ) : null}

            <section className="qs-alert-summary" aria-label="Alert overview">
                <Card size="small"><Statistic title="Total alerts" value={data.alerts.length} /></Card>
                <Card size="small"><Statistic title="Triggered now" value={triggered.length} valueStyle={{ color: 'var(--accent-red)' }} /></Card>
                <Card size="small"><Statistic title="Paused" value={paused} /></Card>
                <Card size="small"><Statistic title="Cannot be checked" value={unavailable} valueStyle={{ color: 'var(--accent-orange)' }} /></Card>
            </section>

            <Card size="small" title="Create an alert" className="qs-alert-card">
                <AlertForm types={data.types} stocks={stocks} onCreated={load} messageApi={messageApi} />
            </Card>

            <Card
                size="small"
                title="Your alerts"
                className="qs-alert-card"
                extra={
                    <Button size="small" icon={<ReloadOutlined />} onClick={load} loading={loading}>
                        Refresh checks
                    </Button>
                }
            >
                {data.alerts.length === 0 ? (
                    <Empty description="No alerts yet." />
                ) : (
                    <>
                        <div className="qs-alert-filters">
                            <Input.Search
                                allowClear
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Search symbol, type or message"
                                aria-label="Search alerts"
                            />
                            <Select
                                aria-label="Filter alerts by status"
                                value={statusFilter}
                                onChange={setStatusFilter}
                                options={[
                                    { value: 'all', label: 'All statuses' },
                                    { value: 'triggered', label: 'Triggered now' },
                                    { value: 'ok', label: 'Not triggered' },
                                    { value: 'unavailable', label: 'Cannot be checked' },
                                    { value: 'paused', label: 'Paused' },
                                ]}
                            />
                            <Select
                                aria-label="Filter alerts by category"
                                value={categoryFilter}
                                onChange={setCategoryFilter}
                                options={[
                                    { value: 'all', label: 'All categories' },
                                    { value: 'stock', label: 'Stock-specific' },
                                    { value: 'portfolio', label: 'Portfolio' },
                                ]}
                            />
                        </div>
                        <Table
                            rowKey="id"
                            columns={columns}
                            dataSource={visibleAlerts}
                            pagination={{ pageSize: 8, showSizeChanger: false }}
                            loading={loading}
                            scroll={{ x: 900 }}
                            locale={{ emptyText: 'No alerts match these filters.' }}
                        />
                    </>
                )}
            </Card>
            <Card size="small" title="Alert history" className="qs-alert-history">
                <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Historical trigger events are not available from the current backend API."
                />
            </Card>
        </div>
    );
}