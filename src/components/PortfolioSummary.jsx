import React from 'react';
import { portfolioStats } from '../data/sampleData';
import { ArrowUpOutlined, ArrowDownOutlined, WalletOutlined } from '@ant-design/icons';

const PortfolioSummary = () => {
  const isPositive = portfolioStats.dayPnL.startsWith('+');

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, rgba(22,119,255,0.15) 0%, rgba(0,212,255,0.08) 100%)',
        border: '1px solid rgba(22,119,255,0.3)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 4px 24px rgba(22,119,255,0.1)',
      }}
    >
      {/* Background pattern */}
      <div
        style={{
          position: 'absolute',
          top: -30,
          right: -30,
          width: 200,
          height: 200,
          borderRadius: '50%',
          border: '1px solid rgba(22,119,255,0.1)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: -60,
          right: -60,
          width: 280,
          height: 280,
          borderRadius: '50%',
          border: '1px solid rgba(22,119,255,0.06)',
          pointerEvents: 'none',
        }}
      />

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        {/* Portfolio Value */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <WalletOutlined style={{ color: 'var(--accent-cyan)', fontSize: 14 }} />
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 600 }}>
              Total Portfolio Value
            </span>
            <span className="qs-sample-badge">⚠ Sample</span>
          </div>
          <div
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '2rem',
              fontWeight: 800,
              color: 'var(--text-primary)',
              lineHeight: 1.2,
            }}
          >
            {portfolioStats.totalValue}
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Day P&L:</span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  color: isPositive ? 'var(--accent-green)' : 'var(--accent-red)',
                }}
              >
                {isPositive ? <ArrowUpOutlined style={{ fontSize: 10 }} /> : <ArrowDownOutlined style={{ fontSize: 10 }} />}
                {' '}{portfolioStats.dayPnL} ({portfolioStats.dayPnLPct})
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Total Return:</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-green)' }}>
                {portfolioStats.totalReturn} ({portfolioStats.totalReturnPct})
              </span>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {[
            { label: 'Positions', value: portfolioStats.positions, icon: '📊' },
            { label: 'Cash', value: portfolioStats.cashBalance, icon: '💵' },
          ].map(stat => (
            <div key={stat.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.2rem', marginBottom: 2 }}>{stat.icon}</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {stat.value}
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PortfolioSummary;
