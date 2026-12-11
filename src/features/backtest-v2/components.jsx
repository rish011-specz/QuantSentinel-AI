// src/features/backtest-v2/components.jsx
// Presentational pieces for the Backtest V2 dashboard (Ant Design tables, Recharts charts).
import React from 'react';
import { Table, Tag, Tooltip, Checkbox } from 'antd';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { colorOf, fmtPct, fmtNum, fmtMoney } from './derive.js';

const signClass = (x) => (typeof x !== 'number' || !Number.isFinite(x) || x === 0 ? '' : x > 0 ? 'qs-bt2-pos' : 'qs-bt2-neg');
export const Pct = ({ v, d = 1, signed = false }) => <span className={`qs-bt2-mono ${signed ? signClass(v) : ''}`}>{fmtPct(v, d)}</span>;
export const Num = ({ v, d = 2, signed = false }) => <span className={`qs-bt2-mono ${signed ? signClass(v) : ''}`}>{fmtNum(v, d)}</span>;
const NA = <span style={{ opacity: 0.5 }}>n/a</span>;
const cmp = (k) => (a, b) => (a[k] ?? -Infinity) - (b[k] ?? -Infinity);
const nameCell = (r) => (
    <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: colorOf(r.id), marginRight: 8 }} />{r.name}</span>
);

// ---- strategy comparison ----
export function ComparisonTable({ rows }) {
    const cols = [
        { title: 'Strategy', key: 'name', fixed: 'left', width: 190, render: (_, r) => nameCell(r) },
        { title: 'Avg return', dataIndex: 'avgReturn', sorter: cmp('avgReturn'), render: (v) => <Pct v={v} signed /> },
        { title: 'vs buy & hold', dataIndex: 'vsBHReturn', sorter: cmp('vsBHReturn'), render: (v, r) => (r.isBH ? NA : <Pct v={v} signed />) },
        { title: 'CAGR', dataIndex: 'cagr', sorter: cmp('cagr'), render: (v) => <Pct v={v} signed /> },
        { title: 'Sharpe', dataIndex: 'sharpe', sorter: cmp('sharpe'), render: (v) => <Num v={v} signed /> },
        { title: 'Sortino', dataIndex: 'sortino', sorter: cmp('sortino'), render: (v) => <Num v={v} signed /> },
        { title: 'Max DD', dataIndex: 'maxDD', sorter: cmp('maxDD'), render: (v) => <Pct v={v} /> },
        { title: 'Win rate', dataIndex: 'winRate', sorter: cmp('winRate'), render: (v) => (v === null ? NA : <Pct v={v} d={0} />) },
        { title: 'Profit factor', dataIndex: 'profitFactor', sorter: cmp('profitFactor'), render: (v) => (v === null ? NA : <Num v={v} />) },
        { title: 'Trades', dataIndex: 'trades', sorter: cmp('trades'), render: (v) => (v === null ? NA : v) },
        { title: 'Avg hold (d)', dataIndex: 'avgHoldDays', sorter: cmp('avgHoldDays'), render: (v) => (v === null ? NA : fmtNum(v, 0)) },
        { title: 'In market', dataIndex: 'exposure', sorter: cmp('exposure'), render: (v) => <Pct v={v} d={0} /> },
        { title: 'Stocks beating B&H (return)', dataIndex: 'beatReturn', render: (v, r) => (v === null ? NA : `${v}/${r.stocks}`) },
    ];
    return <Table size="small" pagination={false} scroll={{ x: 1250 }} columns={cols} dataSource={rows.filter((r) => !r.missing).map((r) => ({ ...r, key: r.id }))} rowClassName={(r) => (r.isBH ? 'qs-bt2-bh-row' : '')} />;
}

export function PortfolioTable({ data }) {
    const ids = [{ id: 'bh', name: 'Buy & hold' }, ...data.strategies.map((s) => ({ id: s.id, name: s.name }))];
    const rows = ids.filter((s) => data.portfolio.test[s.id]).map((s) => ({ key: s.id, ...s, ...data.portfolio.test[s.id] }));
    return <Table size="small" pagination={false} scroll={{ x: 500 }} dataSource={rows} columns={[
        { title: 'Equal-weight portfolio', key: 'n', render: (_, r) => nameCell(r) },
        { title: 'Total return', dataIndex: 'totalReturn', render: (v) => <Pct v={v} signed /> },
        { title: 'Sharpe', dataIndex: 'sharpe', render: (v) => <Num v={v} signed /> },
        { title: 'Max DD', dataIndex: 'maxDrawdown', render: (v) => <Pct v={v} /> },
    ]} />;
}

// ---- charts ----
export function SeriesToggles({ series, visible, onChange }) {
    return (
        <div className="qs-bt2-legend">
            <Checkbox.Group value={visible} onChange={onChange} options={series.map((s) => ({ value: s.id, label: <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: colorOf(s.id), marginRight: 6 }} />{s.name}</span> }))} />
        </div>
    );
}

const axisTick = { fontSize: 11, fill: 'var(--text-muted, #888)' };
export function CurveChart({ points, series, visible, kind, small }) {
    const isDD = kind === 'dd';
    const names = Object.fromEntries(series.map((s) => [s.id, s.name]));
    return (
        <div className={`qs-bt2-chart ${small ? 'qs-bt2-chart-sm' : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,128,0.2)" />
                    <XAxis dataKey="date" tick={axisTick} minTickGap={40} />
                    <YAxis tick={axisTick} width={48} domain={['auto', 'auto']} tickFormatter={(v) => (isDD ? `${(v * 100).toFixed(0)}%` : v.toFixed(2))} />
                    {!isDD && <ReferenceLine y={1} stroke="rgba(128,128,128,0.5)" strokeDasharray="4 4" />}
                    <RTooltip
                        contentStyle={{ background: 'var(--bg-elevated, #fff)', border: '1px solid var(--border-card, #ddd)', borderRadius: 8, fontSize: 12 }}
                        formatter={(v, id) => [isDD ? `${(v * 100).toFixed(1)}%` : v.toFixed(3), names[id] || id]}
                    />
                    {series.filter((s) => visible.includes(s.id)).map((s) => (
                        <Line key={s.id} type="monotone" dataKey={s.id} stroke={colorOf(s.id)} strokeWidth={s.id === 'bh' ? 2.6 : 1.5} dot={false} isAnimationActive={false} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

// ---- per-stock ----
export function StockTable({ rows, selected, onSelect }) {
    const cols = [
        { title: 'Stock', dataIndex: 'symbol', fixed: 'left', width: 120, sorter: (a, b) => a.symbol.localeCompare(b.symbol), render: (s) => <b>{s}</b> },
        { title: 'Return', dataIndex: 'ret', sorter: cmp('ret'), render: (v) => <Pct v={v} signed /> },
        { title: 'Buy & hold', dataIndex: 'bhRet', sorter: cmp('bhRet'), render: (v) => <Pct v={v} signed /> },
        { title: 'Difference', dataIndex: 'diff', sorter: cmp('diff'), defaultSortOrder: 'descend', render: (v) => <Pct v={v} signed /> },
        { title: 'CAGR', dataIndex: 'cagr', sorter: cmp('cagr'), render: (v) => <Pct v={v} signed /> },
        { title: 'Sharpe', dataIndex: 'sharpe', sorter: cmp('sharpe'), render: (v) => <Num v={v} signed /> },
        { title: 'B&H Sharpe', dataIndex: 'bhSharpe', sorter: cmp('bhSharpe'), render: (v) => <Num v={v} signed /> },
        { title: 'Sortino', dataIndex: 'sortino', sorter: cmp('sortino'), render: (v) => <Num v={v} signed /> },
        { title: 'Max DD', dataIndex: 'maxDD', sorter: cmp('maxDD'), render: (v) => <Pct v={v} /> },
        { title: 'B&H Max DD', dataIndex: 'bhMaxDD', sorter: cmp('bhMaxDD'), render: (v) => <Pct v={v} /> },
        { title: 'Win rate', dataIndex: 'winRate', sorter: cmp('winRate'), render: (v) => <Pct v={v} d={0} /> },
        { title: 'Profit factor', dataIndex: 'profitFactor', sorter: cmp('profitFactor'), render: (v) => <Num v={v} /> },
        { title: 'Trades', dataIndex: 'trades', sorter: cmp('trades') },
        { title: 'Avg hold (d)', dataIndex: 'avgHold', sorter: cmp('avgHold'), render: (v) => fmtNum(v, 0) },
        { title: 'Beat B&H', dataIndex: 'beat', sorter: (a, b) => Number(a.beat) - Number(b.beat), render: (b) => <Tag color={b ? 'green' : 'default'}>{b ? 'yes' : 'no'}</Tag> },
    ];
    return <Table size="small" scroll={{ x: 1400 }} pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }} columns={cols} dataSource={rows}
        rowClassName={(r) => (r.symbol === selected ? 'ant-table-row-selected' : '')} onRow={(r) => ({ onClick: () => onSelect(r.symbol), style: { cursor: 'pointer' } })} />;
}

export function StockDetailTable({ rows }) {
    return <Table size="small" pagination={false} scroll={{ x: 700 }} dataSource={rows} columns={[
        { title: 'Strategy', key: 'n', render: (_, r) => nameCell(r) },
        { title: 'Return', dataIndex: 'ret', render: (v) => <Pct v={v} signed /> },
        { title: 'CAGR', dataIndex: 'cagr', render: (v) => <Pct v={v} signed /> },
        { title: 'Sharpe', dataIndex: 'sharpe', render: (v) => <Num v={v} signed /> },
        { title: 'Sortino', dataIndex: 'sortino', render: (v) => <Num v={v} signed /> },
        { title: 'Max DD', dataIndex: 'maxDD', render: (v) => <Pct v={v} /> },
        { title: 'Win rate', dataIndex: 'winRate', render: (v) => (v === null ? NA : <Pct v={v} d={0} />) },
        { title: 'Profit factor', dataIndex: 'profitFactor', render: (v) => (v === null ? NA : <Num v={v} />) },
        { title: 'Trades', dataIndex: 'trades', render: (v) => (v === null ? NA : v) },
    ]} />;
}

// ---- trade history ----
const REASONS = { signal: 'Exit signal', stop: 'Stop-loss', 'stop-gap': 'Stop (gap)', end: 'End of period' };
export function TradeTable({ trades, showSymbol }) {
    const cols = [
        ...(showSymbol ? [{ title: 'Stock', dataIndex: 'symbol', sorter: (a, b) => a.symbol.localeCompare(b.symbol) }] : []),
        { title: 'Entry', dataIndex: 'entryDate', sorter: (a, b) => (a.entryDate < b.entryDate ? -1 : 1), defaultSortOrder: 'descend' },
        { title: 'Exit', dataIndex: 'exitDate', sorter: (a, b) => (a.exitDate < b.exitDate ? -1 : 1) },
        { title: 'Entry price', dataIndex: 'entryPrice', render: (v) => <span className="qs-bt2-mono">{fmtNum(v)}</span> },
        { title: 'Exit price', dataIndex: 'exitPrice', render: (v) => <span className="qs-bt2-mono">{fmtNum(v)}</span> },
        { title: 'Qty', dataIndex: 'qty' },
        { title: 'Return', dataIndex: 'returnPct', sorter: cmp('returnPct'), render: (v) => <Pct v={v} d={2} signed /> },
        { title: 'P&L', dataIndex: 'pnl', sorter: cmp('pnl'), render: (v) => <span className={`qs-bt2-mono ${signClass(v)}`}>{fmtMoney(v)}</span> },
        { title: 'Days', dataIndex: 'days', sorter: cmp('days') },
        { title: 'Exit reason', dataIndex: 'reason', render: (r) => <Tag>{REASONS[r] || r}</Tag> },
    ];
    return <Table size="small" scroll={{ x: 900 }} pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }} columns={cols} dataSource={trades} />;
}

export const InfoTip = ({ text, children }) => <Tooltip title={text}>{children}</Tooltip>;
