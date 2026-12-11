import React, { useEffect, useState } from 'react';
import { Layout, ConfigProvider, theme } from 'antd';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import Sidebar from './components/Sidebar';
import TopNavbar from './components/TopNavbar';
import Dashboard from './pages/Dashboard';
import SettingsPage from './pages/Settings';
import Markets from './pages/Markets';
import Portfolio from './pages/Portfolio';
import SignalsPage from './features/signals/SignalsPage.jsx';
import RiskManagerPage from './features/risk-manager/RiskManagerPage.jsx';
import AnalyticsPage from './features/analytics/AnalyticsPage.jsx';
import ScreenerPage from './features/screener/ScreenerPage.jsx';
import AlertsPage from './features/alerts/AlertsPage.jsx';
import GlobalMarketsPage from './features/global-markets/GlobalMarketsPage.jsx';
import GuidePage from './features/guide/GuidePage.jsx';
import CautionPage from './features/caution/CautionPage.jsx';
import ProfilePage from './features/profile/ProfilePage.jsx';
import PaperTradingPage from './features/paper/PaperTradingPage.jsx';
import ExecutionPage from './features/execution/ExecutionPage.jsx';
import BacktestPage from './features/backtest/BacktestPage.jsx';
import ConsensusPage from './features/consensus/ConsensusPage.jsx';
import FeedbackPage from './features/feedback/FeedbackPage.jsx';
import PredictionPage from './features/prediction/PredictionPage.jsx';
import BacktestV2Page from './features/backtest-v2/BacktestV2Page.jsx';
import ProgressPage from './features/progress/ProgressPage.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

import WelcomeModal from './features/guide/WelcomeModal.jsx';
import QuantyAssistant from './components/QuantyAssistant';

const { Content } = Layout;

function AppInner() {
  const { settings } = useSettings();
  const [collapsed, setCollapsed] = useState(settings.sidebarCollapsedByDefault || false);
  const [selectedKey, setSelectedKey] = useState(settings.defaultLandingPage || 'dashboard');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme === 'light' ? 'light' : 'dark');
  }, [settings.theme]);

  const renderPage = () => {
    switch (selectedKey) {
      case 'dashboard': return <Dashboard />;
      case 'markets': return <Markets />;
      case 'portfolio': return <Portfolio />;
      case 'ai-signals': return <SignalsPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'risk': return <RiskManagerPage />;
      case 'screener': return <ScreenerPage />;
      case 'global': return <GlobalMarketsPage />;
      case 'alerts': return <AlertsPage />;
      case 'guide': return <GuidePage onNavigate={setSelectedKey} />;
      case 'caution': return <CautionPage />;
      case 'profile': return <ProfilePage />;
      case 'paper': return <PaperTradingPage />;
      case 'execution': return <ExecutionPage />;
      case 'backtest': return <BacktestPage />;
      case 'consensus': return <ConsensusPage />;
      case 'review': return <FeedbackPage />;
      case 'prediction': return <PredictionPage />;
      case 'backtest-v2': return <BacktestV2Page />;
      case 'progress': return <ErrorBoundary><ProgressPage /></ErrorBoundary>;
      case 'settings': return <SettingsPage onNavigate={setSelectedKey} />;
      default: return <Dashboard />;
    }
  };

  const antdTheme = settings.theme === 'light'
    ? {
      algorithm: theme.defaultAlgorithm,
      token: {
        colorPrimary: '#1677ff',
        borderRadius: 12,
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: 14,
      },
    }
    : {
      algorithm: theme.darkAlgorithm,
      token: {
        colorPrimary: '#1677ff',
        colorBgBase: '#050a13',
        colorBgContainer: '#0d1f35',
        colorBgElevated: '#132952',
        colorBorder: 'rgba(22,119,255,0.2)',
        colorText: '#e8f0fe',
        colorTextSecondary: '#8ba4c7',
        borderRadius: 12,
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        fontSize: settings.density === 'compact' ? 13 : 14,
      },
      components: {
        Menu: {
          itemBg: 'transparent',
          itemSelectedBg: 'rgba(22,119,255,0.15)',
          itemSelectedColor: '#00d4ff',
          itemHoverBg: 'rgba(22,119,255,0.08)',
          itemHoverColor: '#e8f0fe',
        },
        Select: {
          colorBgContainer: '#0d1f35',
          colorBorder: 'rgba(22,119,255,0.2)',
          colorText: '#e8f0fe',
        },
        Table: {
          colorBgContainer: 'transparent',
          headerBg: 'rgba(22,119,255,0.08)',
          rowHoverBg: 'rgba(22,119,255,0.06)',
        },
        Progress: {
          colorFillSecondary: 'rgba(255,255,255,0.05)',
        },
      },
    };

  return (
    <ConfigProvider theme={antdTheme}>
      <Layout className="qs-layout" style={{ height: '100vh', overflow: 'hidden' }}>
        <Sidebar
          collapsed={collapsed}
          selectedKey={selectedKey}
          onSelect={setSelectedKey}
        />
        <Layout style={{ minWidth: 0, height: '100%', overflow: 'hidden' }}>
          <TopNavbar
            collapsed={collapsed}
            onToggle={() => setCollapsed(!collapsed)}
            selectedKey={selectedKey}
            onNavigate={setSelectedKey}
          />
          <Content style={{ flex: '1 1 0', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', scrollbarGutter: 'stable', overscrollBehavior: 'contain' }}>
            {renderPage()}
          </Content>
        </Layout>
      </Layout>
      <WelcomeModal onNavigate={setSelectedKey} />
      <QuantyAssistant onNavigate={setSelectedKey} />
    </ConfigProvider>
  );
}

const App = () => (
  <SettingsProvider>
    <AppInner />
  </SettingsProvider>
);

export default App;
