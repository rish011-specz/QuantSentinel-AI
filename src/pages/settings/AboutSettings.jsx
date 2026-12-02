import React from 'react';
import { Tag, Divider } from 'antd';

const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasSpeechRec = !!SpeechRecognitionAPI;
const hasSpeechSyn = !!window.speechSynthesis;
const hasNotification = 'Notification' in window;
const hasLocalStorage = (() => { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return true; } catch { return false; } })();

function StatusRow({ label, ok, okText, failText }) {
  return (
    <div className="qs-settings-row" style={{ marginBottom: 10 }}>
      <span className="qs-settings-row-label">{label}</span>
      <Tag color={ok ? 'green' : 'orange'}>{ok ? (okText || '✅ Supported') : (failText || '⚠️ Not Supported')}</Tag>
    </div>
  );
}

export default function AboutSettings() {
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
        <div className="qs-settings-row"><span className="qs-settings-row-label">Data Mode</span><Tag color="orange">Sample / Demo Data</Tag></div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Connection Status</div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Backend API</span><Tag color="red">Not Connected</Tag></div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Live Market Data</span><Tag color="orange">Not Connected — Sample Only</Tag></div>
        <div className="qs-settings-row"><span className="qs-settings-row-label">Broker Integration</span><Tag color="red">Not Implemented</Tag></div>
        <div className="qs-settings-notice qs-settings-notice--info" style={{ marginTop: 8 }}>
          All data shown is simulated. No real market prices, broker APIs, or live feeds are active. Do not use for real trading decisions.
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
          <li>AI model integration (LLM for Quanty answers)</li>
          <li>"Hey Quanty" continuous wake-phrase listening</li>
          <li>Portfolio position tracking with real P&amp;L</li>
          <li>Mobile / PWA support</li>
        </ul>
      </div>
    </div>
  );
}
