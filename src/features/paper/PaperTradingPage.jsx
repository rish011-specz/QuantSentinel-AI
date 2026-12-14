// src/features/paper/PaperTradingPage.jsx
// PRACTICE trading: simulated bank, simulated broker wallet and virtual money.
// Prices are real end-of-day closes. No real order is placed and no real money is involved.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert,
    AutoComplete,
    Button,
    Card,
    Col,
    Empty,
    Input,
    InputNumber,
    Popconfirm,
    Radio,
    Row,
    Segmented,
    Select,
    Skeleton,
    Space,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import dayjs from 'dayjs';
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { fetchStock } from '../marketdata/dataApi';
import EodChart from '../marketdata/EodChart';
import EducationHelpButton from '../education/EducationHelpButton';
import { getAccount, getOrders, placeOrder, previewOrder, reviewOrder, setupAccount, transferMoney } from './paperApi';
import './paperTrading.css';

const { Title, Text, Paragraph } = Typography;

const GREEN = 'var(--accent-green)';
const RED = 'var(--accent-red)';

const inr = (value) =>
    value === null || value === undefined
        ? '—'
        : `${value < 0 ? '-' : ''}₹${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tone = (value) => (value === null || value === undefined || value === 0 ? undefined : value > 0 ? GREEN : RED);
const percent = (value) => (value === null || value === undefined ? '—' : `${value > 0 ? '+' : ''}${value}%`);

function readLimits() {
    try {
        const saved = JSON.parse(localStorage.getItem('qs_risk_limits_v1'));
        const value = Number(saved?.maxStockPercent);
        return { maxStockPercent: Number.isFinite(value) && value > 0 && value <= 100 ? value : 25 };
    } catch {
        return { maxStockPercent: 25 };
    }
}

function Stat({ title, value, color, caption }) {
    return (
        <Card size="small" className="qs-paper-stat" style={{ height: '100%' }}>
            <Text className="qs-paper-stat-label" type="secondary">
                {title}
            </Text>
            <div className="qs-paper-stat-value" style={{ color }}>{value}</div>
            {caption ? (
                <Text className="qs-paper-stat-caption" type="secondary">
                    {caption}
                </Text>
            ) : null}
        </Card>
    );
}

const EMPTY_PREVIEW = { loading: false, error: null, data: null };
const EMPTY_REVIEW = { loading: false, error: null, text: null };

export default function PaperTradingPage({ onNavigate }) {
    const [state, setState] = useState({ loading: true, error: null, data: null });
    const [orders, setOrders] = useState([]);
    const [startAmount, setStartAmount] = useState(500000);
    const [transferAmount, setTransferAmount] = useState(200000);
    const [ticket, setTicket] = useState({ symbol: '', side: 'BUY', quantity: null, stopPrice: null });
    const [preview, setPreview] = useState(EMPTY_PREVIEW);
    const [review, setReview] = useState(EMPTY_REVIEW);
    const [language, setLanguage] = useState('english');
    const [historySearch, setHistorySearch] = useState('');
    const [historySide, setHistorySide] = useState('all');
    const [busy, setBusy] = useState(false);
    const [marketContext, setMarketContext] = useState({ loading: false, error: null, data: null });
    const [marketRange, setMarketRange] = useState('1M');

    const load = useCallback(async () => {
        setState((previous) => ({ ...previous, loading: true, error: null }));
        try {
            const [account, orderData] = await Promise.all([getAccount(), getOrders()]);
            setState({ loading: false, error: null, data: account });
            setOrders(orderData.orders);
            if (account.setup && account.account?.startingTotal !== null && account.account?.startingTotal !== undefined) {
                setStartAmount(account.account.startingTotal);
            }
        } catch (err) {
            setState({ loading: false, error: err.message, data: null });
            setOrders([]);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    useEffect(() => {
        const symbol = ticket.symbol.trim().toUpperCase();
        if (!/^[A-Z0-9&-]{1,20}$/.test(symbol)) {
            setMarketContext({ loading: false, error: null, data: null });
            return undefined;
        }
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            setMarketContext({ loading: true, error: null, data: null });
            fetchStock(symbol, 'ALL', { signal: controller.signal })
                .then((data) => setMarketContext({ loading: false, error: null, data }))
                .catch((error) => {
                    if (error.name !== 'AbortError') setMarketContext({ loading: false, error: error.message, data: null });
                });
        }, 350);
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [ticket.symbol]);

    const updateTicket = (patch) => {
        setTicket((previous) => ({ ...previous, ...patch }));
        setPreview(EMPTY_PREVIEW);
        setReview(EMPTY_REVIEW);
    };

    const savedSymbols = useMemo(() => {
        const symbols = [...(state.data?.holdings ?? []), ...orders];
        return [...new Set(symbols.map((item) => item.symbol).filter(Boolean))]
            .sort()
            .map((symbol) => ({ value: symbol, label: `${symbol} · saved practice symbol` }));
    }, [state.data, orders]);

    const payload = () => ({
        symbol: ticket.symbol,
        side: ticket.side,
        quantity: ticket.quantity,
        stopPrice: ticket.stopPrice,
        limits: readLimits(),
    });

    const ticketReady = () => {
        if (!ticket.symbol.trim() || !ticket.quantity) {
            message.warning('Enter a stock symbol and a quantity first.');
            return false;
        }
        return true;
    };

    const handleSetup = async () => {
        setBusy(true);
        try {
            await setupAccount(startAmount);
            message.success('Practice account created.');
            setPreview(EMPTY_PREVIEW);
            setReview(EMPTY_REVIEW);
            await load();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleTransfer = async (direction) => {
        setBusy(true);
        try {
            await transferMoney(direction, transferAmount);
            message.success('Practice money moved.');
            await load();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleCheck = async () => {
        if (!ticketReady()) return;
        setPreview({ loading: true, error: null, data: null });
        setReview(EMPTY_REVIEW);
        try {
            const result = await previewOrder(payload());
            setPreview({ loading: false, error: null, data: result.preview });
        } catch (err) {
            setPreview({ loading: false, error: err.message, data: null });
        }
    };

    const handlePlace = async () => {
        setBusy(true);
        try {
            const result = await placeOrder(payload());
            message.success(result.message);
            setPreview(EMPTY_PREVIEW);
            setReview(EMPTY_REVIEW);
            await load();
        } catch (err) {
            message.error(err.message);
        } finally {
            setBusy(false);
        }
    };

    const handleReview = async () => {
        if (!ticketReady()) return;
        setReview({ loading: true, error: null, text: null });
        try {
            const result = await reviewOrder({ ...payload(), language });
            setPreview({ loading: false, error: null, data: result.preview });
            setReview({ loading: false, error: null, text: result.review });
        } catch (err) {
            setReview({ loading: false, error: err.message, text: null });
        }
    };

    const holdingColumns = [
        { title: 'Stock', dataIndex: 'symbol', render: (value) => <Text strong>{value}</Text> },
        { title: 'Qty', dataIndex: 'quantity', align: 'right' },
        { title: 'Avg price', dataIndex: 'avgPrice', align: 'right', render: inr },
        {
            title: 'Last close',
            dataIndex: 'close',
            align: 'right',
            render: (value, row) =>
                value === null ? '—' : (
                    <div>
                        {inr(value)}
                        <div>
                            <Text type="secondary" style={{ fontSize: 11 }}>
                                {row.priceDate ? dayjs(row.priceDate).format('DD MMM') : ''}
                            </Text>
                        </div>
                    </div>
                ),
        },
        { title: 'Value', dataIndex: 'value', align: 'right', render: inr },
        {
            title: 'P&L',
            dataIndex: 'pnl',
            align: 'right',
            render: (value) => <span style={{ color: tone(value) }}>{inr(value)}</span>,
        },
        {
            title: 'Return',
            dataIndex: 'returnPercent',
            align: 'right',
            render: (value) => <span style={{ color: tone(value) }}>{percent(value)}</span>,
        },
        {
            title: '',
            key: 'sell',
            render: (_, row) => (
                <Button size="small" onClick={() => updateTicket({ symbol: row.symbol, side: 'SELL', quantity: row.quantity })}>
                    Sell
                </Button>
            ),
        },
    ];

    const orderColumns = [
        {
            title: 'Executed',
            dataIndex: 'createdAt',
            sorter: (a, b) => dayjs(a.createdAt).valueOf() - dayjs(b.createdAt).valueOf(),
            render: (value) => value ? dayjs(value).format('DD MMM YYYY, HH:mm') : '—',
        },
        { title: 'Status', key: 'status', render: () => <Tag color="blue">Executed</Tag> },
        {
            title: 'Side',
            dataIndex: 'side',
            sorter: (a, b) => String(a.side).localeCompare(String(b.side)),
            render: (value) => <Tag color={value === 'BUY' ? 'green' : 'red'}>{value}</Tag>,
        },
        { title: 'Stock', dataIndex: 'symbol', sorter: (a, b) => String(a.symbol).localeCompare(String(b.symbol)) },
        { title: 'Qty', dataIndex: 'quantity', align: 'right', sorter: (a, b) => a.quantity - b.quantity },
        { title: 'Price (close)', dataIndex: 'price', align: 'right', sorter: (a, b) => a.price - b.price, render: inr },
        { title: 'Charges', dataIndex: 'charges', align: 'right', render: inr },
        { title: 'Price date', dataIndex: 'priceDate', render: (value) => value ? dayjs(value).format('DD MMM YYYY') : '—' },
    ];

    const data = state.data;
    const pv = preview.data;

    let body;
    if (state.error) {
        body = (
            <Alert type="error" showIcon message="Could not load the practice account" description={state.error} action={<Button size="small" onClick={load}>Retry</Button>} />
        );
    } else if (state.loading) {
        body = (
            <Card>
                <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
        );
    } else if (!data.setup) {
        body = (
            <Card title="Create your practice account">
                <Paragraph>
                    This creates a simulated bank balance. You then move money to a simulated broker wallet and place practice
                    orders at real end-of-day prices. Nothing here is real money.
                </Paragraph>
                <Space wrap>
                    <InputNumber
                        value={startAmount}
                        onChange={setStartAmount}
                        min={1000}
                        max={100000000}
                        step={50000}
                        prefix="₹"
                        style={{ width: 200 }}
                    />
                    <Button type="primary" onClick={handleSetup} loading={busy}>
                        Create practice account
                    </Button>
                </Space>
            </Card>
        );
    } else {
        const { account, holdings, totals } = data;
        const query = historySearch.trim().toLowerCase();
        const filteredOrders = orders.filter((order) => {
            const searchableValues = [
                order.symbol,
                order.side,
                order.createdAt,
                order.priceDate,
                order.createdAt ? dayjs(order.createdAt).format('DD MMM YYYY') : '',
                order.priceDate ? dayjs(order.priceDate).format('DD MMM YYYY') : '',
            ];
            const matchesSearch =
                !query || searchableValues.some((value) => String(value ?? '').toLowerCase().includes(query));
            const matchesSide = historySide === 'all' || order.side === historySide;
            return matchesSearch && matchesSide;
        });
        const hasPositionCostBasis = holdings.every(
            (holding) =>
                holding.quantity !== null &&
                holding.quantity !== undefined &&
                holding.avgPrice !== null &&
                holding.avgPrice !== undefined &&
                Number.isFinite(Number(holding.quantity)) &&
                Number.isFinite(Number(holding.avgPrice)),
        );
        const positionCostBasis = hasPositionCostBasis
            ? holdings.reduce((sum, holding) => sum + Number(holding.quantity) * Number(holding.avgPrice), 0)
            : null;
        body = (
            <>
                <Row gutter={[12, 12]} className="qs-paper-account-stats">
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Practice bank" value={inr(account.bankBalance)} caption="Simulated balance" />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Available funds" value={inr(account.brokerCash)} caption="Broker wallet · simulated" />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat
                            title="Position cost basis"
                            value={inr(positionCostBasis)}
                            caption={hasPositionCostBasis ? 'Quantity × average entry price' : 'Unavailable for one or more positions'}
                        />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Total simulated value" value={inr(totals.totalValue)} caption={totals.totalValue === null ? 'Unavailable while a holding is unpriced' : 'Bank + wallet + positions'} />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Simulated P&L" value={inr(totals.pnl)} color={tone(totals.pnl)} caption={percent(totals.pnlPercent)} />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Realized profit" value={inr(totals.realizedPnl)} color={tone(totals.realizedPnl)} caption="From sales" />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Open positions" value={String(holdings.length)} caption="Current simulated holdings" />
                    </Col>
                    <Col xs={12} sm={8} xl={6}>
                        <Stat title="Executions loaded" value={String(orders.length)} caption="History API returns up to 100" />
                    </Col>
                </Row>

                <Row gutter={[16, 16]} className="qs-paper-trading-grid">
                    <Col xs={24} xl={10}>
                        <Card size="small" title="Move practice money" className="qs-paper-section-card">
                            <Space wrap>
                                <InputNumber aria-label="Transfer amount" value={transferAmount} onChange={setTransferAmount} min={1} step={10000} prefix="₹" style={{ width: 170 }} />
                                <Button onClick={() => handleTransfer('toBroker')} loading={busy}>
                                    Bank to broker
                                </Button>
                                <Button onClick={() => handleTransfer('toBank')} loading={busy}>
                                    Broker to bank
                                </Button>
                            </Space>
                        </Card>

                        <Card size="small" title="Order ticket (practice)" className="qs-paper-section-card">
                            <Space direction="vertical" style={{ width: '100%' }} size={12}>
                                <Radio.Group
                                    optionType="button"
                                    buttonStyle="solid"
                                    value={ticket.side}
                                    onChange={(event) => updateTicket({ side: event.target.value })}
                                    options={[
                                        { label: 'Buy', value: 'BUY' },
                                        { label: 'Sell', value: 'SELL' },
                                    ]}
                                />
                                <AutoComplete
                                    aria-label="Search or enter an NSE symbol"
                                    options={savedSymbols}
                                    filterOption={(input, option) =>
                                        String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                                    }
                                    value={ticket.symbol}
                                    onChange={(value) => updateTicket({ symbol: value.toUpperCase() })}
                                >
                                    <Input
                                        aria-label="Search or enter an NSE symbol"
                                        prefix={<SearchOutlined />}
                                        placeholder="Search saved symbols or enter an NSE symbol"
                                    />
                                </AutoComplete>
                                <Text type="secondary" className="qs-paper-field-hint">
                                    Saved practice symbols are suggestions; any NSE symbol can be entered and is validated by the order preview.
                                </Text>
                                <Alert
                                    type="info"
                                    showIcon
                                    message="Execution type: immediate practice fill at the latest available EOD close"
                                    description="Limit orders and exchange stop-loss orders are not supported. The optional stop-price input is only a simulator risk check; it does not place an exit order."
                                />
                                <InputNumber
                                    placeholder="Quantity (whole shares)"
                                    value={ticket.quantity}
                                    onChange={(value) => updateTicket({ quantity: value })}
                                    min={1}
                                    precision={0}
                                    style={{ width: '100%' }}
                                />
                                {ticket.side === 'BUY' ? (
                                    <InputNumber
                                        placeholder="Risk-check stop price (optional)"
                                        value={ticket.stopPrice}
                                        onChange={(value) => updateTicket({ stopPrice: value })}
                                        min={0}
                                        prefix="₹"
                                        style={{ width: '100%' }}
                                    />
                                ) : null}
                                <Space wrap>
                                    <Button type="primary" onClick={handleCheck} loading={preview.loading}>
                                        Check order
                                    </Button>
                                    <Button onClick={handleReview} loading={review.loading}>
                                        Ask Quanty to review
                                    </Button>
                                    <Segmented
                                        value={language}
                                        onChange={setLanguage}
                                        options={[
                                            { label: 'English', value: 'english' },
                                            { label: 'Hinglish', value: 'hinglish' },
                                            { label: 'हिंदी', value: 'hindi' },
                                        ]}
                                    />
                                </Space>
                            </Space>
                        </Card>

                        <Card size="small" title="Selected stock · daily market context" className="qs-paper-section-card">
                            {marketContext.loading ? (
                                <Skeleton active paragraph={{ rows: 4 }} />
                            ) : marketContext.error ? (
                                <Alert type="warning" showIcon message="Daily chart unavailable" description={marketContext.error} />
                            ) : marketContext.data ? (
                                <>
                                    <div className="qs-paper-chart-heading">
                                        <div>
                                            <Text strong>{marketContext.data.name} ({marketContext.data.symbol})</Text>
                                            <Text type="secondary">Latest close · EOD {dayjs(marketContext.data.stats.asOf).format('DD MMM YYYY')} · not live</Text>
                                        </div>
                                        <Button size="small" onClick={() => onNavigate?.('stock-terminal', marketContext.data.symbol)}>
                                            Open stock terminal
                                        </Button>
                                    </div>
                                    <EodChart
                                        candles={marketContext.data.candles}
                                        symbol={marketContext.data.symbol}
                                        range={marketRange}
                                        onRangeChange={setMarketRange}
                                    />
                                </>
                            ) : (
                                <Empty description="Enter a valid NSE symbol to view its actual daily price history." />
                            )}
                        </Card>
                    </Col>

                    <Col xs={24} xl={14}>
                        <Card size="small" title="Order check" className="qs-paper-section-card">
                            {preview.error ? (
                                <Alert type="error" showIcon message={preview.error} />
                            ) : preview.loading ? (
                                <Skeleton active paragraph={{ rows: 4 }} />
                            ) : pv ? (
                                <>
                                    <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
                                        <Col xs={12} md={6}>
                                            <Stat title={`${pv.symbol} last close`} value={inr(pv.price)} caption={`${pv.name ?? ''} · EOD ${dayjs(pv.priceDate).format('DD MMM YYYY')}`} />
                                        </Col>
                                        <Col xs={12} md={6}>
                                            <Stat title="Order value" value={inr(pv.value)} caption={`Charges ${inr(pv.charges)} (0.1% demo)`} />
                                        </Col>
                                        <Col xs={12} md={6}>
                                            <Stat title={pv.side === 'BUY' ? 'Total cost' : 'Money received'} value={pv.canPlace ? inr(pv.total) : '—'} caption={pv.canPlace ? undefined : 'Order is blocked'} />
                                        </Col>
                                        <Col xs={12} md={6}>
                                            <Stat title="Wallet after" value={pv.canPlace ? inr(pv.after.cash) : '—'} caption={pv.canPlace ? `${pv.symbol}: ${pv.after.positionPercent}% of account` : 'Order is blocked'} />
                                        </Col>
                                    </Row>
                                    {pv.blocked.map((text) => (
                                        <Alert key={text} type="error" showIcon style={{ marginBottom: 8 }} message={`Blocked: ${text}`} />
                                    ))}
                                    {pv.side === 'SELL' && pv.blocked.some((text) => text.includes('hold only 0')) ? (
                                        <Alert type="info" showIcon style={{ marginBottom: 8 }} message="Tip: you have not bought this stock yet. Switch to Buy, place a practice order, then come back to sell." />
                                    ) : null}
                                    {pv.warnings.map((text) => (
                                        <Alert key={text} type="warning" showIcon style={{ marginBottom: 8 }} message={text} />
                                    ))}
                                    {pv.info.map((text) => (
                                        <Alert key={text} type="info" showIcon style={{ marginBottom: 8 }} message={text} />
                                    ))}
                                    <Popconfirm
                                        title="Place this practice order?"
                                        description={pv.warnings.length > 0 ? 'There are warnings above. Place it anyway?' : 'Simulated money only.'}
                                        okText="Place order"
                                        onConfirm={handlePlace}
                                        disabled={!pv.canPlace}
                                    >
                                        <Button type="primary" disabled={!pv.canPlace} loading={busy}>
                                            Place practice order
                                        </Button>
                                    </Popconfirm>
                                </>
                            ) : (
                                <Empty description="Fill the ticket and press Check order. You will see the price, the cost and any warnings before anything happens." />
                            )}
                        </Card>

                        {review.error || review.loading || review.text ? (
                            <Card size="small" title="Quanty's review (practice)" style={{ marginBottom: 16 }}>
                                {review.error ? (
                                    <Alert type="error" showIcon message={review.error} />
                                ) : review.loading ? (
                                    <Skeleton active paragraph={{ rows: 6 }} />
                                ) : (
                                    <>
                                        <div style={{ whiteSpace: 'pre-wrap' }}>{review.text}</div>
                                        <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                                            An AI explanation of the numbers above for a practice account. It can make mistakes and is not investment advice.
                                        </Text>
                                    </>
                                )}
                            </Card>
                        ) : null}
                    </Col>
                </Row>

                <Row gutter={[16, 16]} className="qs-paper-positions-grid">
                    <Col xs={24} xl={16}>
                        <Card size="small" title="Open positions" className="qs-paper-section-card">
                            {holdings.length === 0 ? (
                                <Empty description="No open positions in this practice account." />
                            ) : (
                                <Table rowKey="symbol" size="small" columns={holdingColumns} dataSource={holdings} pagination={false} scroll={{ x: 800 }} />
                            )}
                        </Card>
                    </Col>
                    <Col xs={24} xl={8}>
                        <Card size="small" title="Pending orders" className="qs-paper-section-card qs-paper-pending-card">
                            <Alert
                                type="info"
                                showIcon
                                message="Pending orders are not supported"
                                description="The simulator executes a confirmed practice order immediately at the available end-of-day close."
                            />
                        </Card>
                    </Col>
                </Row>

                <Card size="small" title="Executed trades" className="qs-paper-section-card">
                    <Row gutter={[12, 12]}>
                        <Col xs={12} md={8}>
                            <Stat title="Buy executions loaded" value={String(orders.filter((order) => order.side === 'BUY').length)} caption="From returned order history" />
                        </Col>
                        <Col xs={12} md={8}>
                            <Stat title="Sell executions loaded" value={String(orders.filter((order) => order.side === 'SELL').length)} caption="From returned order history" />
                        </Col>
                        <Col xs={24} md={8}>
                            <Stat
                                title="Most recent execution"
                                value={orders[0]?.createdAt ? dayjs(orders[0].createdAt).format('DD MMM YYYY') : 'No executions'}
                                caption="Based on returned order history"
                            />
                        </Col>
                    </Row>
                </Card>

                <Card
                    size="small"
                    title="Transaction history"
                    className="qs-paper-section-card"
                    extra={
                        <Popconfirm
                            title="Reset practice account?"
                            description={`This deletes this practice account, its positions and order history, then creates a fresh account with ${inr(account.startingTotal)}.`}
                            okText="Reset account"
                            onConfirm={handleSetup}
                        >
                            <Button size="small" danger>
                                Reset practice account
                            </Button>
                        </Popconfirm>
                    }
                >
                    <div className="qs-paper-history-toolbar">
                        <Input
                            aria-label="Search transaction history"
                            allowClear
                            prefix={<SearchOutlined />}
                            placeholder="Search symbol or date"
                            value={historySearch}
                            onChange={(event) => setHistorySearch(event.target.value)}
                        />
                        <Select
                            aria-label="Filter transaction side"
                            value={historySide}
                            onChange={setHistorySide}
                            options={[
                                { value: 'all', label: 'All sides' },
                                { value: 'BUY', label: 'Buy' },
                                { value: 'SELL', label: 'Sell' },
                            ]}
                        />
                    </div>
                    {orders.length === 0 ? (
                        <Empty description="No practice executions yet." />
                    ) : filteredOrders.length === 0 ? (
                        <Empty description="No executions match these filters." />
                    ) : (
                        <Table
                            rowKey="id"
                            size="small"
                            columns={orderColumns}
                            dataSource={filteredOrders}
                            pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
                            scroll={{ x: 850 }}
                        />
                    )}
                    <Text type="secondary" className="qs-paper-history-note">
                        The API returns at most the latest 100 orders; older transaction history is not available on this page.
                        All listed orders are executions, not pending orders.
                    </Text>
                </Card>
            </>
        );
    }

    return (
        <div className="qs-content fade-in qs-paper-page">
            <div className="qs-paper-header">
                <Title level={3} style={{ margin: 0 }}>
                    Paper Trading
                </Title>
                <Tag color="gold">DEMO · SIMULATED MONEY</Tag>
                <Button
                    className="qs-paper-refresh"
                    icon={<ReloadOutlined />}
                    onClick={load}
                    loading={state.loading}
                >
                    Refresh
                </Button>
                <EducationHelpButton onNavigate={onNavigate} lesson="paper-trading" label="Paper Trading guide" />
                <Button onClick={() => onNavigate?.('trading-academy')}>Trading Academy</Button>
            </div>
            <Alert
                type="warning"
                showIcon
                className="qs-paper-caveat"
                message="Practice mode: simulated bank, simulated broker and virtual money. No real order is placed."
                description="Stock prices are real end-of-day closes from Upstox's public data, and orders fill at the last close. Charges are a demo assumption of 0.1%. Connecting a real broker would need the broker's own approved login and the required regulatory steps. Educational information only, not investment advice."
            />
            {body}
        </div>
    );
}