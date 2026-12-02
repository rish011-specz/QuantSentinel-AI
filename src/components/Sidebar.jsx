import React, { useEffect, useState } from 'react';
import { Layout, Menu } from 'antd';
import {
  DashboardOutlined,
  StockOutlined,
  RobotOutlined,
  LineChartOutlined,
  SafetyOutlined,
  BellOutlined,
  SettingOutlined,
  FundOutlined,
  ThunderboltOutlined,
  GlobalOutlined,
  BookOutlined,
  WarningOutlined,
  ExperimentOutlined,
  BarChartOutlined,
} from '@ant-design/icons';

const { Sider } = Layout;

const menuItems = [
  { key: 'dashboard', icon: <DashboardOutlined />, label: 'Dashboard' },
  { key: 'markets', icon: <StockOutlined />, label: 'Markets' },
  { key: 'portfolio', icon: <FundOutlined />, label: 'Portfolio' },
  { key: 'paper', icon: <ExperimentOutlined />, label: 'Practice Trading' },
  { key: 'ai-signals', icon: <RobotOutlined />, label: 'AI Signals' },
  { key: 'analytics', icon: <LineChartOutlined />, label: 'Analytics' },
  { key: 'consensus', icon: <ThunderboltOutlined />, label: 'Consensus' },
  { key: 'review', icon: <BookOutlined />, label: 'Signal Review' },
  { key: 'prediction', icon: <RobotOutlined />, label: 'AI Prediction' },
  { key: 'backtest', icon: <BarChartOutlined />, label: 'Backtest' },
  { key: 'risk', icon: <SafetyOutlined />, label: 'Risk Manager' },
  { type: 'divider' },
  { key: 'screener', icon: <ThunderboltOutlined />, label: 'Stock Screener' },
  { key: 'global', icon: <GlobalOutlined />, label: 'Global Markets' },
  { key: 'alerts', icon: <BellOutlined />, label: 'Alerts' },
  { type: 'divider' },
  { key: 'guide', icon: <BookOutlined />, label: 'Guide' },
  { key: 'caution', icon: <WarningOutlined />, label: 'Caution' },
  { key: 'settings', icon: <SettingOutlined />, label: 'Settings' },
];

// NSE regular session: Monday to Friday, 9:15 to 15:30 India time. Holidays are not checked.
function isNseSessionOpen() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value;
  const weekday = get('weekday');
  const minutes = Number(get('hour')) * 60 + Number(get('minute'));
  return weekday !== 'Sat' && weekday !== 'Sun' && minutes >= 9 * 60 + 15 && minutes <= 15 * 60 + 30;
}

const Sidebar = ({ collapsed, selectedKey, onSelect }) => {
  const [open, setOpen] = useState(isNseSessionOpen());

  useEffect(() => {
    const timer = setInterval(() => setOpen(isNseSessionOpen()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Sider
      collapsible
      collapsed={collapsed}
      trigger={null}
      width={240}
      collapsedWidth={64}
      className="qs-sidebar"
      style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}
    >
      {/* Logo */}
      <div className="qs-logo">
        {collapsed ? (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div className="qs-logo-icon">⚡</div>
          </div>
        ) : (
          <div className="qs-logo-text">
            <div className="qs-logo-icon">⚡</div>
            <div>
              <div className="qs-logo-name">QuantSentinel</div>
              <span className="qs-logo-tag">AI Trading Intelligence</span>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <Menu
        mode="inline"
        selectedKeys={[selectedKey]}
        items={menuItems}
        onClick={({ key }) => onSelect(key)}
        inlineCollapsed={collapsed}
        style={{ flex: 1, border: 'none', background: 'transparent' }}
      />

      {/* Market status footer */}
      {!collapsed && (
        <div className="qs-sidebar-footer">
          <div className="qs-market-status">
            <div
              className="qs-status-dot"
              style={open ? undefined : { background: '#8c8c8c', animation: 'none' }}
            />
            <div>
              <div className="qs-status-label">NSE session {open ? 'open' : 'closed'}</div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>NSE · BSE · 9:15–15:30 IST</div>
            </div>
          </div>
          <div style={{ marginTop: 8, fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            Prices are end-of-day closes, not live
          </div>
        </div>
      )}
    </Sider>
  );
};

export default Sidebar;