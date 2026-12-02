import React, { useEffect, useState } from 'react';
import { Avatar, Dropdown, Layout, Switch, Tooltip, Typography, theme } from 'antd';
import { MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined, SettingOutlined, BookOutlined, WarningOutlined } from '@ant-design/icons';
import { useSettings } from '../context/SettingsContext';
import { fetchIndices } from '../features/marketdata/dataApi';

const { Header } = Layout;
const { Text } = Typography;

const TITLES = {
  dashboard: 'Dashboard',
  markets: 'Markets',
  portfolio: 'Portfolio',
  'ai-signals': 'AI Signals',
  analytics: 'Analytics',
  risk: 'Risk Manager',
  screener: 'Stock Screener',
  global: 'Global Markets',
  alerts: 'Alerts',
  guide: 'Guide',
  paper: 'Practice Trading',
  backtest: 'Backtest V2',
  profile: 'My profile',
  caution: 'Caution',
  settings: 'Settings',
};

const TEN_MINUTES = 10 * 60 * 1000;

const hasRealName = (name) => Boolean(name && name.trim() && name.trim() !== 'Demo User');

const TopNavbar = ({ collapsed, onToggle, selectedKey, onNavigate }) => {
  const { token } = theme.useToken();
  const { settings, updateSetting } = useSettings();
  const [indices, setIndices] = useState([]);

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
        height: 64,
        lineHeight: 'normal',
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '0 20px',
        background: token.colorBgContainer,
        borderBottom: `1px solid ${token.colorBorderSecondary}`,
      }}
    >
      <span onClick={onToggle} style={{ cursor: 'pointer', fontSize: 18, color: token.colorText }}>
        {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
      </span>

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

      <Tooltip title="Last close of each index (end of day, not live)">
        <div
          style={{
            flex: 1,
            display: 'flex',
            gap: 20,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            justifyContent: 'flex-end',
          }}
        >
          {indices.map((index) => (
            <span key={index.id} style={{ fontSize: 12 }}>
              <Text type="secondary">{index.label} </Text>
              <Text strong>{Number(index.close).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text>{' '}
              <Text style={{ color: index.changePercent < 0 ? '#ff3d5a' : '#00c853' }}>
                {index.changePercent > 0 ? '+' : ''}
                {index.changePercent}%
              </Text>
            </span>
          ))}
        </div>
      </Tooltip>

      <Switch
        checked={settings.theme === 'dark'}
        onChange={(checked) => updateSetting('theme', checked ? 'dark' : 'light')}
        checkedChildren="Dark"
        unCheckedChildren="Light"
      />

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
          style={{ background: '#1677ff', flexShrink: 0, cursor: 'pointer' }}
          icon={realName ? undefined : <UserOutlined />}
        >
          {realName ? settings.profileName.trim()[0].toUpperCase() : null}
        </Avatar>
      </Dropdown>
    </Header>
  );
};

export default TopNavbar;