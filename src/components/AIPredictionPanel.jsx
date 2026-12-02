import React from 'react';
import { Progress, Tooltip } from 'antd';
import { RobotOutlined, ExperimentOutlined } from '@ant-design/icons';
import { aiPredictions } from '../data/sampleData';

const signalColors = {
  buy: 'var(--accent-green)',
  sell: 'var(--accent-red)',
  hold: 'var(--accent-gold)',
};

const AIPredictionPanel = () => {
  return (
    <div
      style={{
        background: 'var(--gradient-card)',
        border: '1px solid var(--border-card)',
        borderRadius: 'var(--radius-lg)',
        padding: '20px',
        boxShadow: 'var(--shadow-card)',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Background glow */}
      <div
        style={{
          position: 'absolute',
          top: -40,
          right: -40,
          width: 160,
          height: 160,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(156,39,176,0.08) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      {/* Header */}
      <div className="qs-ai-header" style={{ marginBottom: 14 }}>
        <div className="qs-ai-icon">🤖</div>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
            AI Signal Engine
          </div>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
            Simulated predictions
          </div>
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <span className="qs-sample-badge">⚠ Sample</span>
        </div>
      </div>

      {/* Model info strip */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 16,
          padding: '8px 12px',
          background: 'rgba(156,39,176,0.07)',
          border: '1px solid rgba(156,39,176,0.2)',
          borderRadius: 8,
          flexWrap: 'wrap',
        }}
      >
        {[
          { label: 'Model', value: 'QS-Alpha v3.2' },
          { label: 'Accuracy', value: '73.4%' },
          { label: 'Updated', value: '15m ago' },
        ].map(info => (
          <div key={info.label} style={{ marginRight: 16 }}>
            <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {info.label}
            </div>
            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
              {info.value}
            </div>
          </div>
        ))}
      </div>

      {/* Predictions */}
      {aiPredictions.map((pred) => (
        <Tooltip
          key={pred.symbol}
          title={`${pred.reason} — Target: ${pred.target} in ${pred.timeframe} — NOT financial advice`}
          placement="left"
        >
          <div className="qs-prediction-item">
            {/* Signal dot */}
            <div
              className={`qs-prediction-signal ${pred.action}`}
            />

            {/* Symbol */}
            <div className="qs-prediction-symbol">{pred.symbol}</div>

            {/* Action badge */}
            <div className={`qs-prediction-action ${pred.action}`}>
              {pred.action.toUpperCase()}
            </div>

            {/* Confidence bar */}
            <div className="qs-prediction-confidence" style={{ flex: 1 }}>
              <div className="qs-confidence-label">Confidence: {pred.confidence}%</div>
              <Progress
                percent={pred.confidence}
                showInfo={false}
                strokeColor={signalColors[pred.action]}
                trailColor="rgba(255,255,255,0.05)"
                size="small"
              />
            </div>

            {/* Target */}
            <div style={{ textAlign: 'right', minWidth: 60 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Target</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 600, color: signalColors[pred.action] }}>
                {pred.target}
              </div>
            </div>
          </div>
        </Tooltip>
      ))}

      {/* Disclaimer */}
      <div className="qs-disclaimer">
        <ExperimentOutlined style={{ marginRight: 4 }} />
        ⚠️ <strong>DISCLAIMER:</strong> All AI signals are <strong>simulated sample data</strong> for demonstration only.
        This is <strong>NOT financial advice</strong>. Do not use for real trading decisions.
      </div>
    </div>
  );
};

export default AIPredictionPanel;
