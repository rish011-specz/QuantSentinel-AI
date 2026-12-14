import React, { useEffect, useState, useCallback } from 'react';
import { Tag, Divider, Button } from 'antd';
import { API_URL } from '../../services/config';

const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasSpeechRec = !!SpeechRecognitionAPI;
const hasSpeechSyn = !!window.speechSynthesis;
const hasNotification = 'Notification' in window;
const hasLocalStorage = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return true; } catch { return false; } })();

const NODE_HEALTH_URLS = [`${API_URL}/api/health`, '/api/health'];
const FASTAPI_HEALTH_URLS = [`${API_URL}/api/ml/health`, '/api/ml/health'];

async function fetchJson(url, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function checkService(urls) {
  let lastError = 'No response';
  for (const url of urls) {
    try {
      const r = await fetchJson(url);
      if (r.ok && r.data && typeof r.data === 'object') return { state: 'connected', url, status: r.status, data: r.data };
      lastError = r.ok ? 'Non-JSON response from ' + url : 'HTTP ' + r.status + ' from ' + url;
    } catch (err) {
      lastError = err && err.name === 'AbortError' ? 'Timed out: ' + url : 'Unreachable: ' + url;
    }
  }
  return { state: 'down', error: lastError };
}

// Finds the first key containing "upstox" anywhere in the health response.
function findUpstox(data) {
  if (!data || typeof data !== 'object') return undefined;
  for (const [key, value] of Object.entries(data)) {
    if (/upstox/i.test(key)) return { key, value };
    if (value && typeof value === 'object') {
      const inner = findUpstox(value);
      if (inner) return inner;
    }
  }
  return undefined;
}

function formatValue(value) {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  try { return JSON.stringify(value); } catch { return 'unknown'; }
}

function StatusRow({ label, ok, okText, failText }) {
  return (
    <div className="qs-settings-row" style={{ marginBottom: 10 }}>
      <span className="qs-settings-row-label">{label}</span>
      <Tag color={ok ? 'green' : 'orange'}>{ok ? (okText || '✅ Supported') : (failText || '⚠️ Not Supported')}</Tag>
    </div>
  );
}

function ServiceRow({ label, result }) {
  let tag;
  if (!result) tag = <Tag>Checking…</Tag>;
  else if (result.state === 'connected') tag = <Tag color="green">Connected</Tag>;
  else tag = <Tag color="red">Not Connected</Tag>;
  return (
    <div className="qs-settings-row">
      <span className="qs-settings-row-label">{label}</span>
      {tag}
    </div>
  );
}

export default function AboutSettings() {
  const [node, setNode] = useState(null);
  const [fastapi, setFastapi] = useState(null);

  const runChecks = useCallback(async () => {
    setNode(null);
    setFastapi(null);
    const [n, f] = await Promise.all([checkService(NODE_HEALTH_URLS), checkService(FASTAPI_HEALTH_URLS)]);
    setNode(n);
    setFastapi(f);
  }, []);

  useEffect(() => { runChecks(); }, [runChecks]);

  const upstox =
    (node && node.state === 'connected' && findUpstox(node.data)) ||
    (fastapi && fastapi.state === 'connected' && findUpstox(fastapi.data)) ||
    undefined;

  const checking = !node || !fastapi;

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">ℹ️ About & Diagnostics</div>
        <div className="qs-settings-section-desc">App info, connection status, and browser feature support.</div>
      </div>

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Application</div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">App Name</span><span>QuantSentinel-AI</span></div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Version</span><span>v1.0.0</span></div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Built With</span><span>React 18 + Vite 6 + Ant Design 5</span></div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Connection Status</div>
        <ServiceRow label="Backend API (Node)" result={node} />
        <ServiceRow label="Analytics API (FastAPI)" result={fastapi} />
        <div className="qs-settings-row">
          <span className="qs-settings-row-label">Upstox EOD Data</span>
          {checking ? (
            <Tag>Checking…</Tag>
          ) : upstox ? (
            <Tag color="blue">{formatValue(upstox.value)}</Tag>
          ) : (
            <Tag color="orange">Status not reported by backend</Tag>
          )}
        </div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Live Tick Data</span><Tag color="orange">Not Connected — End-of-Day Only</Tag></div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Broker Integration</span><Tag color="red">Not Implemented</Tag></div>

        <div style={{ marginTop: 8 }}>
          <Button size="small" onClick={runChecks} loading={checking}>Re-check connections</Button>
        </div>

        {node && node.state === 'connected' && (
          <pre style={{ marginTop: 8, fontSize: 12, whiteSpace: 'pre-wrap', opacity: 0.8 }}>
            {'Node ' + node.url + ':\n' + formatValue(node.data)}
          </pre>
        )}
        {node && node.state === 'down' && (
          <div style={{ marginTop: 8, fontSize: 12, opacity: 0.8 }}>Node: {node.error}</div>
        )}
        {fastapi && fastapi.state === 'connected' && (
          <pre style={{ marginTop: 8, fontSize: 12, whiteSpace: 'pre-wrap', opacity: 0.8 }}>
            {'FastAPI ' + fastapi.url + ':\n' + formatValue(fastapi.data)}
          </pre>
        )}
        {fastapi && fastapi.state === 'down' && (
          <div style={{ marginTop: 8, fontSize: 12, opacity: 0.8 }}>FastAPI: {fastapi.error}</div>
        )}

        <div className="qs-settings-notice qs-settings-notice--info" style={{ marginTop: 8 }}>
          Prices are end-of-day closes, not live ticks. No broker is connected. This is an educational tool, not financial advice.
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Browser Feature Support</div>
        <StatusRow label="Speech Recognition (voice commands)" ok={hasSpeechRec} failText="⚠️ Not Supported — use Chrome/Edge" />
        <StatusRow label="Speech Synthesis (spoken responses)" ok={hasSpeechSyn} failText="⚠️ Not Supported" />
        <StatusRow label="Browser Notifications" ok={hasNotification} />
        <StatusRow label="localStorage (settings persistence)" ok={hasLocalStorage} failText="⚠️ Unavailable — settings won't persist" />
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Upcoming Features (Not Yet Implemented)</div>
        <ul className="qs-about-list">
          <li>Real broker / paper trading API integration</li>
          <li>Live market data subscription (WebSocket feed)</li>
          <li>Backend authentication and user accounts</li>
          <li>"Hey Quanty" continuous wake-phrase listening</li>
          <li>Mobile / PWA support</li>
        </ul>
      </div>
    </div>
  );
}