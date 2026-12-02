import React from 'react';
import { Tag, Tooltip } from 'antd';
import { StarFilled, ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons';
import { watchlistData } from '../data/sampleData';

const MiniSparkline = ({ data, direction }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  return (
    <div className="qs-mini-chart">
      {data.map((v, i) => (
        <div
          key={i}
          className={`qs-mini-bar ${direction}`}
          style={{
            height: `${Math.max(4, ((v - min) / range) * 24 + 4)}px`,
            opacity: 0.5 + (i / data.length) * 0.5,
          }}
        />
      ))}
    </div>
  );
};

const StockWatchlist = () => {
  return (
    <div
      style={{
        background: 'var(--gradient-card)',
        border: '1px solid var(--border-card)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px',
        boxShadow: 'var(--shadow-card)',
        height: '100%',
      }}
    >
      <div className="qs-section-header" style={{ marginBottom: 16 }}>
        <div className="qs-section-title">
          <StarFilled style={{ color: 'var(--accent-gold)', fontSize: 14, marginRight: 4 }} />
          Watchlist
        </div>
        <span className="qs-sample-badge">⚠ Sample</span>
      </div>

      {/* Table Header */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1.8fr 1fr 0.8fr 60px',
          padding: '6px 0',
          borderBottom: '1px solid var(--border-subtle)',
          marginBottom: 4,
        }}
      >
        {['TICKER', 'PRICE', 'CHANGE', 'TREND'].map(h => (
          <div key={h} style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.08em' }}>
            {h}
          </div>
        ))}
      </div>

      {watchlistData.map((stock) => (
        <Tooltip
          key={stock.symbol}
          title={`${stock.name} — Vol: ${stock.volume} — Sample data only`}
          placement="left"
        >
          <div
            className="qs-watchlist-item"
            style={{
              display: 'grid',
              gridTemplateColumns: '1.8fr 1fr 0.8fr 60px',
              alignItems: 'center',
            }}
          >
            {/* Symbol + Name */}
            <div>
              <div className="qs-watchlist-symbol">{stock.symbol}</div>
              <div className="qs-watchlist-name">{stock.name}</div>
            </div>

            {/* Price */}
            <div className="qs-watchlist-price">${stock.price}</div>

            {/* Change */}
            <div className={`qs-watchlist-change ${stock.changeDir}`}>
              {stock.changeDir === 'up' ? (
                <ArrowUpOutlined style={{ fontSize: 9 }} />
              ) : (
                <ArrowDownOutlined style={{ fontSize: 9 }} />
              )}
              {' '}{stock.change}
            </div>

            {/* Mini Sparkline */}
            <MiniSparkline data={stock.spark} direction={stock.changeDir} />
          </div>
        </Tooltip>
      ))}
    </div>
  );
};

export default StockWatchlist;
