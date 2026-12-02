import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Card, Col, Row, Skeleton, Table, Typography } from 'antd';

const { Title, Text } = Typography;
const API = 'http://localhost:3001';

const pct = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '-');
const colorOf = (x) => (x > 0 ? '#00c853' : x < 0 ? '#ff3d5a' : undefined);

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }
    static getDerivedStateFromError(error) {
        return { error };
    }
    render() {
        if (this.state.error) {
            return (
                <Alert
                    type="error"
                    showIcon
                    message="Backtest page crashed"
                    description={String(this.state.error?.message || this.state.error)}
                />
            );
        }
        return this.props.children;
    }
}

function Stat({ title, value, caption, color }) {
    return (
        <Card size="small" style={{ height: '100%', borderLeft: `4px solid ${color || '#1677ff'}` }}>
            <Text type="secondary" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 }}>
                {title}
            </Text>
            <div style={{ fontSize: 26, fontWeight: 800, color }}>{value}</div>
            {caption ? <Text type="secondary" style={{ fontSize: 12 }}>{caption}</Text> : null}
        </Card>
    );
}

function BacktestContent() {
    const [state, setState] = useState({ loading: true, error: null, data: null });

    useEffect(() => {
        fetch(`${API}/api/backtest/results`)
            .then(async (res) => {
                const body = await res.json();
                if (!res.ok) throw new Error(body.error || 'Could not load results.');
                setState({ loading: false, error: null, data: body });
            })
            .catch((err) => setState({ loading: false, error: err.message, data: null }));
    }, []);

    const rows = state.data?.results ?? [];

    const summary = useMemo(() => {
        if (rows.length === 0) return null;
        const mean = (f) => rows.reduce((s, r) => s + (Number(f(r)) || 0), 0) / rows.length;
        return {
            n: rows.length,
            strat: mean((r) => r.totalReturn),
            bh: mean((r) => r.buyAndHoldReturn),
            sharpe: mean((r) => r.sharpe),
            stratDd: mean((r) => r.maxDrawdown),
            bhDd: mean((r) => r.buyAndHoldMaxDrawdown),
            beat: rows.filter((r) => r.totalReturn > r.buyAndHoldReturn).length,
            shallower: rows.filter((r) => r.maxDrawdown > r.buyAndHoldMaxDrawdown).length,
        };
    }, [rows]);

    const returnCol = (title, key) => ({
        title,
        dataIndex: key,
        align: 'right',
        sorter: (a, b) => (a[key] || 0) - (b[key] || 0),
        render: (v) => <span style={{ color: colorOf(v), fontWeight: 600 }}>{pct(v)}</span>,
    });

    const columns = [
        { title: 'Stock', dataIndex: 'symbol', render: (v) => <Text strong>{v}</Text> },
        returnCol('Strategy return', 'totalReturn'),
        returnCol('Buy & hold', 'buyAndHoldReturn'),
        {
            title: 'Sharpe',
            dataIndex: 'sharpe',
            align: 'right',
            sorter: (a, b) => (a.sharpe || 0) - (b.sharpe || 0),
            render: (v) => (Number.isFinite(v) ? v.toFixed(2) : '-'),
        },
        { title: 'Strategy max DD', dataIndex: 'maxDrawdown', align: 'right', render: pct },
        { title: 'Buy & hold max DD', dataIndex: 'buyAndHoldMaxDrawdown', align: 'right', render: pct },
        { title: 'Trades', dataIndex: 'trades', align: 'right' },
        { title: 'Win rate', dataIndex: 'winRate', align: 'right', render: pct },
    ];

    return (
        <div className="qs-content fade-in">
            <Title level={2} style={{ marginTop: 0 }}>Backtest</Title>

            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Educational explainer. This is NOT a profitable strategy."
                description="These are real results of the app's rule-based signals on past data. They did not beat simply buying and holding in most stocks. Past results do not predict the future. Not investment advice."
            />

            {state.loading ? (
                <Card><Skeleton active paragraph={{ rows: 6 }} /></Card>
            ) : state.error ? (
                <Alert type="error" showIcon message="Could not load backtest results" description={state.error} />
            ) : !summary ? (
                <Alert type="info" showIcon message="The results file has no stocks in it yet." />
            ) : (
                <>
                    <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                        <Col xs={24} sm={12} xl={6}>
                            <Stat title="Avg strategy return" value={pct(summary.strat)} color={colorOf(summary.strat)} caption={`${summary.n} NSE large caps`} />
                        </Col>
                        <Col xs={24} sm={12} xl={6}>
                            <Stat title="Avg buy & hold" value={pct(summary.bh)} color={colorOf(summary.bh)} caption="Same period, no fees" />
                        </Col>
                        <Col xs={24} sm={12} xl={6}>
                            <Stat title="Beat buy & hold" value={`${summary.beat} of ${summary.n}`} caption={`Avg Sharpe ${summary.sharpe.toFixed(2)}`} />
                        </Col>
                        <Col xs={24} sm={12} xl={6}>
                            <Stat
                                title="Avg max drawdown"
                                value={`${pct(summary.stratDd)} vs ${pct(summary.bhDd)}`}
                                caption={`Shallower in ${summary.shallower} of ${summary.n} (mixed result)`}
                            />
                        </Col>
                    </Row>

                    <Card title="Results by stock" size="small">
                        <Table rowKey="symbol" size="small" columns={columns} dataSource={rows} pagination={false} scroll={{ x: 800 }} />
                    </Card>

                    <Card title="How to read this, and limits" size="small" style={{ marginTop: 16 }}>
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                            <li>Signal at the close, trade at the next open, 0.1% fee each side, long-only, no look-ahead.</li>
                            <li>Only 10 NSE large caps, and only stocks that still exist (survivorship bias).</li>
                            <li>One market phase ({state.data?.fromDate} to {state.data?.toDate}). The rules were not tuned.</li>
                            <li>The strategy is often in cash, which partly explains smaller drawdowns and lower returns.</li>
                            <li>Buy and hold is shown without fees, for comparison only.</li>
                        </ul>
                    </Card>
                </>
            )}
        </div>
    );
}

export default function BacktestPage() {
    return (
        <ErrorBoundary>
            <BacktestContent />
        </ErrorBoundary>
    );
}