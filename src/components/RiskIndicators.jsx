import React from 'react';
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { riskData, sectorData } from '../data/sampleData';

const riskColorMap = {
  low: 'var(--accent-green)',
  medium: 'var(--accent-gold)',
  high: 'var(--accent-orange)',
  critical: 'var(--accent-red)',
};

const radarData = [
  { subject: 'Beta', score: 62 },
  { subject: 'VaR', score: 38 },
  { subject: 'Sharpe', score: 75 },
  { subject: 'Drawdown', score: 41 },
  { subject: 'Correlation', score: 72 },
  { subject: 'Liquidity', score: 18 },
];

const RiskIndicators = () => {
  return (
    <div
      style={{
        background: 'var(--gradient-card)',
        border: '1px solid var(--border-card)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="qs-section-header" style={{ marginBottom: 16 }}>
        <div className="qs-section-title">
          🛡️ Risk Indicators
        </div>
        <span className="qs-sample-badge">⚠ Sample</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {/* Risk Bars */}
        <div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Portfolio Risk Metrics
          </div>
          {riskData.map((item) => {
            const pct = (item.value / item.max) * 100;
            const color = riskColorMap[item.color];
            return (
              <div key={item.label} className="qs-risk-item">
                <div className="qs-risk-label">{item.label}</div>
                <div className="qs-risk-bar">
                  <div
                    className="qs-risk-fill"
                    style={{
                      width: `${Math.min(pct, 100)}%`,
                      background: color,
                      boxShadow: `0 0 8px ${color}55`,
                    }}
                  />
                </div>
                <div className="qs-risk-value" style={{ color }}>
                  {item.display}
                </div>
              </div>
            );
          })}

          {/* Risk Level Legend */}
          <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
            {[
              { label: 'Low', color: 'var(--accent-green)' },
              { label: 'Medium', color: 'var(--accent-gold)' },
              { label: 'High', color: 'var(--accent-orange)' },
              { label: 'Critical', color: 'var(--accent-red)' },
            ].map(l => (
              <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: l.color }} />
                <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{l.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Radar Chart + Sector Performance */}
        <div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Risk Radar
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(22,119,255,0.15)" />
              <PolarAngleAxis
                dataKey="subject"
                tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
              />
              <Radar
                name="Risk"
                dataKey="score"
                stroke="#1677ff"
                fill="#1677ff"
                fillOpacity={0.2}
                strokeWidth={1.5}
              />
              <RechartsTooltip
                contentStyle={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-card)',
                  borderRadius: 8,
                  fontSize: '0.75rem',
                  color: 'var(--text-primary)',
                }}
              />
            </RadarChart>
          </ResponsiveContainer>

          {/* Sector Performance */}
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Sector Heatmap
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              {sectorData.map(sector => {
                const isUp = sector.change >= 0;
                return (
                  <div
                    key={sector.sector}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: isUp ? 'rgba(0,230,118,0.07)' : 'rgba(255,61,90,0.07)',
                      border: `1px solid ${isUp ? 'rgba(0,230,118,0.2)' : 'rgba(255,61,90,0.2)'}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>{sector.sector}</span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: isUp ? 'var(--accent-green)' : 'var(--accent-red)',
                      }}
                    >
                      {isUp ? '+' : ''}{sector.change}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RiskIndicators;
