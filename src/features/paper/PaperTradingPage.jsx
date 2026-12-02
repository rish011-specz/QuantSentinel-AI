// src/features/paper/PaperTradingPage.jsx
// PRACTICE trading: simulated bank, simulated broker wallet and virtual money.
// Prices are real end-of-day closes. No real order is placed and no real money is involved.

import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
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
    Skeleton,
    Space,
    Table,
    Tag,
    Typography,
    message,
} from 'antd';
import dayjs from 'dayjs';
import { getAccount, getOrders, placeOrder, previewOrder, reviewOrder, setupAccount, transferMoney } from './paperApi';

const { Title, Text, Paragraph } = Typography;

const GREEN = '#00c853';
const RED = '#ff3d5a';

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

const EMPTY_PREVIEW = { loading: false, error: null, data: null };
const EMPTY_REVIEW = { loading: false, error: null, text: null };

export default function PaperTradingPage() {
    const [state, setState] = useState({ loading: true, error: null, data: null });
    const [orders, setOrders] = useState([]);
    const [startAmount, setStartAmount] = useState(500000);
    const [transferAmount, setTransferAmount] = useState(200000);
    const [ticket, setTicket] = useState({ symbol: '', side: 'BUY', quantity: null, stopPrice: null });
    const [preview, setPreview] = useState(EMPTY_PREVIEW);
    const [review, setReview] = useState(EMPTY_REVIEW);
    const [language, setLanguage] = useState('english');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const [account, orderData] = await Promise.all([getAccount(), getOrders()]);
            setState({ loading: false, error: null, data: account });
            setOrders(orderData.orders);
        } catch (err) {
            setState({ loading: false, error: err.message, data: null });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const updateTicket = (patch) => {
        setTicket((previous) => ({ ...previous, ...patch }));
        setPreview(EMPTY_PREVIEW);
        setReview(EMPTY_REVIEW);
    };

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
        { title: 'When', dataIndex: 'createdAt', render: (value) => dayjs(value).format('DD MMM YYYY, HH:mm') },
        { title: 'Side', dataIndex: 'side', render: (value) => <Tag color={value === 'BUY' ? 'green' : 'red'}>{value}</Tag> },
        { title: 'Stock', dataIndex: 'symbol' },
        { title: 'Qty', dataIndex: 'quantity', align: 'right' },
        { title: 'Price (close)', dataIndex: 'price', align: 'right', render: inr },
        { title: 'Charges', dataIndex: 'charges', align: 'right', render: inr },
        { title: 'Close date', dataIndex: 'priceDate', render: (value) => dayjs(value).format('DD MMM YYYY') },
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
                        addonBefore="₹"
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
        body = (
            <>
                <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                    <Col xs={12} md={8} xl={4}>
                        <Stat title="Practice bank" value={inr(account.bankBalance)} caption="Simulated" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Stat title="Broker wallet" value={inr(account.brokerCash)} caption="Simulated cash to trade with" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Stat title="Holdings value" value={inr(totals.holdingsValue)} caption="At last close" />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Stat title="Total value" value={inr(totals.totalValue)} caption={totals.totalValue === null ? 'A holding has no price' : 'Bank + wallet + holdings'} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Stat title="Total profit / loss" value={inr(totals.pnl)} color={tone(totals.pnl)} caption={percent(totals.pnlPercent)} />
                    </Col>
                    <Col xs={12} md={8} xl={4}>
                        <Stat title="Realized profit" value={inr(totals.realizedPnl)} color={tone(totals.realizedPnl)} caption="From sales" />
                    </Col>
                </Row>

                <Row gutter={[16, 16]}>
                    <Col xs={24} xl={10}>
                        <Card size="small" title="Move practice money" style={{ marginBottom: 16 }}>
                            <Space wrap>
                                <InputNumber value={transferAmount} onChange={setTransferAmount} min={1} step={10000} addonBefore="₹" style={{ width: 170 }} />
                                <Button onClick={() => handleTransfer('toBroker')} loading={busy}>
                                    Bank to broker
                                </Button>
                                <Button onClick={() => handleTransfer('toBank')} loading={busy}>
                                    Broker to bank
                                </Button>
                            </Space>
                        </Card>

                        <Card size="small" title="Order ticket (practice)">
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
                                <Input
                                    placeholder="NSE symbol, for example TCS"
                                    value={ticket.symbol}
                                    onChange={(event) => updateTicket({ symbol: event.target.value.toUpperCase() })}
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
                                        placeholder="Stop-loss price (optional)"
                                        value={ticket.stopPrice}
                                        onChange={(value) => updateTicket({ stopPrice: value })}
                                        min={0}
                                        addonBefore="₹"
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
                    </Col>

                    <Col xs={24} xl={14}>
                        <Card size="small" title="Order check" style={{ marginBottom: 16 }}>
                            {preview.error ? (
                                <Alert type="error" showIcon message={preview.error} />
                            ) : preview.loading ? (
                                <Skeleton active paragraph={{ rows: 4 }} />
                            ) : pv ? (
                                <>
                                    <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
                                        <Col xs={12} md={6}>
                                            <Stat title={`${pv.symbol} last close`} value={inr(pv.price)} caption={`${pv.name ?? ''} · ${dayjs(pv.priceDate).format('DD MMM YYYY')}`} />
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

                <Card size="small" title="Practice holdings" style={{ marginBottom: 16 }}>
                    {holdings.length === 0 ? (
                        <Empty description="No holdings yet. Move money to the broker wallet and place a practice order." />
                    ) : (
                        <Table rowKey="symbol" size="small" columns={holdingColumns} dataSource={holdings} pagination={false} scroll={{ x: 800 }} />
                    )}
                </Card>

                <Card
                    size="small"
                    title="Practice orders"
                    extra={
                        <Popconfirm title="Start again?" description="This deletes the practice account and its orders." okText="Start again" onConfirm={handleSetup}>
                            <Button size="small" danger>
                                Reset practice account
                            </Button>
                        </Popconfirm>
                    }
                >
                    {orders.length === 0 ? (
                        <Empty description="No orders yet." />
                    ) : (
                        <Table rowKey="id" size="small" columns={orderColumns} dataSource={orders} pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }} scroll={{ x: 700 }} />
                    )}
                    <Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                        Resetting uses the starting balance in the box where you created the account (currently {inr(startAmount)}).
                    </Text>
                </Card>
            </>
        );
    }

    return (
        <div className="qs-content fade-in">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                <Title level={3} style={{ margin: 0 }}>
                    Practice Trading
                </Title>
                <Tag color="gold">DEMO · SIMULATED MONEY</Tag>
            </div>
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Practice mode: simulated bank, simulated broker and virtual money. No real order is placed."
                description="Stock prices are real end-of-day closes from Upstox's public data, and orders fill at the last close. Charges are a demo assumption of 0.1%. Connecting a real broker would need the broker's own approved login and the required regulatory steps. Educational information only, not investment advice."
            />
            {body}
        </div>
    );
}