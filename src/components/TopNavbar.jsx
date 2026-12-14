import React, { useEffect, useState } from 'react';
import { Avatar, Badge, Button, Dropdown, Layout, Switch, Tag, Tooltip, Typography, theme } from 'antd';
import {
  MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined, SettingOutlined,
  BookOutlined, WarningOutlined, BellOutlined, InfoCircleOutlined,
} from '@ant-design/icons';
import { useSettings } from '../context/SettingsContext';
import { fetchIndices } from '../features/marketdata/dataApi';
import { fetchAlerts } from '../services/portfolioApi';

const { Header } = Layout;
const { Text } = Typography;

const TITLES = {
  dashboard: 'Dashboard',
  assistant: 'Quanty AI',
  markets: 'Markets',
  portfolio: 'Portfolio',
  'ai-signals': 'AI Signals',
  consensus: 'AI Consensus',
  review: 'Feedback & Continual Learning',
  analytics: 'Analytics',
  risk: 'Risk Analysis',
  screener: 'Stock Screener',
  global: 'Global Markets',
  alerts: 'Alerts',
  guide: 'Guide',
  'trading-academy': 'Trading Academy',
  paper: 'Paper Trading',
  'real-broker': 'Real Broker (Read-Only)',
  execution: 'Compliant Execution',
  backtest: 'Backtest (Basic)',
  'backtest-v2': 'Backtest V2',
  prediction: 'AI Prediction',
  'news-sentiment': 'News Sentiment',
  watchlist: 'Watchlist',
  profile: 'My profile',
  caution: 'Caution',
  progress: 'Project Progress',
  settings: 'Settings',
};

const TEN_MINUTES = 10 * 60 * 1000;

const hasRealName = (name) => Boolean(name && name.trim() && name.trim() !== 'Demo User');

const TopNavbar = ({ collapsed, onToggle, selectedKey, onNavigate, isMobile = false }) => {
  const { token } = theme.useToken();
  const { settings, updateSetting } = useSettings();
  const [indices, setIndices] = useState([]);
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetchIndices()
        .then((data) => {
          if (!cancelled) setIndices(data.indices.filter((index) => index.available));
        })
        .catch(() => {
          if (!cancelled) setIndices([]);
        });
      fetchAlerts()
        .then((data) => {
          if (!cancelled && Array.isArray(data?.alerts)) setAlerts(data.alerts);
        })
        .catch(() => {
          if (!cancelled) setAlerts([]);
        });
    };
    load();
    const timer = setInterval(load, TEN_MINUTES);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  const realName = hasRealName(settings.profileName);
  const displayName = realName ? settings.profileName.trim() : 'Your profile';
  const email = settings.profileEmail && settings.profileEmail !== 'demo@quantsentinel.ai' ? settings.profileEmail : null;

  const menuItems = [
    {
      type: 'group',
      label: (
        <div>
          <Text strong>{displayName}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {email ?? 'Create your profile'}
            </Text>
          </div>
        </div>
      ),
      children: [
        { key: 'profile', icon: <UserOutlined />, label: 'My profile' },
        { key: 'settings', icon: <SettingOutlined />, label: 'Settings' },
      ],
    },
    { type: 'divider' },
    { key: 'guide', icon: <BookOutlined />, label: 'Guide' },
    { key: 'caution', icon: <WarningOutlined />, label: 'Caution' },
    { type: 'divider' },
    { key: 'broker', label: 'Connect a broker (not available yet)', disabled: true },
    { key: 'privacy', label: 'Your data stays on this computer', disabled: true },
  ];

  return (
    <Header
      style={{
        height: 'var(--header-height)',
        lineHeight: 'normal',
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '0 20px',
        background: token.colorBgContainer,
        borderBottom: `1px solid ${token.colorBorderSecondary}`,
      }}
    >
      <Button
        type="text"
        className="qs-nav-toggle"
        aria-label={isMobile ? 'Open navigation menu' : collapsed ? 'Expand navigation' : 'Collapse navigation'}
        onClick={onToggle}
        icon={isMobile || collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
      />

      <div style={{ minWidth: 0 }}>
        <Text strong style={{ fontSize: 16 }}>
          {TITLES[selectedKey] ?? 'QuantSentinel'}
        </Text>
        <div>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {today}
          </Text>
        </div>
      </div>

      <div
        className="qs-ticker-strip"
        style={{
          flex: 1,
          display: 'flex',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          justifyContent: 'flex-end',
        }}
      >
        {indices.map((index) => (
          <span key={index.id} style={{ fontSize: 12 }}>
            <Text type="secondary">{index.label} </Text>
            <Text strong>{Number(index.close).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text>{' '}
            <Text style={{ color: index.changePercent < 0 ? token.colorError : token.colorSuccess }}>
              {index.changePercent > 0 ? '+' : ''}
              {index.changePercent}%
            </Text>
          </span>
        ))}
        {indices.length > 0 && (
          <Tooltip
            title="Last close of each index (end of day, not live)"
            placement="left"
            trigger={['hover', 'focus']}
            styles={{ root: { maxWidth: 280, zIndex: 1080 } }}
          >
            <span
              className="qs-ticker-info"
              role="note"
              aria-label="Index values are end-of-day closes, not live"
              tabIndex={0}
            >
              <InfoCircleOutlined aria-hidden="true" />
            </span>
          </Tooltip>
        )}
      </div>

      <Switch
        checked={settings.theme === 'dark'}
        onChange={(checked) => updateSetting('theme', checked ? 'dark' : 'light')}
        checkedChildren="Dark"
        unCheckedChildren="Light"
      />

      {(() => {
        const triggered = alerts.filter((a) => a.status === 'triggered');
        const notifItems = alerts.length === 0
          ? [{ key: 'empty', label: <Text type="secondary">No saved alerts. Manage them on Alerts.</Text>, disabled: true }]
          : alerts.slice(0, 6).map((a) => ({
              key: `alert-${a.id}`,
              label: (
                <div style={{ maxWidth: 260, whiteSpace: 'normal' }}>
                  <Tag color={a.status === 'triggered' ? 'red' : a.status === 'ok' ? 'green' : 'default'}>
                    {a.status === 'triggered' ? 'Triggered' : a.status === 'ok' ? 'OK' : a.status}
                  </Tag>
                  <Text strong style={{ fontSize: 12 }}>{a.symbol ? `${a.symbol}: ` : ''}{a.label}</Text>
                  <div><Text type="secondary" style={{ fontSize: 11 }}>{a.message}</Text></div>
                </div>
              ),
            }));
        notifItems.push({ type: 'divider' });
        notifItems.push({ key: 'alerts', label: <Button type="link" size="small" style={{ padding: 0 }}>Open Alerts page</Button> });

        return (
          <Dropdown
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: notifItems,
              onClick: ({ key }) => {
                if (key === 'alerts' || key.startsWith('alert-')) onNavigate?.('alerts');
              },
            }}
          >
            <Tooltip title={triggered.length > 0 ? `${triggered.length} triggered alert(s)` : 'Alerts & notifications'}>
              <Badge count={triggered.length} size="small">
                <BellOutlined style={{ fontSize: 18, cursor: 'pointer', color: token.colorText }} />
              </Badge>
            </Tooltip>
          </Dropdown>
        );
      })()}

      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        menu={{
          items: menuItems,
          onClick: ({ key }) => {
            if (key !== 'broker' && key !== 'privacy') onNavigate?.(key);
          },
        }}
      >
        <Avatar
          style={{ background: token.colorPrimary, flexShrink: 0, cursor: 'pointer' }}
          icon={realName ? undefined : <UserOutlined />}
        >
          {realName ? settings.profileName.trim()[0].toUpperCase() : null}
        </Avatar>
      </Dropdown>
    </Header>
  );
};

export default TopNavbar;