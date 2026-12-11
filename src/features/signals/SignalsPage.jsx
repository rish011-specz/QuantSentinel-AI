// src/features/signals/SignalsPage.jsx
// AI Signals — rule-based technical signal scanner

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Card, Table, Tag, Button, Space, Row, Col, Typography, Drawer,
  Alert, Skeleton, Empty, Input, Select, Progress, Badge, Tooltip,
  Descriptions, Divider, Spin, theme,
} from 'antd';
import {
  SearchOutlined, ThunderboltOutlined, ReloadOutlined,
  RiseOutlined, FallOutlined, MinusOutlined,
  InfoCircleOutlined, RobotOutlined, BarChartOutlined,
  CheckCircleOutlined, WarningOutlined, CloseCircleOutlined,
} from '@ant-design/icons';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, BarChart, Bar, Legend,
} from 'recharts';
import { fetchScanStatus, startScan, fetchStockSignal, requestExplanation } from './signalsApi';
import { FeedbackButtons } from '../feedback/FeedbackPage';

const { Title, Text, Paragraph } = Typography;

// ── Helpers ──
const INR = (v) => v == null ? '—' : Number(v).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const NUM = (v, d = 2) => v == null ? '—' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: d });

const BIAS_COLOR = { bullish: '#00c853', bearish: '#ff3d5a', neutral: '#faad14', unavailable: '#8c8c8c' };
const BIAS_ICON = {
  bullish: <RiseOutlined />,
  bearish: <FallOutlined />,
  neutral: <MinusOutlined />,
  unavailable: <WarningOutlined />,
};

// ── Disclaimer ──
const Disclaimer = ({ asOf }) => (
  <Alert
    type="info"
    showIcon
    icon={<InfoCircleOutlined />}
    message={
      <span>
        Educational information only. Based on end-of-day prices{asOf ? ` as of ${asOf}` : ''}.{' '}
        <strong>Not investment advice.</strong>
      </span>
    }
    style={{ marginBottom: 16 }}
  />
);

// ═══════════════════════════════════════════════════════════════
// ── Main page ──
export default function SignalsPage() {
  const { token } = theme.useToken();
  const [scanState, setScanState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [biasFilter, setBiasFilter] = useState('all');
  const pollRef = useRef(null);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSymbol, setDrawerSymbol] = useState(null);
  const [stockDetail, setStockDetail] = useState(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [explanation, setExplanation] = useState(null);
  const [explaining, setExplaining] = useState(false);

  // ── Fetch scan status ──
  const refreshStatus = useCallback(async () => {
    try {
      const data = await fetchScanStatus();
      setScanState(data);
      setError(null);
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    }
  }, []);

  // ── Initial load ──
  useEffect(() => {
    setLoading(true);
    refreshStatus().finally(() => setLoading(false));
  }, [refreshStatus]);

  // ── Polling while scanning ──
  useEffect(() => {
    if (scanning) {
      pollRef.current = setInterval(async () => {
        const data = await refreshStatus();
        if (data && data.status === 'done') {
          setScanning(false);
        }
      }, 2000);
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [scanning, refreshStatus]);

  // ── Start scan ──
  const handleScan = async (force = false) => {
    try {
      setError(null);
      const result = await startScan(force);
      if (result.started) {
        setScanning(true);
        // Immediately refresh to show scanning status
        await refreshStatus();
      } else {
        // Cache is fresh or scan already running — just refresh
        await refreshStatus();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // ── Open stock drawer ──
  const openDrawer = async (symbol) => {
    setDrawerSymbol(symbol);
    setDrawerOpen(true);
    setStockDetail(null);
    setExplanation(null);
    setStockLoading(true);
    try {
      const data = await fetchStockSignal(symbol);
      setStockDetail(data);
    } catch (err) {
      setStockDetail({ error: err.message });
    } finally {
      setStockLoading(false);
    }
  };

  // ── Explain with Quanty ──
  const handleExplain = async () => {
    if (!drawerSymbol) return;
    setExplaining(true);
    try {
      const data = await requestExplanation(drawerSymbol);
      setExplanation(data);
    } catch (err) {
      setExplanation({ explanation: `Could not generate explanation: ${err.message}`, aiGenerated: false });
    } finally {
      setExplaining(false);
    }
  };

  // ── Filter + search results ──
  const results = scanState?.results || [];
  const filtered = results.filter(r => {
    if (biasFilter !== 'all' && r.bias !== biasFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return r.symbol.toLowerCase().includes(q) || (r.name || '').toLowerCase().includes(q);
    }
    return true;
  });

  // ── Summary counts ──
  const counts = { bullish: 0, bearish: 0, neutral: 0, unavailable: 0 };
  for (const r of results) counts[r.bias] = (counts[r.bias] || 0) + 1;
  const strongest = {
    bullish: results.filter(r => r.bias === 'bullish').sort((a, b) => b.score - a.score)[0],
    bearish: results.filter(r => r.bias === 'bearish').sort((a, b) => a.score - b.score)[0],
  };

  const latestAsOf = results.length > 0 ? results[0]?.asOf : null;
  const isScanning = scanState?.status === 'scanning' || scanning;

  // ── Table columns ──
  const columns = [
    {
      title: 'Symbol',
      dataIndex: 'symbol',
      key: 'symbol',
      sorter: (a, b) => a.symbol.localeCompare(b.symbol),
      render: (sym, record) => (
        <Button type="link" onClick={() => openDrawer(sym)} style={{ padding: 0, fontWeight: 600 }}>
          {sym}
        </Button>
      ),
    },
    {
      title: 'Company',
      dataIndex: 'name',
      key: 'name',
      responsive: ['md'],
      ellipsis: true,
    },
    {
      title: 'Price',
      dataIndex: 'close',
      key: 'close',
      sorter: (a, b) => (a.close || 0) - (b.close || 0),
      render: (v) => INR(v),
    },
    {
      title: 'Bias',
      dataIndex: 'bias',
      key: 'bias',
      sorter: (a, b) => a.score - b.score,
      render: (bias) => (
        <Tag
          icon={BIAS_ICON[bias]}
          color={bias === 'bullish' ? 'success' : bias === 'bearish' ? 'error' : bias === 'neutral' ? 'warning' : 'default'}
        >
          {bias === 'unavailable' ? 'Unavailable' : `${bias.charAt(0).toUpperCase() + bias.slice(1)} bias`}
        </Tag>
      ),
    },
    {
      title: 'Score',
      dataIndex: 'score',
      key: 'score',
      sorter: (a, b) => a.score - b.score,
      render: (v) => <span style={{ color: v > 0 ? '#00c853' : v < 0 ? '#ff3d5a' : token.colorTextSecondary, fontWeight: 600 }}>{v > 0 ? '+' : ''}{v}</span>,
    },
    {
      title: 'Strength',
      dataIndex: 'strength',
      key: 'strength',
      responsive: ['lg'],
    },
    {
      title: 'RSI',
      key: 'rsi',
      responsive: ['lg'],
      render: (_, r) => NUM(r.indicators?.rsi),
    },
    {
      title: 'As Of',
      dataIndex: 'asOf',
      key: 'asOf',
      responsive: ['xl'],
    },
  ];

  // ── Render ──
  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        <Skeleton active paragraph={{ rows: 8 }} />
      </div>
    );
  }

  return (
    <div style={{ padding: '16px 24px 24px', maxWidth: 1400, margin: '0 auto' }}>
      {/* Header */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Col>
          <Space align="baseline">
            <ThunderboltOutlined style={{ fontSize: 24, color: token.colorPrimary }} />
            <Title level={3} style={{ margin: 0 }}>AI Signals</Title>
          </Space>
          <Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
            Rule-based technical analysis scanner · End-of-day data · Educational only
          </Paragraph>
        </Col>
        <Col>
          <Space>
            <Button
              type="primary"
              icon={isScanning ? <Spin size="small" /> : <BarChartOutlined />}
              onClick={() => handleScan(false)}
              disabled={isScanning}
            >
              {isScanning ? 'Scanning…' : results.length > 0 ? 'Rescan' : 'Scan Market'}
            </Button>
            {results.length > 0 && (
              <Tooltip title="Force rescan (ignore cache)">
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => handleScan(true)}
                  disabled={isScanning}
                />
              </Tooltip>
            )}
          </Space>
        </Col>
      </Row>

      <Disclaimer asOf={latestAsOf} />

      {error && (
        <Alert type="error" message={error} closable onClose={() => setError(null)} style={{ marginBottom: 16 }} />
      )}

      {/* Scan progress */}
      {isScanning && scanState && (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Space direction="vertical" style={{ width: '100%' }}>
            <Text>Scanning {scanState.done}/{scanState.total} stocks…</Text>
            <Progress
              percent={scanState.total > 0 ? Math.round(scanState.done / scanState.total * 100) : 0}
              status="active"
              strokeColor={token.colorPrimary}
            />
            {scanState.failed?.length > 0 && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Failed: {scanState.failed.map(f => f.symbol).join(', ')}
              </Text>
            )}
          </Space>
        </Card>
      )}

      {/* Summary cards */}
      {results.length > 0 && (
        <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
          <Col xs={12} sm={6}>
            <Card size="small" hoverable onClick={() => setBiasFilter(biasFilter === 'bullish' ? 'all' : 'bullish')}
              style={{ borderColor: biasFilter === 'bullish' ? '#00c853' : undefined }}>
              <Space>
                <RiseOutlined style={{ color: '#00c853', fontSize: 20 }} />
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#00c853' }}>{counts.bullish}</div>
                  <div style={{ fontSize: 12, color: token.colorTextSecondary }}>Bullish</div>
                </div>
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" hoverable onClick={() => setBiasFilter(biasFilter === 'neutral' ? 'all' : 'neutral')}
              style={{ borderColor: biasFilter === 'neutral' ? '#faad14' : undefined }}>
              <Space>
                <MinusOutlined style={{ color: '#faad14', fontSize: 20 }} />
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#faad14' }}>{counts.neutral}</div>
                  <div style={{ fontSize: 12, color: token.colorTextSecondary }}>Neutral</div>
                </div>
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small" hoverable onClick={() => setBiasFilter(biasFilter === 'bearish' ? 'all' : 'bearish')}
              style={{ borderColor: biasFilter === 'bearish' ? '#ff3d5a' : undefined }}>
              <Space>
                <FallOutlined style={{ color: '#ff3d5a', fontSize: 20 }} />
                <div>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#ff3d5a' }}>{counts.bearish}</div>
                  <div style={{ fontSize: 12, color: token.colorTextSecondary }}>Bearish</div>
                </div>
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={6}>
            <Card size="small">
              <Space direction="vertical" size={0}>
                {strongest.bullish && (
                  <Text style={{ fontSize: 12 }}>
                    <RiseOutlined style={{ color: '#00c853' }} /> Strongest: <strong>{strongest.bullish.symbol}</strong> (+{strongest.bullish.score})
                  </Text>
                )}
                {strongest.bearish && (
                  <Text style={{ fontSize: 12 }}>
                    <FallOutlined style={{ color: '#ff3d5a' }} /> Weakest: <strong>{strongest.bearish.symbol}</strong> ({strongest.bearish.score})
                  </Text>
                )}
              </Space>
            </Card>
          </Col>
        </Row>
      )}

      {/* Filters + search */}
      {results.length > 0 && (
        <Row gutter={12} style={{ marginBottom: 12 }}>
          <Col xs={24} sm={12} md={8}>
            <Input
              prefix={<SearchOutlined />}
              placeholder="Search symbol or company…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              allowClear
            />
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Select
              value={biasFilter}
              onChange={setBiasFilter}
              style={{ width: '100%' }}
              options={[
                { value: 'all', label: 'All biases' },
                { value: 'bullish', label: 'Bullish' },
                { value: 'neutral', label: 'Neutral' },
                { value: 'bearish', label: 'Bearish' },
                { value: 'unavailable', label: 'Unavailable' },
              ]}
            />
          </Col>
        </Row>
      )}

      {/* Results table */}
      {results.length > 0 ? (
        <Card styles={{ body: { padding: 0 } }}>
          <Table
            dataSource={filtered}
            columns={columns}
            rowKey="symbol"
            size="middle"
            pagination={{ pageSize: 20, showSizeChanger: false, showTotal: (t) => `${t} stocks` }}
            onRow={(record) => ({ onClick: () => openDrawer(record.symbol), style: { cursor: 'pointer' } })}
          />
        </Card>
      ) : !isScanning ? (
        <Card style={{ textAlign: 'center', padding: 48 }}>
          <Empty
            image={<ThunderboltOutlined style={{ fontSize: 48, color: token.colorTextDisabled }} />}
            description={
              <Space direction="vertical" size={4}>
                <Text>No scan results yet</Text>
                <Text type="secondary" style={{ fontSize: 13 }}>
                  Click "Scan Market" to analyse stocks using rule-based technical indicators
                </Text>
              </Space>
            }
          >
            <Button type="primary" icon={<BarChartOutlined />} onClick={() => handleScan(false)}>
              Scan Market
            </Button>
          </Empty>
        </Card>
      ) : null}

      {/* Scan metadata */}
      {scanState?.finishedAt && !isScanning && (
        <div style={{ marginTop: 8, textAlign: 'right' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Last scan: {new Date(scanState.finishedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
            {scanState.failed?.length > 0 && ` · ${scanState.failed.length} failed`}
          </Text>
        </div>
      )}

      {/* ── Stock detail drawer ── */}
      <Drawer
        title={drawerSymbol ? `${drawerSymbol} — Signal Detail` : 'Signal Detail'}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={Math.min(720, window.innerWidth - 32)}
        destroyOnHidden
      >
        {stockLoading ? (
          <Skeleton active paragraph={{ rows: 12 }} />
        ) : stockDetail?.error ? (
          <Alert type="error" message={stockDetail.error} />
        ) : stockDetail?.signal ? (
          <StockDetailContent
            signal={stockDetail.signal}
            chart={stockDetail.chart}
            explanation={explanation}
            explaining={explaining}
            onExplain={handleExplain}
            token={token}
          />
        ) : (
          <Empty description="No data" />
        )}
      </Drawer>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ── Stock detail inside the drawer ──
function StockDetailContent({ signal, chart, explanation, explaining, onExplain, token }) {
  const s = signal;
  return (
    <div>
      <Disclaimer asOf={s.asOf} />

      {/* Bias badge */}
      <Space style={{ marginBottom: 16 }}>
        <Tag
          icon={BIAS_ICON[s.bias]}
          color={s.bias === 'bullish' ? 'success' : s.bias === 'bearish' ? 'error' : s.bias === 'neutral' ? 'warning' : 'default'}
          style={{ fontSize: 16, padding: '4px 12px' }}
        >
          {s.bias === 'unavailable' ? 'Unavailable' : `${s.bias.charAt(0).toUpperCase() + s.bias.slice(1)} bias`}
        </Tag>
        <Text style={{ fontSize: 20, fontWeight: 700, color: s.score > 0 ? '#00c853' : s.score < 0 ? '#ff3d5a' : token.colorText }}>
          Score: {s.score > 0 ? '+' : ''}{s.score}
        </Text>
        <Text type="secondary">({s.strength})</Text>
      </Space>

      {/* Price + name */}
      <Descriptions column={{ xs: 1, sm: 2 }} size="small" style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Name">{s.name}</Descriptions.Item>
        <Descriptions.Item label="Price">{INR(s.close)}</Descriptions.Item>
        <Descriptions.Item label="Data quality">
          {s.dataQuality?.enough
            ? <Tag icon={<CheckCircleOutlined />} color="success">{s.dataQuality.candles} candles</Tag>
            : <Tag icon={<CloseCircleOutlined />} color="error">Only {s.dataQuality?.candles} candles</Tag>
          }
        </Descriptions.Item>
        <Descriptions.Item label="As of">{s.asOf}</Descriptions.Item>
      </Descriptions>

      {/* Chart */}
      {chart && chart.length > 0 && (
        <>
          <Divider orientation="left" orientationMargin={0}>Price &amp; Moving Averages</Divider>
          <div style={{ width: '100%', height: 280, marginBottom: 8 }}>
            <ResponsiveContainer>
              <LineChart data={chart} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={token.colorBorderSecondary} />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} />
                <RechartsTooltip
                  contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: 8 }}
                  formatter={(v, name) => [name === 'close' ? INR(v) : NUM(v), name.toUpperCase()]}
                />
                <Legend />
                <Line type="monotone" dataKey="close" stroke={token.colorPrimary} dot={false} strokeWidth={2} name="Close" />
                <Line type="monotone" dataKey="sma20" stroke="#faad14" dot={false} strokeWidth={1} strokeDasharray="3 3" name="SMA 20" />
                <Line type="monotone" dataKey="sma50" stroke="#00c853" dot={false} strokeWidth={1} strokeDasharray="5 5" name="SMA 50" />
                <Line type="monotone" dataKey="sma200" stroke="#ff3d5a" dot={false} strokeWidth={1} strokeDasharray="8 4" name="SMA 200" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Volume */}
          <div style={{ width: '100%', height: 100, marginBottom: 16 }}>
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ top: 0, right: 10, left: 10, bottom: 0 }}>
                <XAxis dataKey="date" tick={false} />
                <YAxis tick={{ fontSize: 10 }} />
                <Bar dataKey="volume" fill={token.colorPrimary} opacity={0.3} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      {/* Indicators */}
      {s.indicators && Object.keys(s.indicators).length > 0 && (
        <>
          <Divider orientation="left" orientationMargin={0}>Indicators</Divider>
          <Descriptions column={{ xs: 2, sm: 3 }} size="small" bordered style={{ marginBottom: 16 }}>
            <Descriptions.Item label="SMA 20">{NUM(s.indicators.sma20)}</Descriptions.Item>
            <Descriptions.Item label="SMA 50">{NUM(s.indicators.sma50)}</Descriptions.Item>
            <Descriptions.Item label="SMA 200">{NUM(s.indicators.sma200)}</Descriptions.Item>
            <Descriptions.Item label="RSI (14)">{NUM(s.indicators.rsi)}</Descriptions.Item>
            <Descriptions.Item label="MACD">{NUM(s.indicators.macdLine)}</Descriptions.Item>
            <Descriptions.Item label="Signal">{NUM(s.indicators.macdSignal)}</Descriptions.Item>
            <Descriptions.Item label="BB Upper">{NUM(s.indicators.bbUpper)}</Descriptions.Item>
            <Descriptions.Item label="BB Lower">{NUM(s.indicators.bbLower)}</Descriptions.Item>
            <Descriptions.Item label="ATR">{NUM(s.indicators.atr)}</Descriptions.Item>
            <Descriptions.Item label="ATR %">{s.indicators.atrPercent != null ? `${s.indicators.atrPercent}%` : '—'}</Descriptions.Item>
            <Descriptions.Item label="Avg Vol (20)">{NUM(s.indicators.avgVolume20, 0)}</Descriptions.Item>
            <Descriptions.Item label="Volume">{NUM(s.indicators.volume, 0)}</Descriptions.Item>
            <Descriptions.Item label="52W High">{INR(s.indicators.week52High)}</Descriptions.Item>
            <Descriptions.Item label="52W Low">{INR(s.indicators.week52Low)}</Descriptions.Item>
            <Descriptions.Item label="Dist High">{s.indicators.distFromHighPct != null ? `${s.indicators.distFromHighPct}%` : '—'}</Descriptions.Item>
          </Descriptions>
        </>
      )}

      {/* Rules that fired */}
      {s.reasons?.length > 0 && (
        <>
          <Divider orientation="left" orientationMargin={0}>Rules</Divider>
          <div style={{ marginBottom: 16 }}>
            {s.reasons.map((r, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', marginBottom: 8, gap: 8 }}>
                <Tag
                  color={r.effect > 0 ? 'success' : r.effect < 0 ? 'error' : 'default'}
                  style={{ minWidth: 36, textAlign: 'center', flexShrink: 0 }}
                >
                  {r.effect > 0 ? `+${r.effect}` : r.effect}
                </Tag>
                <div>
                  <Text strong style={{ fontSize: 13 }}>{r.rule}</Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 12 }}>{r.text}</Text>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Historical context */}
      {s.historicalContext && (
        <>
          <Divider orientation="left" orientationMargin={0}>Historical Context</Divider>
          {s.historicalContext.available ? (
            <Alert
              type="info"
              showIcon
              message={
                <span>
                  In the past, when {s.symbol} showed a <strong>{s.historicalContext.bias}</strong> bias,
                  the price was higher 20 trading days later in <strong>{s.historicalContext.positiveOutcomePct}%</strong> of cases
                  ({s.historicalContext.samples} instances).
                </span>
              }
              description={s.historicalContext.disclaimer}
              style={{ marginBottom: 16 }}
            />
          ) : (
            <Alert
              type="warning"
              showIcon
              message={s.historicalContext.reason}
              style={{ marginBottom: 16 }}
            />
          )}
        </>
      )}

      {/* Quanty explain button */}
      <Divider orientation="left" orientationMargin={0}>Ask Quanty</Divider>
      <Button
        icon={<RobotOutlined />}
        onClick={onExplain}
        loading={explaining}
        disabled={explaining}
        style={{ marginBottom: 12 }}
      >
        {explaining ? 'Generating…' : 'Explain this signal'}
      </Button>

      {explanation && (
        <Card
          size="small"
          style={{
            background: token.colorBgElevated,
            border: `1px solid ${token.colorBorder}`,
          }}
        >
          <Space style={{ marginBottom: 8 }}>
            <RobotOutlined style={{ color: token.colorPrimary }} />
            <Text strong>Quanty</Text>
            {!explanation.aiGenerated && <Tag>Template</Tag>}
          </Space>
          <Paragraph style={{ whiteSpace: 'pre-wrap', fontSize: 13, margin: 0 }}>
            {explanation.explanation}
          </Paragraph>
        </Card>
      )}

      {s.bias && s.bias !== 'unavailable' && (
        <>
          <Divider orientation="left" orientationMargin={0}>Human-in-the-Loop Signal Review</Divider>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
            Do you agree with this {s.bias} bias signal for {s.symbol}? Saved to Signal Review.
          </Text>
          <FeedbackButtons symbol={s.symbol} bias={s.bias} />
        </>
      )}
    </div>
  );
}
