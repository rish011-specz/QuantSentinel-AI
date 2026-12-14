import React, { useState, useRef } from 'react';
import { Button, Space, Divider, message, Modal, Alert, Input } from 'antd';
import { DownloadOutlined, UploadOutlined, DeleteOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

export default function DataStorageSettings() {
  const { exportSettings, importSettings, resetToDefaults } = useSettings();
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const fileInputRef = useRef(null);

  const onImport = () => {
    if (!importText.trim()) { message.warning('Paste your settings JSON first.'); return; }
    const ok = importSettings(importText);
    if (ok) { setImportModalOpen(false); setImportText(''); }
  };

  const onFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setImportText(ev.target.result);
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmReset = () => {
    Modal.confirm({
      title: 'Reset All Settings to Defaults?',
      icon: <ExclamationCircleOutlined />,
      content: 'All your preferences will be erased and restored to factory defaults. This cannot be undone.',
      okText: 'Reset to Defaults',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: resetToDefaults,
    });
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">💾 Data & Storage</div>
        <div className="qs-settings-section-desc">Export, import, and reset your application preferences.</div>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 24 }}
        message="Privacy Note"
        description="Only non-sensitive UI preferences are stored in localStorage. No passwords, API keys, tokens, or financial credentials are ever stored locally."
      />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Export Settings</div>
        <p className="qs-settings-hint">Download your preferences as a JSON file. You can use this to restore settings on another device.</p>
        <Button icon={<DownloadOutlined />} onClick={exportSettings} style={{ marginTop: 8 }}>
          Export Settings JSON
        </Button>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Import Settings</div>
        <p className="qs-settings-hint">Restore settings from a previously exported JSON file. Unknown or sensitive-looking keys will be ignored.</p>
        <Space style={{ marginTop: 8 }} wrap>
          <Button icon={<UploadOutlined />} onClick={() => setImportModalOpen(true)}>
            Import Settings JSON
          </Button>
          <Button onClick={() => fileInputRef.current?.click()}>
            Choose File…
          </Button>
        </Space>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={onFileSelect}
        />
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Reset to Defaults</div>
        <p className="qs-settings-hint">Erase all saved preferences and restore factory defaults.</p>
        <Button danger icon={<DeleteOutlined />} onClick={confirmReset} style={{ marginTop: 8 }}>
          Reset to Defaults
        </Button>
      </div>

      <Modal
        title="Import Settings JSON"
        open={importModalOpen}
        onOk={onImport}
        onCancel={() => { setImportModalOpen(false); setImportText(''); }}
        okText="Import"
        destroyOnHidden
      >
        <p style={{ color: 'var(--text-secondary)', marginBottom: 12 }}>
          Paste your exported settings JSON below. Only recognized preference keys will be applied.
        </p>
        <Input.TextArea
          rows={10}
          value={importText}
          onChange={e => setImportText(e.target.value)}
          placeholder='{"assistantName": "Quanty", ...}'
          style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
        />
      </Modal>
    </div>
  );
}
