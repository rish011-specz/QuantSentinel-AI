import React, { useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Line,
  ComposedChart,
  Bar,
} from 'recharts';
import { Select } from 'antd';
import { chartDataSets } from '../data/sampleData';

const { Option } = Select;

const TIME_RANGES = [
  { label: '1W', days: 7 },
  { label: '1M', days: 30 },
  { label: '3M', days: 90 },
];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-card)',
          borderRadius: 10,
          padding: '10px 14px',
          fontSize: '0.78rem',
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ color: 'var(--text-muted)', marginBottom: 6, fontSize: '0.7rem' }}>{label}</div>
        {payload.map((entry, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 2 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: entry.color }} />
            <span style={{ color: 'var(--text-secondary)' }}>{entry.name}:</span>
            <span style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              ${typeof entry.value === 'number' ? entry.value.toFixed(2) : entry.value}
            </span>
          </div>
        ))}
        <div style={{ color: 'var(--accent-orange)', fontSize: '0.65rem', marginTop: 6 }}>
          ⚠ Sample data — not real prices
        </div>
      </div>
    );
  }
  return null;
};

const InteractiveChart = () => {
  const [selectedSymbol, setSelectedSymbol] = useState('AAPL');
  const [selectedRange, setSelectedRange] = useState('1M');
  const [chartType, setChartType] = useState('area');

  const allData = chartDataSets[selectedSymbol] || [];
  const rangeDays = TIME_RANGES.find(r => r.label === selectedRange)?.days || 30;
  const data = allData.slice(-rangeDays);

  const minPrice = Math.min(...data.map(d => d.price));
  const maxPrice = Math.max(...data.map(d => d.price));
  const currentPrice = data[data.length - 1]?.price || 0;
  const firstPrice = data[0]?.price || 0;
  const priceDiff = currentPrice - firstPrice;
  const pctDiff = ((priceDiff / firstPrice) * 100).toFixed(2);
  const isUp = priceDiff >= 0;

  return (
    <div className="qs-chart-container">
      {/* Header */}
      <div className="qs-chart-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span className="qs-chart-title">Price Chart</span>
            <span className="qs-sample-badge">⚠ Sample Data</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 6, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              ${currentPrice.toFixed(2)}
            </span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.85rem',
                fontWeight: 600,
                color: isUp ? 'var(--accent-green)' : 'var(--accent-red)',
              }}
            >
              {isUp ? '+' : ''}{priceDiff.toFixed(2)} ({isUp ? '+' : ''}{pctDiff}%)
            </span>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              over {selectedRange}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Symbol Selector */}
          <Select
            value={selectedSymbol}
            onChange={setSelectedSymbol}
            style={{ width: 100 }}
            size="small"
          >
            {Object.keys(chartDataSets).map(sym => (
              <Option key={sym} value={sym}>{sym}</Option>
            ))}
          </Select>

          {/* Chart Type */}
          <div style={{ display: 'flex', gap: 4 }}>
            {['area', 'bar'].map(type => (
              <button
                key={type}
                className={`qs-range-btn ${chartType === type ? 'active' : ''}`}
                onClick={() => setChartType(type)}
              >
                {type === 'area' ? '📈 Line' : '📊 Bar'}
              </button>
            ))}
          </div>

          {/* Time Range */}
          <div className="qs-chart-controls">
            {TIME_RANGES.map(r => (
              <button
                key={r.label}
                className={`qs-range-btn ${selectedRange === r.label ? 'active' : ''}`}
                onClick={() => setSelectedRange(r.label)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={isUp ? '#00e676' : '#ff3d5a'} stopOpacity={0.3} />
              <stop offset="95%" stopColor={isUp ? '#00e676' : '#ff3d5a'} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(22,119,255,0.07)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            interval={Math.floor(data.length / 6)}
          />
          <YAxis
            domain={[minPrice * 0.995, maxPrice * 1.005]}
            tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={v => `$${v.toFixed(0)}`}
          />
          <RechartsTooltip content={<CustomTooltip />} />

          {chartType === 'area' ? (
            <>
              <Area
                type="monotone"
                dataKey="price"
                name="Price"
                stroke={isUp ? '#00e676' : '#ff3d5a'}
                strokeWidth={2}
                fill="url(#priceGradient)"
                dot={false}
                activeDot={{ r: 4, fill: isUp ? '#00e676' : '#ff3d5a', strokeWidth: 0 }}
              />
              <Line
                type="monotone"
                dataKey="sma20"
                name="SMA20"
                stroke="#1677ff"
                strokeWidth={1.5}
                dot={false}
                strokeDasharray="4 2"
              />
              <Line
                type="monotone"
                dataKey="sma50"
                name="SMA50"
                stroke="#ffd700"
                strokeWidth={1.5}
                dot={false}
                strokeDasharray="6 3"
              />
            </>
          ) : (
            <Bar
              dataKey="price"
              name="Price"
              fill={isUp ? 'rgba(0,230,118,0.5)' : 'rgba(255,61,90,0.5)'}
              radius={[2, 2, 0, 0]}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>

      {/* Legend */}
      {chartType === 'area' && (
        <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }}>
          {[
            { color: isUp ? '#00e676' : '#ff3d5a', label: 'Price', dash: false },
            { color: '#1677ff', label: 'SMA 20', dash: true },
            { color: '#ffd700', label: 'SMA 50', dash: true },
          ].map(item => (
            <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg width="20" height="10">
                <line
                  x1="0" y1="5" x2="20" y2="5"
                  stroke={item.color}
                  strokeWidth={2}
                  strokeDasharray={item.dash ? '4 2' : ''}
                />
              </svg>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{item.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default InteractiveChart;
