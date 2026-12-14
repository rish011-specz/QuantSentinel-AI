// src/pages/Portfolio.jsx
// Portfolio page: Overview, Allocation, Performance, Risk, Goals, Alerts and Transactions tabs.
// All numbers come from the backend. Nothing here is sample data.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Descriptions,
    Empty,
    Input,
    Modal,
    Row,
    Select,
    Skeleton,
    Space,
    Table,
    Tabs,
    Tag,
    Tooltip,
    Typography,
    message,
} from 'antd';
import { FundOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { fetchHoldings } from '../services/portfolioApi';
import AddInvestmentModal from '../components/portfolio/AddInvestmentModal';
import UpdatePriceModal from '../components/portfolio/UpdatePriceModal';
import TransactionHistory from '../components/portfolio/TransactionHistory';
import EditHoldingModal from '../components/portfolio/EditHoldingModal';
import RemoveHoldingModal from '../components/portfolio/RemoveHoldingModal';
import AllocationPanel from '../components/portfolio/AllocationPanel';
import PerformancePanel from '../components/portfolio/PerformancePanel';
import RiskPanel from '../components/portfolio/RiskPanel';
import GoalsPanel from '../components/portfolio/GoalsPanel';
import AlertsPanel from '../components/portfolio/AlertsPanel';
import PortfolioValuePanel from '../features/marketdata/PortfolioValuePanel'; // NEW
import useAnalytics from '../features/marketdata/useAnalytics'; // NEW
import { refreshPrices } from '../features/marketdata/dataApi'; // NEW
import './portfolio.css';

const { Title, Text } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

function formatInr(value) {
    if (value === null || value === undefined) return '—';
    const sign = value < 0 ? '-' : '';
    return `${sign}₹${Math.abs(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatSignedInr(value) {
    if (value === null || value === undefined) return '—';
    return value > 0 ? `+${formatInr(value)}` : formatInr(value);
}

function formatPercent(value) {
    if (value === null || value === undefined) return '—';
    const sign = value > 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
}

function formatQuantity(value) {
    return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 6 });
}

function pnlColor(value) {
    if (value === null || value === undefined || value === 0) return undefined;
    return value > 0 ? GREEN : RED;
}

function byNumber(key) {
    return (a, b) => {
        const x = a[key] ?? Number.NEGATIVE_INFINITY;
        const y = b[key] ?? Number.NEGATIVE_INFINITY;
        if (x === y) return 0;
        return x < y ? -1 : 1;
    };
}

function KpiCard({ title, value, color, caption }) {
    return (
        <Card size="small" className="qs-portfolio-kpi" style={{ height: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {title}
            </Text>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color }}>{value}</div>
            {caption ? (
                <Text type="secondary" style={{ fontSize: 12 }}>
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

export default function Portfolio({ onNavigate }) {
    const [holdings, setHoldings] = useState([]);
    const [summary, setSummary] = useState({ holdingsCount: 0, totalRealizedPnl: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [addOpen, setAddOpen] = useState(false);
    const [priceTarget, setPriceTarget] = useState(null);
    const [editTarget, setEditTarget] = useState(null);
    const [removeTarget, setRemoveTarget] = useState(null);
    const [detailsTarget, setDetailsTarget] = useState(null);
    const [holdingSearch, setHoldingSearch] = useState('');
    const [sectorFilter, setSectorFilter] = useState('all');
    const [priceFilter, setPriceFilter] = useState('all');
    const [dataVersion, setDataVersion] = useState(0);
    const [refreshingPrices, setRefreshingPrices] = useState(false); // NEW
    const analytics = useAnalytics(dataVersion); // NEW

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchHoldings();
            setHoldings(data.holdings);
            setSummary(data.summary);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const totals = useMemo(() => {
        const priced = holdings.filter(
            (holding) => holding.currentValue !== null && holding.currentValue !== undefined,
        );
        const invested = holdings.reduce((sum, h) => sum + h.investedValue, 0);
        const investedOfPriced = priced.reduce((sum, h) => sum + h.investedValue, 0);
        const currentValue = priced.reduce((sum, h) => sum + h.currentValue, 0);
        const unrealized = priced.reduce((sum, h) => sum + h.unrealizedPnl, 0);
        const hasPrices = priced.length > 0;

        return {
            invested: round2(invested),
            unpricedCount: holdings.length - priced.length,
            currentValue: hasPrices ? round2(currentValue) : null,
            unrealized: hasPrices ? round2(unrealized) : null,
            unrealizedPercent:
                hasPrices && investedOfPriced > 0 ? (unrealized / investedOfPriced) * 100 : null,
        };
    }, [holdings]);

    const sectors = useMemo(
        () => [...new Set(holdings.map((holding) => holding.sector || 'Unclassified'))].sort(),
        [holdings],
    );

    const filteredHoldings = useMemo(() => {
        const query = holdingSearch.trim().toLowerCase();
        return holdings.filter((holding) => {
            const matchesSearch =
                !query ||
                [holding.symbol, holding.companyName, holding.sector, holding.exchange]
                    .some((value) => String(value ?? '').toLowerCase().includes(query));
            const matchesSector =
                sectorFilter === 'all' || (holding.sector || 'Unclassified') === sectorFilter;
            const isPriced = holding.currentPrice !== null && holding.currentPrice !== undefined;
            const matchesPrice =
                priceFilter === 'all' ||
                (priceFilter === 'priced' && isPriced) ||
                (priceFilter === 'unpriced' && !isPriced);
            return matchesSearch && matchesSector && matchesPrice;
        });
    }, [holdings, holdingSearch, sectorFilter, priceFilter]);

    const realized = summary.totalRealizedPnl;
    let overallPnl = null;
    if (holdings.length === 0) {
        overallPnl = realized;
    } else if (totals.unrealized !== null) {
        overallPnl = round2(realized + totals.unrealized);
    }

    const isEmpty = holdings.length === 0 && realized === 0;

    // NEW: last session P&L from end-of-day closes
    const session = analytics.data?.lastSession;
    let sessionValue = 'Not available';
    let sessionCaption = analytics.data?.series?.reason ?? analytics.error ?? 'Needs price history for your holdings.';
    if (analytics.loading && !analytics.data) {
        sessionValue = 'Loading…';
        sessionCaption = 'Fetching price history';
    } else if (session) {
        sessionValue = formatSignedInr(session.pnl);
        sessionCaption = `${session.pnlPercent > 0 ? '+' : ''}${session.pnlPercent}% on ${dayjs(session.date).format('DD MMM')}`;
    }

    const handleAddInvestment = () => {
        setAddOpen(true);
    };

    // Reloads the Overview and tells the other tabs to reload too.
    const refreshAll = () => {
        load();
        setDataVersion((version) => version + 1);
    };

    // NEW: sets holding prices to the latest end-of-day close
    const handleRefreshPrices = async () => {
        setRefreshingPrices(true);
        try {
            const result = await refreshPrices();
            message.success(`Updated ${result.updated.length} price(s) to the last close.`);
            if (result.skipped.length > 0) {
                message.warning(result.skipped.map((item) => `${item.symbol}: ${item.reason}`).join(' | '), 8);
            }
            refreshAll();
        } catch (err) {
            message.error(err.message);
        } finally {
            setRefreshingPrices(false);
        }
    };

    const handleSaved = () => {
        setAddOpen(false);
        refreshAll();
    };

    const handlePriceSaved = () => {
        setPriceTarget(null);
        refreshAll();
    };

    const handleEditSaved = () => {
        setEditTarget(null);
        refreshAll();
    };

    const handleRemoved = () => {
        setRemoveTarget(null);
        refreshAll();
    };

    const columns = [
        {
            title: 'Company',
            key: 'company',
            sorter: (a, b) => String(a.companyName ?? '').localeCompare(String(b.companyName ?? '')),
            render: (_, row) => (
                <div>
                    <div style={{ fontWeight: 600 }}>{row.companyName}</div>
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
            sorter: byNumber('quantity'),
            render: (value) => formatQuantity(value),
        },
        {
            title: 'Avg Price',
            dataIndex: 'avgPrice',
            align: 'right',
            sorter: byNumber('avgPrice'),
            render: (value) => formatInr(value),
        },
        {
            title: 'Current Price',
            key: 'currentPrice',
            align: 'right',
            sorter: byNumber('currentPrice'),
            render: (_, row) => {
                if (row.currentPrice === null) {
                    return (
                        <Tooltip title="No current price yet. Use Refresh prices or Update price.">
                            <Tag>No price</Tag>
                        </Tooltip>
                    );
                }
                const updated = row.priceUpdatedAt
                    ? dayjs(row.priceUpdatedAt).format('DD MMM YYYY, HH:mm')
                    : 'unknown time';
                return (
                    <div>
                        <div>{formatInr(row.currentPrice)}</div>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                            {row.priceSource} · {updated}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: 'Sector',
            key: 'sector',
            sorter: (a, b) => String(a.sector ?? '').localeCompare(String(b.sector ?? '')),
            render: (_, row) => row.sector || 'Unclassified',
        },
        {
            title: 'Invested',
            dataIndex: 'investedValue',
            align: 'right',
            sorter: byNumber('investedValue'),
            render: (value) => formatInr(value),
        },
        {
            title: 'Current Value',
            dataIndex: 'currentValue',
            align: 'right',
            sorter: byNumber('currentValue'),
            render: (value) => formatInr(value),
        },
        {
            title: 'P&L',
            dataIndex: 'unrealizedPnl',
            align: 'right',
            sorter: byNumber('unrealizedPnl'),
            render: (value) => <span style={{ color: pnlColor(value) }}>{formatSignedInr(value)}</span>,
        },
        {
            title: 'Return',
            dataIndex: 'returnPercent',
            align: 'right',
            sorter: byNumber('returnPercent'),
            render: (value) => <span style={{ color: pnlColor(value) }}>{formatPercent(value)}</span>,
        },
        {
            title: 'Actions',
            key: 'actions',
            align: 'right',
            render: (_, row) => (
                <Space size={4}>
                    <Button
                        size="small"
                        aria-label={`View details for ${row.symbol}`}
                        onClick={() => setDetailsTarget(row)}
                    >
                        Details
                    </Button>
                    <Button size="small" onClick={() => setPriceTarget(row)}>
                        Update price
                    </Button>
                    <Button size="small" onClick={() => setEditTarget(row)}>
                        Edit
                    </Button>
                    <Button size="small" danger onClick={() => setRemoveTarget(row)}>
                        Remove
                    </Button>
                </Space>
            ),
        },
    ];

    const overviewContent = error ? (
        <Alert
            type="error"
            showIcon
            message="Could not load your portfolio"
            description={error}
            action={
                <Button size="small" onClick={load}>
                    Retry
                </Button>
            }
        />
    ) : loading ? (
        <Card>
            <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
    ) : isEmpty ? (
        <Card>
            <Empty
                image={<FundOutlined style={{ fontSize: 56, color: '#1677ff' }} />}
                description={
                    <span>
                        Your portfolio is empty.
                        <br />
                        Record your first investment to see your holdings and profit and loss here.
                    </span>
                }
            >
                <Button type="primary" icon={<PlusOutlined />} onClick={handleAddInvestment}>
                    Add Investment
                </Button>
            </Empty>
        </Card>
    ) : (
        <>
            {totals.unpricedCount > 0 ? (
                <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message={`${totals.unpricedCount} of ${holdings.length} holdings have no current price yet`}
                    description="Press Refresh prices (last close) at the top, or use Update price on a holding to type one in."
                />
            ) : null}

            <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard title="Total Invested" value={formatInr(totals.invested)} />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title={totals.unpricedCount > 0 ? 'Priced Holdings Value' : 'Current Value'}
                        value={formatInr(totals.currentValue)}
                        caption={
                            totals.currentValue === null
                                ? 'No prices yet'
                                : totals.unpricedCount > 0
                                  ? `Excludes ${totals.unpricedCount} unpriced holding${totals.unpricedCount === 1 ? '' : 's'}`
                                  : 'All holdings priced'
                        }
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Unrealized P&L"
                        value={formatSignedInr(totals.unrealized)}
                        color={pnlColor(totals.unrealized)}
                        caption={
                            totals.unrealizedPercent === null
                                ? undefined
                                : `${formatPercent(totals.unrealizedPercent)} on priced holdings`
                        }
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Realized P&L"
                        value={formatSignedInr(realized)}
                        color={pnlColor(realized)}
                        caption="From completed sales"
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard title="Number of Holdings" value={String(holdings.length)} />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Overall Profit / Loss"
                        value={formatSignedInr(overallPnl)}
                        color={pnlColor(overallPnl)}
                        caption={
                            totals.unpricedCount > 0 && totals.unrealized !== null
                                ? 'Excludes holdings without a price'
                                : 'Realized + unrealized'
                        }
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Daily performance"
                        value={sessionValue}
                        color={session ? pnlColor(session.pnl) : 'var(--text-muted)'}
                        caption={sessionCaption}
                    />
                </Col>
                <Col xs={24} sm={12} xl={6}>
                    <KpiCard
                        title="Available Cash"
                        value="Not available"
                        color="var(--text-muted)"
                        caption="Cash is not tracked yet"
                    />
                </Col>
            </Row>

            <Card
                title={
                    <div className="qs-portfolio-holdings-title">
                        <span>Holdings</span>
                        <Text type="secondary">
                            {filteredHoldings.length} of {holdings.length}
                        </Text>
                    </div>
                }
                className="qs-portfolio-holdings-card"
                style={{ marginTop: 16 }}
            >
                {holdings.length === 0 ? (
                    <Empty description="You have sold all your shares. Your history is kept in your transactions." />
                ) : (
                    <>
                        <div className="qs-portfolio-toolbar">
                            <Input
                                aria-label="Search holdings"
                                allowClear
                                prefix={<SearchOutlined />}
                                placeholder="Search company, symbol or sector"
                                value={holdingSearch}
                                onChange={(event) => setHoldingSearch(event.target.value)}
                            />
                            <Select
                                aria-label="Filter by sector"
                                value={sectorFilter}
                                onChange={setSectorFilter}
                                options={[
                                    { value: 'all', label: 'All sectors' },
                                    ...sectors.map((sector) => ({ value: sector, label: sector })),
                                ]}
                            />
                            <Select
                                aria-label="Filter by price availability"
                                value={priceFilter}
                                onChange={setPriceFilter}
                                options={[
                                    { value: 'all', label: 'All price states' },
                                    { value: 'priced', label: 'Priced' },
                                    { value: 'unpriced', label: 'Unpriced' },
                                ]}
                            />
                        </div>
                        {filteredHoldings.length > 0 ? (
                            <Table
                                rowKey="stockId"
                                columns={columns}
                                dataSource={filteredHoldings}
                                pagination={false}
                                scroll={{ x: 1350 }}
                            />
                        ) : (
                            <Empty
                                description="No holdings match these filters."
                                image={Empty.PRESENTED_IMAGE_SIMPLE}
                            >
                                <Button
                                    onClick={() => {
                                        setHoldingSearch('');
                                        setSectorFilter('all');
                                        setPriceFilter('all');
                                    }}
                                >
                                    Reset filters
                                </Button>
                            </Empty>
                        )}
                    </>
                )}
            </Card>
        </>
    );

    // Shows the error or loading state, or the tab's content once holdings are loaded.
    const holdingsTab = (content) =>
        error ? (
            <Alert
                type="error"
                showIcon
                message="Could not load your portfolio"
                description={error}
                action={
                    <Button size="small" onClick={load}>
                        Retry
                    </Button>
                }
            />
        ) : loading ? (
            <Card>
                <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
        ) : (
            content
        );

    return (
        <div className="qs-content qs-portfolio-page">
            <div className="qs-portfolio-header">
                <div>
                    <Title level={3} style={{ margin: 0 }}>
                        Portfolio
                    </Title>
                    <Text type="secondary">Your holdings, calculated from your recorded transactions.</Text>
                </div>
                <Space wrap>
                    <Tooltip title="Sets each NSE holding's price to its latest end-of-day close. The first run can take up to a minute.">
                        <Button onClick={handleRefreshPrices} loading={refreshingPrices}>
                            Refresh prices (last close)
                        </Button>
                    </Tooltip>
                    <Button icon={<ReloadOutlined />} onClick={refreshAll} loading={loading}>
                        Refresh
                    </Button>
                    <Button type="primary" icon={<PlusOutlined />} onClick={handleAddInvestment}>
                        Add Investment
                    </Button>
                </Space>
            </div>

            <Tabs
                defaultActiveKey="overview"
                items={[
                    { key: 'overview', label: 'Overview', children: overviewContent },
                    {
                        key: 'allocation',
                        label: 'Allocation',
                        children: holdingsTab(<AllocationPanel holdings={holdings} />),
                    },
                    {
                        key: 'performance',
                        label: 'Performance',
                        children: (
                            <>
                                <PortfolioValuePanel analytics={analytics} />
                                <PerformancePanel refreshKey={dataVersion} onAddInvestment={handleAddInvestment} />
                            </>
                        ),
                    },
                    {
                        key: 'risk',
                        label: 'Risk',
                        children: holdingsTab(<RiskPanel holdings={holdings} analytics={analytics} />),
                    },
                    {
                        key: 'goals',
                        label: 'Goals',
                        children: <GoalsPanel refreshKey={dataVersion} />,
                    },
                    {
                        key: 'alerts',
                        label: 'Alerts',
                        children: <AlertsPanel refreshKey={dataVersion} />,
                    },
                    {
                        key: 'transactions',
                        label: 'Transactions',
                        children: (
                            <TransactionHistory
                                refreshKey={dataVersion}
                                onAddInvestment={handleAddInvestment}
                            />
                        ),
                    },
                ]}
            />

            <AddInvestmentModal
                open={addOpen}
                onClose={() => setAddOpen(false)}
                onSaved={handleSaved}
            />

            {priceTarget ? (
                <UpdatePriceModal
                    holding={priceTarget}
                    onClose={() => setPriceTarget(null)}
                    onSaved={handlePriceSaved}
                />
            ) : null}

            {editTarget ? (
                <EditHoldingModal
                    holding={editTarget}
                    onClose={() => setEditTarget(null)}
                    onSaved={handleEditSaved}
                />
            ) : null}

            {removeTarget ? (
                <RemoveHoldingModal
                    holding={removeTarget}
                    onClose={() => setRemoveTarget(null)}
                    onRemoved={handleRemoved}
                />
            ) : null}
                {detailsTarget ? (
                    <Modal
                        open
                        title={`${detailsTarget.companyName} (${detailsTarget.symbol})`}
                        onCancel={() => setDetailsTarget(null)}
                        footer={
                            <Space>
                                <Button onClick={() => setDetailsTarget(null)}>Close</Button>
                                <Button
                                    type="primary"
                                    disabled={detailsTarget.exchange !== 'NSE'}
                                    onClick={() => {
                                        const symbol = detailsTarget.symbol;
                                        setDetailsTarget(null);
                                        onNavigate?.('stock-terminal', symbol);
                                    }}
                                >
                                    Open stock terminal
                                </Button>
                            </Space>
                        }
                    >
                        <Descriptions bordered column={{ xs: 1, sm: 2 }} size="small">
                            <Descriptions.Item label="Exchange">{detailsTarget.exchange}</Descriptions.Item>
                            <Descriptions.Item label="Sector">{detailsTarget.sector || 'Unclassified'}</Descriptions.Item>
                            <Descriptions.Item label="Quantity">{formatQuantity(detailsTarget.quantity)}</Descriptions.Item>
                            <Descriptions.Item label="Average purchase price">{formatInr(detailsTarget.avgPrice)}</Descriptions.Item>
                            <Descriptions.Item label="Current price">
                                {detailsTarget.currentPrice === null ? 'Unavailable' : formatInr(detailsTarget.currentPrice)}
                            </Descriptions.Item>
                            <Descriptions.Item label="Current value">
                                {detailsTarget.currentValue === null ? 'Unavailable' : formatInr(detailsTarget.currentValue)}
                            </Descriptions.Item>
                            <Descriptions.Item label="Invested">{formatInr(detailsTarget.investedValue)}</Descriptions.Item>
                            <Descriptions.Item label="Unrealized P&L">
                                <span style={{ color: pnlColor(detailsTarget.unrealizedPnl) }}>
                                    {formatSignedInr(detailsTarget.unrealizedPnl)}
                                </span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Return">
                                <span style={{ color: pnlColor(detailsTarget.returnPercent) }}>
                                    {formatPercent(detailsTarget.returnPercent)}
                                </span>
                            </Descriptions.Item>
                            <Descriptions.Item label="Price source">
                                {detailsTarget.priceSource || 'Unavailable'}
                            </Descriptions.Item>
                            <Descriptions.Item label="Price updated">
                                {detailsTarget.priceUpdatedAt
                                    ? dayjs(detailsTarget.priceUpdatedAt).format('DD MMM YYYY, HH:mm')
                                    : 'Unavailable'}
                            </Descriptions.Item>
                        </Descriptions>
                    </Modal>
                ) : null}
        </div>
    );
}