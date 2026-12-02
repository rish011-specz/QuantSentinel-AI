import React, { useState } from 'react';
import { Button, Space, Divider, Alert, Switch, message, Modal, Row, Col } from 'antd';
import { DownloadOutlined, DeleteOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

export default function SecuritySettings() {
  const { settings, updateSettings, exportSettings } = useSettings();
  const [sessionTimeout, setSessionTimeout] = useState(settings.sessionTimeout ?? false);

  const handleExportData = () => {
    exportSettings();
  };

  const handleClearData = () => {
    Modal.confirm({
      title: 'Clear All Local Data?',
      icon: <ExclamationCircleOutlined />,
      content: 'This will remove all locally stored preferences. This action cannot be undone.',
      okText: 'Clear Data',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: () => {
        try {
          localStorage.clear();
          message.success('Local data cleared. Reload the page to reset.');
        } catch {
          message.error('Failed to clear data.');
        }
      },
    });
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">🔒 Security & Privacy</div>
        <div className="qs-settings-section-desc">Session, data, and privacy preferences.</div>
      </div>

      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 24 }}
        message="No Authentication Backend"
        description="QuantSentinel-AI does not currently have a real login system. Password management, two-factor authentication, and OAuth are not implemented. The options below are informational or apply to local data only."
      />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Local Session</div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Auto-timeout session</div>
            <div className="qs-settings-row-desc">Not implemented — no real session management exists.</div>
          </div>
          <Switch disabled checked={false} />
        </div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Remember preferences on this device</div>
            <div className="qs-settings-row-desc">Settings are always persisted to localStorage.</div>
          </div>
          <Switch checked={true} disabled />
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Data & Privacy</div>
        <div className="qs-settings-notice qs-settings-notice--info">
          ℹ️ QuantSentinel-AI stores only your UI preferences locally. No passwords, API keys, or financial data are stored in localStorage.
        </div>
        <Space style={{ marginTop: 16 }} wrap>
          <Button icon={<DownloadOutlined />} onClick={handleExportData}>
            Export My Settings (JSON)
          </Button>
          <Button icon={<DeleteOutlined />} danger onClick={handleClearData}>
            Clear All Local Data
          </Button>
        </Space>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Passwords & Authentication</div>
        <div className="qs-settings-notice qs-settings-notice--warning">
          ⚠️ Password change, 2FA setup, and linked account management require a backend that is not yet implemented. These features will appear here once an authentication service is connected.
        </div>
        <Space style={{ marginTop: 12 }}>
          <Button disabled title="Backend not connected">Change Password</Button>
          <Button disabled title="Backend not connected">Enable 2FA</Button>
        </Space>
      </div>
    </div>
  );
}
