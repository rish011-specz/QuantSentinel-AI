import React, { useState } from 'react';
import { Menu } from 'antd';
import {
  SettingOutlined,
  BgColorsOutlined,
  UserOutlined,
  LockOutlined,
  BarChartOutlined,
  BellOutlined,
  RobotOutlined,
  DatabaseOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import GeneralSettings from './settings/GeneralSettings';
import AppearanceSettings from './settings/AppearanceSettings';
import AccountSettings from './settings/AccountSettings';
import SecuritySettings from './settings/SecuritySettings';
import MarketDataSettings from './settings/MarketDataSettings';
import NotificationsSettings from './settings/NotificationsSettings';
import VoiceAssistantSettings from './settings/VoiceAssistantSettings';
import DataStorageSettings from './settings/DataStorageSettings';
import AboutSettings from './settings/AboutSettings';

const SECTIONS = [
  { key: 'general', icon: <SettingOutlined />, label: 'General', component: GeneralSettings },
  { key: 'appearance', icon: <BgColorsOutlined />, label: 'Appearance', component: AppearanceSettings },
  { key: 'account', icon: <UserOutlined />, label: 'Account & Profile', component: AccountSettings },
  { key: 'security', icon: <LockOutlined />, label: 'Security & Privacy', component: SecuritySettings },
  { key: 'market', icon: <BarChartOutlined />, label: 'Market Data & Trading', component: MarketDataSettings },
  { key: 'notifications', icon: <BellOutlined />, label: 'Notifications & Alerts', component: NotificationsSettings },
  { key: 'voice', icon: <RobotOutlined />, label: 'Voice & AI Assistant', component: VoiceAssistantSettings },
  { key: 'data', icon: <DatabaseOutlined />, label: 'Data & Storage', component: DataStorageSettings },
  { key: 'about', icon: <InfoCircleOutlined />, label: 'About & Diagnostics', component: AboutSettings },
];

export default function SettingsPage({ onNavigate }) {
  const [activeKey, setActiveKey] = useState('general');
  const ActiveComponent = SECTIONS.find(s => s.key === activeKey)?.component || GeneralSettings;

  return (
    <div className="qs-content qs-settings-page fade-in">
      <div className="qs-settings-header">
        <div className="qs-settings-page-title">⚙️ Settings</div>
        <div className="qs-settings-page-subtitle">Configure your QuantSentinel-AI experience</div>
      </div>

      <div className="qs-settings-layout">
        {/* Left Nav */}
        <div className="qs-settings-nav">
          <Menu
            mode="inline"
            selectedKeys={[activeKey]}
            onClick={({ key }) => setActiveKey(key)}
            items={SECTIONS.map(s => ({ key: s.key, icon: s.icon, label: s.label }))}
            style={{ background: 'transparent', border: 'none' }}
          />
        </div>

        {/* Right Content */}
        <div className="qs-settings-content">
          <ActiveComponent onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
}
