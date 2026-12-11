// src/features/backtest-v2/BacktestV2Page.jsx
// Backtest V2 dashboard. Reads the generated results from GET /api/backtest-v2 and shows them.
// No sample data lives in this file: every number comes from backtest-v2-dashboard.json (or backtest-v2.json).
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Spin, Radio, Select, Row, Col, Tag } from 'antd';
import './backtestV2.css';
import { fetchBacktestV2 } from './api.js';
import {
    PARTS, PART_LABELS, ALL_ID, capabilities, symbolsOf, defaultStrategyId, seriesList, comparisonRows, summarize,
    stockRows, stockDetail, curvePoints, tradesFor, fmtPct, fmtNum,
} from './derive.js';
import { ComparisonTable, PortfolioTable, SeriesToggles, CurveChart, StockTable, StockDetailTable, TradeTable } from './components.jsx';

const Card = ({ title, note, children, extra }) => (
    <section className="qs-bt2-card">
        <div className="qs-bt2-head">
            <div><h2 className="qs-bt2-h">{title}</h2>{note && <p className="qs-bt2-note">{note}</p>}</div>
            {extra}
        </div>
        {children}
    </section>
);

export default function BacktestV2Page() {
    const [state, setState] = useState({ loading: true, data: null, error: null });
    const [part, setPart] = useState('test');
    const [symbol, setSymbol] = useState(ALL_ID);
    const [strategyId, setStrategyId] = useState(null);
    const [visible, setVisible] = useState(null);

    useEffect(() => {
        const ctrl = new AbortController();
        fetchBacktestV2(ctrl.signal)
            .then((data) => { setState({ loading: false, data, error: null }); setStrategyId(defaultStrategyId(data)); setVisible(['bh', ...data.strategies.map((s) => s.id)]); })
            .catch((error) => { if (error.name !== 'AbortError') setState({ loading: false, data: null, error }); });
        return () => ctrl.abort();
    }, []);

    const { loading, data, error } = state;
    const caps = useMemo(() => (data ? capabilities(data) : null), [data]);
    const series = useMemo(() => (data ? seriesList(data) : []), [data]);
    const rows = useMemo(() => (data ? comparisonRows(data, part) : []), [data, part]);
    const summary = useMemo(() => (data ? summarize(data, part) : null), [data, part]);
    const stocks = useMemo(() => (data && strategyId ? stockRows(data, strategyId, part) : []), [data, strategyId, part]);
    const detail = useMemo(() => (data && symbol !== ALL_ID ? stockDetail(data, symbol, part) : []), [data, symbol, part]);
    const eqPoints = useMemo(() => (data && caps.curves ? curvePoints(data, symbol, 'eq') : []), [data, caps, symbol]);
    const ddPoints = useMemo(() => (data && caps.curves ? curvePoints(data, symbol, 'dd') : []), [data, caps, symbol]);
    const trades = useMemo(() => (data && strategyId ? tradesFor(data, strategyId, symbol, part) : null), [data, strategyId, symbol, part]);

    if (loading) return <div className="qs-bt2" style={{ alignItems: 'center', padding: 60 }}><Spin size="large" tip="Loading Backtest V2 results..."><div style={{ padding: 40 }} /></Spin></div>;

    if (error) {
        return (
            <div className="qs-bt2">
                <Alert type={error.status === 404 ? 'info' : 'error'} showIcon message={error.status === 404 ? 'No Backtest V2 results found yet' : 'Could not load Backtest V2 results'}
                    description={<div><div>{error.message}</div>{error.hint && <pre style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{error.hint}</pre>}{!error.status && <div>Is the Express server running (npm run server)?</div>}</div>} />
            </div>
        );
    }

    const meta = data.meta, cuts = meta.cuts || {};
    const symbolOptions = [{ value: ALL_ID, label: `All ${symbolsOf(data).length} stocks (equal-weight average)` }, ...symbolsOf(data).map((s) => ({ value: s, label: s }))];
    const selectedStrategy = data.strategies.find((s) => s.id === strategyId);
    const strategyRadio = (
        <Radio.Group value={strategyId} onChange={(e) => setStrategyId(e.target.value)} buttonStyle="solid" size="small">
            {data.strategies.map((s) => <Radio.Button key={s.id} value={s.id}>{s.name}</Radio.Button>)}
        </Radio.Group>
    );

    return (
        <div className="qs-bt2">
            {/* header */}
            <section className="qs-bt2-card">
                <div className="qs-bt2-head">
                    <div>
                        <h1 className="qs-bt2-title">Backtest V2</h1>
                        <div className="qs-bt2-sub">Five strategies against buy-and-hold on a chronological train / validation / test split. For learning only. Not investment advice.</div>
                    </div>
                    <Radio.Group value={part} onChange={(e) => setPart(e.target.value)} buttonStyle="solid">
                        {PARTS.map((p) => <Radio.Button key={p} value={p}>{PART_LABELS[p]}</Radio.Button>)}
                    </Radio.Group>
                </div>
                <div className="qs-bt2-meta" style={{ marginTop: 12 }}>
                    <span>Generated <b>{meta.generatedOn}</b></span>
                    <span>Data <b>{meta.dataFrom}</b> to <b>{meta.dataTo}</b></span>
                    <span>Validation from <b>{cuts.valStart}</b>, test from <b>{cuts.testStart}</b></span>
                    <span>Stocks <b>{symbolsOf(data).length}</b></span>
                    {meta.cfg && <span>Costs <b>{fmtPct(meta.cfg.fee, 2)}</b> fee + <b>{fmtPct(meta.cfg.slip, 2)}</b> slippage per side</span>}
                    {caps.verified ? <Tag color="green">Recomputed and verified against backtest-v2.json</Tag> : <Tag>Metrics file only</Tag>}
                </div>
            </section>

            {summary && (
                <Alert type={summary.allNegative ? 'warning' : 'info'} showIcon
                    message={`${PART_LABELS[part]}: ${summary.beatReturn} of ${summary.n} strategies beat buy-and-hold on average return (${fmtPct(summary.bhReturn)}), ${summary.beatSharpe} of ${summary.n} beat its Sharpe ratio (${fmtNum(summary.bhSharpe)}), ${summary.lowerDD} of ${summary.n} had a smaller average maximum drawdown.`}
                    description={`Highest average Sharpe: ${summary.bestSharpeName} (${fmtNum(summary.bestSharpe)}).${summary.allNegative ? ' Every strategy had a negative average return in this period.' : ''} ${part === 'test' ? 'The strategy and its parameters were chosen on train and validation data only.' : 'This part was used to choose parameters, so it is shown for comparison and is not out-of-sample.'}`} />
            )}

            {/* comparison */}
            <Card title="Strategy comparison" note="Averages are arithmetic means of the individual stock results (each stock is traded on its own with the full capital), not a portfolio. Buy-and-hold has no win rate or profit factor because it makes a single trade per stock.">
                <ComparisonTable rows={rows} />
            </Card>

            {caps.portfolio && (
                <Card title="Portfolio view (test period)" note="The same results as one equal-weight portfolio: equal money in each stock at the start, never rebalanced. Sharpe and drawdown here are portfolio numbers, so they are smoother than the per-stock averages above.">
                    <PortfolioTable data={data} />
                </Card>
            )}

            {/* stock selector + charts */}
            <Card title="Equity curves and drawdown" note={symbol === ALL_ID ? 'Equal-weight average of all stocks, test period, start = 1.0.' : `${symbol}, test period, start = 1.0.`}
                extra={<Select showSearch value={symbol} onChange={setSymbol} options={symbolOptions} optionFilterProp="label" style={{ minWidth: 260, maxWidth: '100%' }} aria-label="Select stock" />}>
                {!caps.curves ? (
                    <Alert type="info" showIcon message="Curves are not in this results file" description="Run: node server/features/backtest/v2/export-dashboard.js  to generate backtest-v2-dashboard.json with the equity curves, drawdowns and trades." />
                ) : eqPoints.length === 0 ? (
                    <Alert type="warning" showIcon message={`No curve data for ${symbol}`} />
                ) : (
                    <>
                        <SeriesToggles series={series} visible={visible || []} onChange={setVisible} />
                        <Row gutter={[16, 16]}>
                            <Col xs={24} xl={12}><div className="qs-bt2-note">Equity (start = 1.0)</div><CurveChart points={eqPoints} series={series} visible={visible || []} kind="eq" /></Col>
                            <Col xs={24} xl={12}><div className="qs-bt2-note">Drawdown from the previous peak</div><CurveChart points={ddPoints} series={series} visible={visible || []} kind="dd" /></Col>
                        </Row>
                    </>
                )}
            </Card>

            {symbol !== ALL_ID && detail.length > 0 && (
                <Card title={`${symbol}: every strategy vs buy-and-hold`} note={`${PART_LABELS[part]} period.`}>
                    <StockDetailTable rows={detail} />
                </Card>
            )}

            {/* per-stock performance */}
            <Card title="Per-stock performance" note={`${selectedStrategy ? selectedStrategy.name : ''} vs buy-and-hold, ${PART_LABELS[part]}. Click a row to select the stock.`} extra={strategyRadio}>
                <StockTable rows={stocks} selected={symbol} onSelect={setSymbol} />
            </Card>

            {/* trades */}
            <Card title="Trade history" note={`${selectedStrategy ? selectedStrategy.name : ''}, ${symbol === ALL_ID ? 'all stocks' : symbol}, ${PART_LABELS[part]}. Prices include slippage; P&L is after fees.`}>
                {!caps.trades || trades === null ? (
                    <Alert type="info" showIcon message="Trade history is not in this results file" description="Run: node server/features/backtest/v2/export-dashboard.js  to generate it." />
                ) : trades.length === 0 ? (
                    <Alert type="info" message="No trades in this selection." />
                ) : (
                    <TradeTable trades={trades} showSymbol={symbol === ALL_ID} />
                )}
            </Card>

            {/* details */}
            <Card title="Method, parameters and limitations">
                <div className="qs-bt2-details">
                    <details><summary>Selected parameters (tuned on train and validation only)</summary>
                        <ul>{data.strategies.map((s) => <li key={s.id}><b>{s.name}</b>: <span className="qs-bt2-mono">{JSON.stringify(s.params)}</span>{s.selection && <> (train Sharpe {fmtNum(s.selection.trainScore)}, validation Sharpe {fmtNum(s.selection.valScore)}, {s.selection.combosTried} combinations tried)</>}{data.selectedByValidation && data.selectedByValidation.id === s.id && <> <Tag color="blue">best on validation</Tag></>}</li>)}</ul>
                    </details>
                    {Array.isArray(data.limitations) && data.limitations.length > 0 && <details><summary>Limitations</summary><ul>{data.limitations.map((t, i) => <li key={i}>{t}</li>)}</ul></details>}
                    {Array.isArray(meta.dataWarnings) && meta.dataWarnings.length > 0 && <details open><summary>Data warnings</summary><ul>{meta.dataWarnings.map((w, i) => <li key={i}><b>{w.symbol}</b>: {w.note}</li>)}</ul></details>}
                    {Array.isArray(meta.stocksSkipped) && meta.stocksSkipped.length > 0 && <details><summary>Stocks skipped (not enough history)</summary><ul><li>{meta.stocksSkipped.join(', ')}</li></ul></details>}
                </div>
            </Card>
        </div>
    );
}
