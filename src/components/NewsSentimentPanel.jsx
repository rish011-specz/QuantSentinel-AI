import React, { useEffect, useState } from 'react';

// Real news sentiment: headlines from Google News, scored by FinBERT (Python service).
// Start the service first:  cd ml-service ; uvicorn main:app --port 8000
const ML_URL = 'http://localhost:8000';

const COMPANIES = [
  { ticker: 'RELIANCE', name: 'Reliance Industries', must: 'reliance' },
  { ticker: 'TCS', name: 'Tata Consultancy Services', must: 'tcs,tata consultancy' },
  { ticker: 'HDFCBANK', name: 'HDFC Bank', must: 'hdfc' },
  { ticker: 'INFY', name: 'Infosys', must: 'infosys,infy' },
  { ticker: 'ICICIBANK', name: 'ICICI Bank', must: 'icici' },
  { ticker: 'SBIN', name: 'State Bank of India', must: 'sbi,state bank' },
];

const sentimentConfig = {
  positive: { emoji: '\u{1F4C8}', label: 'Bullish', className: 'positive' },
  negative: { emoji: '\u{1F4C9}', label: 'Bearish', className: 'negative' },
  neutral: { emoji: '\u27A1\uFE0F', label: 'Neutral', className: 'neutral' },
};

function timeAgo(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const hours = Math.max(0, Math.round((Date.now() - t) / 3600000));
  if (hours < 1) return 'just now';
  if (hours < 24) return hours + 'h ago';
  return Math.round(hours / 24) + 'd ago';
}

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
  const [company, setCompany] = useState(COMPANIES[0]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const url = `${ML_URL}/sentiment?company=${encodeURIComponent(company.name)}&must=${encodeURIComponent(company.must)}&limit=10`;
    fetch(url, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Service error ' + res.status);
        return res.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setData(null);
        setError('Sentiment service is not running. Start it with: cd ml-service, then uvicorn main:app --port 8000');
        setLoading(false);
      });
    return () => controller.abort();
  }, [company]);

  const counts = data?.counts || { positive: 0, negative: 0, neutral: 0 };
  const items = data?.items || [];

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
          {'\u{1F4F0}'} News Sentiment
        </div>
        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>FinBERT | Google News</span>
      </div>

      {/* Company picker */}
      <select
        value={company.ticker}
        onChange={(e) => setCompany(COMPANIES.find((c) => c.ticker === e.target.value))}
        style={{
          width: '100%',
          marginBottom: 12,
          padding: '6px 8px',
          background: 'var(--bg-elevated)',
          color: 'inherit',
          border: '1px solid var(--border-card)',
          borderRadius: 6,
        }}
      >
        {COMPANIES.map((c) => (
          <option key={c.ticker} value={c.ticker}>{c.name} ({c.ticker})</option>
        ))}
      </select>

      {loading && (
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '12px 0' }}>
          Loading headlines and scoring them with FinBERT (the first call can take a minute)...
        </div>
      )}

      {error && (
        <div style={{ fontSize: '0.8rem', color: 'var(--accent-red)', padding: '12px 0' }}>{error}</div>
      )}

      {!loading && !error && data && (
        <>
          {/* Overall result */}
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 8 }}>
            Overall (last 7 days, {data.headlines} headlines): <strong>{data.label}</strong>
            {' '}({data.score > 0 ? '+' : ''}{Number(data.score).toFixed(2)})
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
              { label: 'Bullish', count: counts.positive, color: 'var(--accent-green)' },
              { label: 'Bearish', count: counts.negative, color: 'var(--accent-red)' },
              { label: 'Neutral', count: counts.neutral, color: 'var(--text-muted)' },
            ].map((item) => (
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

          {items.length === 0 && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {data.note || 'No recent headlines found.'}
            </div>
          )}

          {/* News Items */}
          <div style={{ maxHeight: 360, overflowY: 'auto', paddingRight: 4 }}>
            {items.map((item, idx) => {
              const config = sentimentConfig[item.label] || sentimentConfig.neutral;
              return (
                <div key={idx} className="qs-news-item">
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
                      {company.ticker}
                    </span>
                    <span className={`qs-news-sentiment-badge ${config.className}`}>
                      {config.emoji} {config.label}
                    </span>
                  </div>

                  <div className="qs-news-headline">
                    {item.link ? (
                      <a href={item.link} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
                        {item.headline}
                      </a>
                    ) : (
                      item.headline
                    )}
                  </div>

                  <SentimentBar score={item.score} />

                  <div className="qs-news-meta" style={{ marginTop: 6 }}>
                    {item.source} | {timeAgo(item.published)}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', marginTop: 10 }}>
            Headline sentiment from the FinBERT model. For learning only. Not investment advice.
          </div>
        </>
      )}
    </div>
  );
};

export default NewsSentimentPanel;
