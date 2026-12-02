import React from 'react';
import { Tooltip } from 'antd';
import { ArrowUpOutlined, ArrowDownOutlined } from '@ant-design/icons';
import { marketMetrics } from '../data/sampleData';

const MarketOverview = () => {
  return (
    <div>
      <div className="qs-section-header">
        <h2 className="qs-section-title">Market Overview</h2>
        <span className="qs-sample-badge">⚠ Sample Data</span>
      </div>

      <div className="qs-grid-3" style={{ marginBottom: 0 }}>
        {marketMetrics.map((metric) => (
          <MetricCard key={metric.id} metric={metric} />
        ))}
      </div>
    </div>
  );
};

const MetricCard = ({ metric }) => {
  const isUp = metric.direction === 'up';

  return (
    <Tooltip title={`${metric.label}: ${metric.subLabel} — Sample data, not live`}>
      <div
        className="qs-metric-card"
        style={{
          background: 'var(--gradient-card)',
          border: '1px solid var(--border-card)',
          borderRadius: 'var(--radius-lg)',
          padding: '20px',
          boxShadow: 'var(--shadow-card)',
          position: 'relative',
          overflow: 'hidden',
          cursor: 'default',
          transition: 'all 0.25s ease',
        }}
        onMouseOver={e => {
          e.currentTarget.style.borderColor = 'rgba(0,212,255,0.3)';
          e.currentTarget.style.transform = 'translateY(-3px)';
          e.currentTarget.style.boxShadow = 'var(--shadow-card-hover)';
        }}
        onMouseOut={e => {
          e.currentTarget.style.borderColor = 'var(--border-card)';
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = 'var(--shadow-card)';
        }}
      >
        {/* Background glow accent */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: 80,
            height: 80,
            borderRadius: '50%',
            background: isUp
              ? 'radial-gradient(circle, rgba(0,230,118,0.08) 0%, transparent 70%)'
              : 'radial-gradient(circle, rgba(255,61,90,0.08) 0%, transparent 70%)',
            transform: 'translate(20px, -20px)',
          }}
        />

        {/* Top bar accent */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            background: isUp
              ? 'linear-gradient(90deg, var(--accent-green), transparent)'
              : 'linear-gradient(90deg, var(--accent-red), transparent)',
          }}
        />

        {/* Icon */}
        <div
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            fontSize: '1.6rem',
            opacity: 0.25,
          }}
        >
          {metric.icon}
        </div>

        {/* Label */}
        <div className="qs-card-label">{metric.label}</div>
        <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginBottom: 8 }}>
          {metric.subLabel}
        </div>

        {/* Value */}
        <div className="qs-card-value">{metric.value}</div>

        {/* Change */}
        <div
          className={`qs-card-change ${isUp ? 'up' : 'down'}`}
          style={{ marginTop: 8 }}
        >
          {isUp ? <ArrowUpOutlined style={{ fontSize: 10 }} /> : <ArrowDownOutlined style={{ fontSize: 10 }} />}
          {metric.change}
          <span style={{ opacity: 0.7, marginLeft: 4, fontSize: '0.7rem' }}>({metric.changeAbs})</span>
        </div>
      </div>
    </Tooltip>
  );
};

export default MarketOverview;
