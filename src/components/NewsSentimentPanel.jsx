import React from 'react';
import { newsData } from '../data/sampleData';

const sentimentConfig = {
  positive: { emoji: '📈', label: 'Bullish', className: 'positive' },
  negative: { emoji: '📉', label: 'Bearish', className: 'negative' },
  neutral: { emoji: '➡️', label: 'Neutral', className: 'neutral' },
};

const SentimentBar = ({ score }) => {
  const pct = ((score + 1) / 2) * 100;
  const color = score > 0.2 ? 'var(--accent-green)' : score < -0.2 ? 'var(--accent-red)' : 'var(--text-muted)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
      <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', minWidth: 60 }}>
        Sentiment Score
      </div>
      <div
        style={{
          flex: 1,
          height: 4,
          background: 'var(--bg-elevated)',
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            background: color,
            borderRadius: 2,
            transition: 'width 0.8s ease',
          }}
        />
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color, minWidth: 35 }}>
        {score > 0 ? '+' : ''}{score.toFixed(2)}
      </div>
    </div>
  );
};

const NewsSentimentPanel = () => {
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
      {/* Header */}
      <div className="qs-section-header" style={{ marginBottom: 16 }}>
        <div className="qs-section-title">
          📰 News Sentiment
        </div>
        <span className="qs-sample-badge">⚠ Sample</span>
      </div>

      {/* Aggregate Sentiment Summary */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 16,
          padding: '10px 12px',
          background: 'rgba(0,230,118,0.05)',
          border: '1px solid rgba(0,230,118,0.15)',
          borderRadius: 8,
        }}
      >
        {[
          { label: 'Bullish', count: newsData.filter(n => n.sentiment === 'positive').length, color: 'var(--accent-green)' },
          { label: 'Bearish', count: newsData.filter(n => n.sentiment === 'negative').length, color: 'var(--accent-red)' },
          { label: 'Neutral', count: newsData.filter(n => n.sentiment === 'neutral').length, color: 'var(--text-muted)' },
        ].map(item => (
          <div key={item.label} style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 700, color: item.color }}>
              {item.count}
            </div>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {item.label}
            </div>
          </div>
        ))}
      </div>

      {/* News Items */}
      <div style={{ maxHeight: 360, overflowY: 'auto', paddingRight: 4 }}>
        {newsData.map((item) => {
          const config = sentimentConfig[item.sentiment];
          return (
            <div key={item.id} className="qs-news-item">
              {/* Ticker + Sentiment badge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: 'var(--accent-cyan)',
                    background: 'rgba(0,212,255,0.08)',
                    padding: '1px 6px',
                    borderRadius: 4,
                  }}
                >
                  {item.ticker}
                </span>
                <span className={`qs-news-sentiment-badge ${config.className}`}>
                  {config.emoji} {config.label}
                </span>
              </div>

              {/* Headline */}
              <div className="qs-news-headline">{item.headline}</div>

              {/* Sentiment Bar */}
              <SentimentBar score={item.score} />

              {/* Meta */}
              <div className="qs-news-meta" style={{ marginTop: 6 }}>
                {item.source} · {item.time} · Sample headline
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default NewsSentimentPanel;
