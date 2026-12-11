import React, { useState } from 'react';
import { Switch, Button, Space, Divider, message, Slider, Row, Col, Alert } from 'antd';
import { BellOutlined, SoundOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

const NOTIF_STORAGE_KEY = 'qs_notif_history_v1';

function loadNotifHistory() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function NotificationsSettings() {
  const { settings, updateSetting, updateSettings } = useSettings();
  const [notifHistory, setNotifHistory] = useState(() => loadNotifHistory());

  const saveHistory = (items) => {
    setNotifHistory(items);
    try { localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(items)); } catch { }
  };

  const requestBrowserPermission = async () => {
    if (!('Notification' in window)) {
      message.error('Browser notifications are not supported in this browser.');
      return;
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      updateSetting('browserNotifications', true);
      message.success('Browser notifications enabled!');
      new Notification('QuantSentinel-AI', { body: 'Notifications are now active.' });
    } else {
      updateSetting('browserNotifications', false);
      message.warning('Browser notification permission was denied.');
    }
  };

  const sendTestNotification = () => {
    if (!settings.inAppNotifications) {
      message.warning('In-app notifications are disabled.');
      return;
    }
    const text = 'Test notification from QuantSentinel-AI';
    message.info({
      content: `🔔 ${text}`,
      duration: 4,
    });
    const entry = {
      id: Date.now(),
      text,
      time: new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST',
    };
    saveHistory([entry, ...notifHistory].slice(0, 20));
  };

  const clearHistory = () => {
    saveHistory([]);
    message.success('Notification history cleared');
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">🔔 Notifications & Alerts</div>
        <div className="qs-settings-section-desc">Control which notifications you receive and how they are delivered.</div>
      </div>

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">In-App Notifications</div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Enable In-App Notifications</div>
            <div className="qs-settings-row-desc">Show toast messages for alerts and system events.</div>
          </div>
          <Switch checked={settings.inAppNotifications} onChange={v => updateSetting('inAppNotifications', v)} />
        </div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Price Alerts</div>
            <div className="qs-settings-row-desc">Notify when a price threshold is crossed.</div>
          </div>
          <Switch checked={settings.priceAlerts} onChange={v => updateSetting('priceAlerts', v)} disabled={!settings.inAppNotifications} />
        </div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">AI Signal Alerts</div>
            <div className="qs-settings-row-desc">Notify when a new AI signal is generated.</div>
          </div>
          <Switch checked={settings.aiSignalAlerts} onChange={v => updateSetting('aiSignalAlerts', v)} disabled={!settings.inAppNotifications} />
        </div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Risk Warnings</div>
            <div className="qs-settings-row-desc">Notify on portfolio risk threshold breaches.</div>
          </div>
          <Switch checked={settings.riskWarnings} onChange={v => updateSetting('riskWarnings', v)} disabled={!settings.inAppNotifications} />
        </div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">System Notifications</div>
            <div className="qs-settings-row-desc">App updates and connection status.</div>
          </div>
          <Switch checked={settings.systemNotifications} onChange={v => updateSetting('systemNotifications', v)} disabled={!settings.inAppNotifications} />
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Sound</div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Sound Notifications</div>
            <div className="qs-settings-row-desc">Play a sound for alerts (browser audio required).</div>
          </div>
          <Switch checked={settings.soundNotifications} onChange={v => updateSetting('soundNotifications', v)} />
        </div>
        {settings.soundNotifications && (
          <div style={{ marginTop: 12 }}>
            <div className="qs-settings-row-label" style={{ marginBottom: 8 }}>Volume: {settings.soundVolume}%</div>
            <Slider
              min={0} max={100}
              value={settings.soundVolume}
              onChange={v => updateSetting('soundVolume', v)}
              style={{ maxWidth: 300 }}
            />
          </div>
        )}
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Browser Notifications</div>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Browser notifications require explicit permission from your browser. They will appear even when the app is in the background."
        />
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Browser Notifications</div>
            <div className="qs-settings-row-desc">
              Status: {settings.browserNotifications ? '✅ Enabled' : '❌ Not enabled'}
            </div>
          </div>
          <Button size="small" onClick={requestBrowserPermission}>
            {settings.browserNotifications ? 'Re-request Permission' : 'Enable Browser Notifications'}
          </Button>
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Test & History</div>
        <Space wrap>
          <Button icon={<BellOutlined />} onClick={sendTestNotification}>Send Test Notification</Button>
          <Button onClick={clearHistory} disabled={notifHistory.length === 0}>Clear Notification History</Button>
        </Space>
        {notifHistory.length > 0 && (
          <div className="qs-notif-history">
            {notifHistory.map(n => (
              <div key={n.id} className="qs-notif-history-item">
                <span>{n.text}</span>
                <span className="qs-notif-history-time">{n.time}</span>
              </div>
            ))}
          </div>
        )}
        {notifHistory.length === 0 && (
          <div className="qs-settings-hint" style={{ marginTop: 12 }}>No notification history.</div>
        )}
      </div>
    </div>
  );
}
