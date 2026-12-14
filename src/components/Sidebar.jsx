import React, { useEffect, useState } from 'react';
import { Drawer, Layout, Menu } from 'antd';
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
  DeploymentUnitOutlined,
  AuditOutlined,
  CheckSquareOutlined,
  MessageOutlined,
  BulbOutlined,
  ReadOutlined,
  UserOutlined,
  RadarChartOutlined,
  ThunderboltFilled,
  ApiOutlined,
} from '@ant-design/icons';
import { useSettings } from '../context/SettingsContext';

const { Sider } = Layout;

const navigationSections = [
  {
    key: 'overview',
    label: 'Overview',
    children: [{ key: 'dashboard', icon: <DashboardOutlined />, label: 'Dashboard' }],
  },
  {
    key: 'market-intelligence',
    label: 'Market Intelligence',
    children: [
      { key: 'markets', icon: <StockOutlined />, label: 'Market Overview' },
      { key: 'stock-terminal', icon: <LineChartOutlined />, label: 'Stock Terminal' },
      { key: 'screener', icon: <ThunderboltOutlined />, label: 'Stock Screener' },
      { key: 'global', icon: <GlobalOutlined />, label: 'Global Markets' },
      { key: 'alerts', icon: <BellOutlined />, label: 'Alerts' },
      { key: 'watchlist', icon: <FundOutlined />, label: 'Watchlist' },
      { key: 'news-sentiment', icon: <LineChartOutlined />, label: 'News Sentiment' },
    ],
  },
  {
    key: 'ai-intelligence',
    label: 'AI Intelligence',
    children: [
      { key: 'consensus', icon: <DeploymentUnitOutlined />, label: 'AI Consensus' },
      { key: 'assistant', icon: <MessageOutlined />, label: 'Quanty' },
      { key: 'prediction', icon: <BulbOutlined />, label: 'AI Prediction' },
      { key: 'risk', icon: <RadarChartOutlined />, label: 'Risk Analysis' },
    ],
  },
  {
    key: 'portfolio',
    label: 'Portfolio',
    children: [
      { key: 'portfolio', icon: <FundOutlined />, label: 'Portfolio Management' },
      { key: 'paper', icon: <ExperimentOutlined />, label: 'Paper Trading' },
      { key: 'real-broker', icon: <ApiOutlined />, label: 'Real Broker (Read-Only)' },
      { key: 'trading-academy', icon: <BookOutlined />, label: 'Trading Academy' },
      { key: 'execution', icon: <SafetyOutlined />, label: 'Compliant Execution' },
      { key: 'ai-signals', icon: <RobotOutlined />, label: 'Trade Signals' },
    ],
  },
  {
    key: 'analytics',
    label: 'Analytics',
    children: [
      { key: 'backtest', icon: <BarChartOutlined />, label: 'Backtesting (Basic)' },
      { key: 'backtest-v2', icon: <FundOutlined />, label: 'Backtesting V2' },
      { key: 'analytics', icon: <LineChartOutlined />, label: 'Analytics' },
    ],
  },
  {
    key: 'learning-feedback',
    label: 'Learning & Feedback',
    children: [
      { key: 'review', icon: <AuditOutlined />, label: 'Feedback & HITL Learning' },
      { key: 'guide', icon: <ReadOutlined />, label: 'Guide' },
      { key: 'caution', icon: <WarningOutlined />, label: 'Caution' },
    ],
  },
  {
    key: 'system',
    label: 'System',
    children: [
      { key: 'progress', icon: <CheckSquareOutlined />, label: 'Project Progress' },
      { key: 'settings', icon: <SettingOutlined />, label: 'Settings' },
      { key: 'profile', icon: <UserOutlined />, label: 'Profile' },
    ],
  },
];

function getMenuItems(assistantEnabled) {
  return navigationSections
    .map((section) => ({
      type: 'group',
      label: <span className="qs-nav-group-label">{section.label}</span>,
      children: section.children
        .filter((item) => assistantEnabled || item.key !== 'assistant')
        .map((item) => ({ ...item, title: item.label })),
    }))
    .filter((section) => section.children.length > 0);
}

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

function SidebarNavigation({ collapsed, selectedKey, onSelect, assistantEnabled }) {
  return (
    <Menu
      className="qs-sidebar-menu"
      mode="inline"
      selectedKeys={[selectedKey]}
      items={getMenuItems(assistantEnabled)}
      onClick={({ key }) => onSelect(key)}
      inlineCollapsed={collapsed}
    />
  );
}

function SidebarBrand({ collapsed }) {
  return (
    <div className="qs-logo">
      {collapsed ? (
        <div className="qs-logo-collapsed">
          <div className="qs-logo-icon" aria-label="QuantSentinel-AI"><ThunderboltFilled /></div>
        </div>
      ) : (
        <div className="qs-logo-text">
          <div className="qs-logo-icon"><ThunderboltFilled /></div>
          <div>
            <div className="qs-logo-name">QuantSentinel-AI</div>
            <span className="qs-logo-tag">AI Trading Intelligence</span>
          </div>
        </div>
      )}
    </div>
  );
}

function MarketStatus({ open }) {
  return (
    <div className="qs-sidebar-footer">
      <div className="qs-market-status">
        <div
          className="qs-status-dot"
          style={open ? undefined : { background: '#8c8c8c', animation: 'none' }}
        />
        <div>
          <div className="qs-status-label">NSE session {open ? 'open' : 'closed'}</div>
          <div className="qs-market-hours">NSE · BSE · 9:15–15:30 IST</div>
        </div>
      </div>
      <div className="qs-market-disclaimer">Prices are end-of-day closes, not live</div>
    </div>
  );
}

const Sidebar = ({ collapsed, selectedKey, onSelect, mobileOpen, onMobileClose }) => {
  const [open, setOpen] = useState(isNseSessionOpen());
  const { settings } = useSettings();

  useEffect(() => {
    const timer = setInterval(() => setOpen(isNseSessionOpen()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      <Sider
        collapsed={collapsed}
        trigger={null}
        width={252}
        collapsedWidth={68}
        className="qs-sidebar"
        aria-label="Primary navigation"
      >
        <SidebarBrand collapsed={collapsed} />
        <div className="qs-sidebar-nav">
          <SidebarNavigation
            collapsed={collapsed}
            selectedKey={selectedKey}
            onSelect={onSelect}
            assistantEnabled={settings.assistantEnabled}
          />
        </div>
        {!collapsed && <MarketStatus open={open} />}
      </Sider>

      <Drawer
        className="qs-sidebar-drawer"
        placement="left"
        width={292}
        open={mobileOpen}
        onClose={onMobileClose}
        title={<SidebarBrand collapsed={false} />}
        aria-label="Primary navigation"
        destroyOnHidden={false}
        styles={{ body: { padding: 0, display: 'flex', flexDirection: 'column' } }}
      >
        <div className="qs-sidebar-nav qs-sidebar-nav--drawer">
          <SidebarNavigation
            collapsed={false}
            selectedKey={selectedKey}
            assistantEnabled={settings.assistantEnabled}
            onSelect={(key) => {
              onSelect(key);
              onMobileClose();
            }}
          />
        </div>
        <MarketStatus open={open} />
      </Drawer>
    </>
  );
};

export default Sidebar;