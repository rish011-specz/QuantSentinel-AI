// src/components/portfolio/TransactionHistory.jsx
// Read-only list of every BUY and SELL, with search and a type filter.
// Data comes from the backend (GET /api/portfolio/transactions). Nothing here is sample data.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Empty,
    Input,
    Select,
    Skeleton,
    Space,
    Table,
    Tag,
    Typography,
} from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { fetchTransactions } from '../../services/portfolioApi';

const { Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';

function formatInr(value) {
    if (value === null || value === undefined) return '—';
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatQuantity(value) {
    return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 6 });
}

// BUY: you paid price x quantity plus charges. SELL: you received price x quantity minus charges.
function netAmount(row) {
    const gross = row.quantity * row.price;
    return row.type === 'BUY' ? gross + row.fees : gross - row.fees;
}

export default function TransactionHistory({ refreshKey, onAddInvestment }) {
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('ALL');

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchTransactions();
            setTransactions(data.transactions);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load, refreshKey]);

    const filtered = useMemo(() => {
        const text = search.trim().toLowerCase();
        return transactions.filter((row) => {
            if (typeFilter !== 'ALL' && row.type !== typeFilter) return false;
            if (!text) return true;
            return (
                row.symbol.toLowerCase().includes(text) ||
                row.company_name.toLowerCase().includes(text)
            );
        });
    }, [transactions, search, typeFilter]);

    if (error) {
        return (
            <Alert
                type="error"
                showIcon
                message="Could not load your transactions"
                description={error}
                action={
                    <Button size="small" onClick={load}>
                        Retry
                    </Button>
                }
            />
        );
    }

    if (loading) {
        return (
            <Card>
                <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
        );
    }

    if (transactions.length === 0) {
        return (
            <Card>
                <Empty description="No transactions yet. Record your first BUY to start your history.">
                    <Button type="primary" icon={<PlusOutlined />} onClick={onAddInvestment}>
                        Add Investment
                    </Button>
                </Empty>
            </Card>
        );
    }

    const columns = [
        {
            title: 'Date',
            dataIndex: 'trade_date',
            render: (value) => dayjs(value).format('DD MMM YYYY'),
        },
        {
            title: 'Type',
            dataIndex: 'type',
            render: (value) => <Tag color={value === 'BUY' ? GREEN : RED}>{value}</Tag>,
        },
        {
            title: 'Stock',
            key: 'stock',
            render: (_, row) => (
                <div>
                    <div style={{ fontWeight: 600 }}>{row.company_name}</div>
                    <Space size={6}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {row.symbol}
                        </Text>
                        <Tag style={{ marginInlineEnd: 0 }}>{row.exchange}</Tag>
                    </Space>
                </div>
            ),
        },
        {
            title: 'Quantity',
            dataIndex: 'quantity',
            align: 'right',
            render: (value) => formatQuantity(value),
        },
        {
            title: 'Price',
            dataIndex: 'price',
            align: 'right',
            render: (value) => formatInr(value),
        },
        {
            title: 'Charges',
            dataIndex: 'fees',
            align: 'right',
            render: (value) => formatInr(value),
        },
        {
            title: 'Net Amount',
            key: 'net',
            align: 'right',
            render: (_, row) => formatInr(netAmount(row)),
        },
        {
            title: 'Notes',
            dataIndex: 'notes',
            ellipsis: true,
            render: (value) => value || '—',
        },
    ];

    return (
        <Card>
            <Space wrap style={{ marginBottom: 16 }}>
                <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    placeholder="Search by symbol or company"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    style={{ width: 280 }}
                />
                <Select
                    value={typeFilter}
                    onChange={setTypeFilter}
                    style={{ width: 140 }}
                    options={[
                        { value: 'ALL', label: 'All types' },
                        { value: 'BUY', label: 'Buy only' },
                        { value: 'SELL', label: 'Sell only' },
                    ]}
                />
                <Text type="secondary">
                    Showing {filtered.length} of {transactions.length}
                </Text>
            </Space>

            {filtered.length === 0 ? (
                <Empty description="No transactions match your filters." />
            ) : (
                <Table
                    rowKey="id"
                    columns={columns}
                    dataSource={filtered}
                    pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
                    scroll={{ x: 900 }}
                />
            )}
        </Card>
    );
}