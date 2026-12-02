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
    InputNumber,
    Popconfirm,
    Select,
    Skeleton,
    Space,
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

const { Text } = Typography;

const STATUS = {
    triggered: { color: 'red', label: 'Triggered' },
    ok: { color: 'green', label: 'Not triggered' },
    unavailable: { color: 'default', label: 'Cannot check' },
    paused: { color: 'default', label: 'Paused' },
};

function formatThreshold(alert) {
    if (alert.unit === '%') return `${alert.threshold}%`;
    return `₹${Number(alert.threshold).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function AlertForm({ types, stocks, onCreated }) {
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
            message.success('Alert saved.');
            form.resetFields();
            onCreated();
        } catch (err) {
            message.error(err.message);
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
                    <InputNumber addonBefore={meta?.unit} style={{ width: 180 }} min={0} max={meta?.unit === '%' ? 100 : undefined} />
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
            message.error(err.message);
        }
    };

    const handleDelete = async (alert) => {
        try {
            await deleteAlert(alert.id);
            message.success('Alert deleted.');
            load();
        } catch (err) {
            message.error(err.message);
        }
    };

    if (error) {
        return (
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
        );
    }

    if (loading && !data) {
        return (
            <Card>
                <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
        );
    }

    const triggered = data.alerts.filter((alert) => alert.status === 'triggered');

    const columns = [
        {
            title: 'Alert',
            key: 'alert',
            render: (_, alert) => (
                <div>
                    {alert.symbol ? (
                        <Text strong>
                            {alert.symbol} · {alert.exchange}:{' '}
                        </Text>
                    ) : null}
                    {alert.label} <Text strong>{formatThreshold(alert)}</Text>
                </div>
            ),
        },
        {
            title: 'Status',
            dataIndex: 'status',
            render: (status) => <Tag color={STATUS[status]?.color}>{STATUS[status]?.label ?? status}</Tag>,
        },
        { title: 'Details', dataIndex: 'message' },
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
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Live price alerts are not active"
                description={data.monitoring.note}
            />

            {triggered.length > 0 ? (
                <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message={`${triggered.length} alert${triggered.length === 1 ? ' is' : 's are'} triggered right now`}
                    description="Based on your manual prices and recorded holdings."
                />
            ) : null}

            <Card size="small" title="Add an alert" style={{ marginBottom: 16 }}>
                <AlertForm types={data.types} stocks={stocks} onCreated={load} />
            </Card>

            <Card
                size="small"
                title="Your alerts"
                extra={
                    <Button size="small" icon={<ReloadOutlined />} onClick={load} loading={loading}>
                        Refresh
                    </Button>
                }
            >
                {data.alerts.length === 0 ? (
                    <Empty description="No alerts yet." />
                ) : (
                    <Table rowKey="id" columns={columns} dataSource={data.alerts} pagination={false} scroll={{ x: 800 }} />
                )}
            </Card>
        </div>
    );
}