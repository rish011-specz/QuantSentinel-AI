import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Card, ConfigProvider, Layout, Skeleton, theme } from 'antd';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import Sidebar from './components/Sidebar';
import TopNavbar from './components/TopNavbar';
import Dashboard from './pages/Dashboard';
import ErrorBoundary from './components/ErrorBoundary.jsx';

import WelcomeModal from './features/guide/WelcomeModal.jsx';
import { APP_ROUTE_KEYS, NAVIGATION_ACTION_KEYS, createNavigationHash, readNavigationHash } from './navigation';

const QuantyAssistant = lazy(() => import('./components/QuantyAssistant.jsx'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Markets = lazy(() => import('./pages/Markets'));
const StockTerminalPage = lazy(() => import('./features/marketdata/StockTerminalPage.jsx'));
const Portfolio = lazy(() => import('./pages/Portfolio'));
const SignalsPage = lazy(() => import('./features/signals/SignalsPage.jsx'));
const RiskManagerPage = lazy(() => import('./features/risk-manager/RiskManagerPage.jsx'));
const AnalyticsPage = lazy(() => import('./features/analytics/AnalyticsPage.jsx'));
const ScreenerPage = lazy(() => import('./features/screener/ScreenerPage.jsx'));
const GlobalMarketsPage = lazy(() => import('./features/global-markets/GlobalMarketsPage.jsx'));
const WatchlistPage = lazy(() => import('./features/watchlist/WatchlistPage.jsx'));
const AlertsPage = lazy(() => import('./features/alerts/AlertsPage.jsx'));
const GuidePage = lazy(() => import('./features/guide/GuidePage.jsx'));
const CautionPage = lazy(() => import('./features/caution/CautionPage.jsx'));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage.jsx'));
const PaperTradingPage = lazy(() => import('./features/paper/PaperTradingPage.jsx'));
const RealBrokerPage = lazy(() => import('./features/real-broker/RealBrokerPage.jsx'));
const ExecutionPage = lazy(() => import('./features/execution/ExecutionPage.jsx'));
const BacktestPage = lazy(() => import('./features/backtest/BacktestPage.jsx'));
const ConsensusPage = lazy(() => import('./features/consensus/ConsensusPage.jsx'));
const FeedbackPage = lazy(() => import('./features/feedback/FeedbackPage.jsx'));
const NewsSentimentPage = lazy(() => import('./features/news/NewsSentimentPage.jsx'));
const PredictionPage = lazy(() => import('./features/prediction/PredictionPage.jsx'));
const BacktestV2Page = lazy(() => import('./features/backtest-v2/BacktestV2Page.jsx'));
const ProgressPage = lazy(() => import('./features/progress/ProgressPage.jsx'));
const TradingAcademyPage = lazy(() => import('./features/education/TradingAcademyPage.jsx'));

const RouteFallback = (
  <div className="qs-content fade-in">
    <Card><Skeleton active paragraph={{ rows: 6 }} /></Card>
  </div>
);

const { Content } = Layout;
const themeColors = {
  dark: {
    primary: '#65b88b',
    success: '#52b788',
    error: '#d4777c',
    warning: '#d39a61',
    info: '#83cbb1',
    background: '#0a1017',
    surface: '#141f28',
    elevated: '#1d2b35',
    border: 'rgba(204,219,218,0.12)',
    text: '#edf1ef',
    textSecondary: '#a5b0b3',
    accentSurface: 'rgba(101,184,139,0.14)',
    accentSurfaceSubtle: 'rgba(101,184,139,0.08)',
  },
  light: {
    primary: '#438d67',
    success: '#25845f',
    error: '#b45760',
    warning: '#a8692b',
    info: '#3e8969',
    background: '#f3f6f5',
    surface: '#ffffff',
    elevated: '#eef3f0',
    border: 'rgba(26,54,43,0.12)',
    text: '#17231f',
    textSecondary: '#4d5e59',
    accentSurface: 'rgba(67,141,103,0.12)',
    accentSurfaceSubtle: 'rgba(67,141,103,0.07)',
  },
};

function getViewportMode() {
  if (window.matchMedia('(max-width: 767px)').matches) return 'mobile';
  if (window.matchMedia('(max-width: 1023px)').matches) return 'tablet';
  return 'desktop';
}

function AppInner() {
  const { settings } = useSettings();
  const [viewportMode, setViewportMode] = useState(getViewportMode);
  const [collapsed, setCollapsed] = useState(() => (
    settings.sidebarCollapsedByDefault || getViewportMode() === 'tablet'
  ));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const initialRoute = readNavigationHash(window.location.hash, settings.defaultLandingPage);
  const [selectedKey, setSelectedKey] = useState(initialRoute.routeKey);
  const [selectedNavKey, setSelectedNavKey] = useState(initialRoute.focusKey || initialRoute.routeKey);
  const [selectedSymbol, setSelectedSymbol] = useState(initialRoute.symbol || null);
  const [selectedLesson, setSelectedLesson] = useState(initialRoute.lesson || null);

  const navigateTo = useCallback((navigationKey, symbol = null, lesson = null) => {
    const focusKey = NAVIGATION_ACTION_KEYS.includes(navigationKey) ? navigationKey : null;
    const routeKey = focusKey ? 'dashboard' : APP_ROUTE_KEYS.includes(navigationKey) ? navigationKey : 'dashboard';
    const routeSymbol = routeKey === 'dashboard' ? null : symbol;
    const routeLesson = routeKey === 'trading-academy' ? lesson : null;
    const hash = createNavigationHash(routeKey, focusKey, routeSymbol, routeLesson);
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    setSelectedKey(routeKey);
    setSelectedNavKey(focusKey || routeKey);
    setSelectedSymbol(routeSymbol ? String(routeSymbol).toUpperCase() : null);
    setSelectedLesson(routeLesson);
    setMobileNavOpen(false);
  }, []);

  useEffect(() => {
    const syncRouteFromHash = () => {
      const { routeKey, focusKey, symbol, lesson } = readNavigationHash(window.location.hash, settings.defaultLandingPage);
      setSelectedKey(routeKey);
      setSelectedNavKey(focusKey || routeKey);
      setSelectedSymbol(symbol);
      setSelectedLesson(lesson);
    };
    const hash = createNavigationHash(
      selectedKey,
      selectedNavKey !== selectedKey ? selectedNavKey : null,
      selectedSymbol,
      selectedLesson
    );
    if (!window.location.hash) window.history.replaceState(null, '', hash);
    window.addEventListener('hashchange', syncRouteFromHash);
    return () => window.removeEventListener('hashchange', syncRouteFromHash);
  }, [selectedKey, selectedNavKey, selectedSymbol, selectedLesson, settings.defaultLandingPage]);

  useEffect(() => {
    const updateViewport = () => {
      const mode = getViewportMode();
      setViewportMode(mode);
      if (mode === 'tablet') setCollapsed(true);
      if (mode === 'desktop') setCollapsed(Boolean(settings.sidebarCollapsedByDefault));
      if (mode !== 'mobile') setMobileNavOpen(false);
    };
    const query = window.matchMedia('(max-width: 1023px)');
    window.addEventListener('resize', updateViewport);
    if (query.addEventListener) query.addEventListener('change', updateViewport);
    else query.addListener(updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      if (query.removeEventListener) query.removeEventListener('change', updateViewport);
      else query.removeListener(updateViewport);
    };
  }, [settings.sidebarCollapsedByDefault]);

  useEffect(() => {
    if (selectedKey !== 'dashboard' || selectedNavKey === 'dashboard') return undefined;
    const targetId = selectedNavKey === 'watchlist' ? 'dashboard-watchlist' : 'dashboard-news-sentiment';
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [selectedKey, selectedNavKey]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme === 'light' ? 'light' : 'dark');
  }, [settings.theme]);

  const renderPage = () => {
    switch (selectedKey) {
      case 'dashboard':
        return (
          <Dashboard
            onNavigate={navigateTo}
            assistantName={settings.assistantName}
            assistantEnabled={settings.assistantEnabled}
          />
        );
      case 'markets': return <Markets onNavigate={navigateTo} />;
      case 'stock-terminal': return <StockTerminalPage symbol={selectedSymbol} onNavigate={navigateTo} />;
      case 'portfolio': return <Portfolio onNavigate={navigateTo} />;
      case 'ai-signals': return <SignalsPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'risk': return <RiskManagerPage onNavigate={navigateTo} />;
      case 'screener': return <ScreenerPage onNavigate={navigateTo} />;
      case 'global': return <GlobalMarketsPage onNavigate={navigateTo} />;
      case 'watchlist': return <WatchlistPage onNavigate={navigateTo} />;
      case 'alerts': return <AlertsPage />;
      case 'guide': return <GuidePage onNavigate={navigateTo} />;
      case 'assistant': return <QuantyAssistant onNavigate={navigateTo} />;
      case 'trading-academy': return <TradingAcademyPage onNavigate={navigateTo} initialLesson={selectedLesson} />;
      case 'caution': return <CautionPage />;
      case 'profile': return <ProfilePage />;
      case 'paper': return <PaperTradingPage onNavigate={navigateTo} />;
      case 'real-broker': return <RealBrokerPage />;
      case 'execution': return <ExecutionPage />;
      case 'backtest': return <BacktestPage />;
      case 'consensus': return <ConsensusPage initialSymbol={selectedSymbol} onNavigate={navigateTo} />;
      case 'review': return <FeedbackPage />;
      case 'news-sentiment': return <NewsSentimentPage initialSymbol={selectedSymbol} onNavigate={navigateTo} />;
      case 'prediction': return <PredictionPage />;
      case 'backtest-v2': return <BacktestV2Page />;
      case 'progress': return <ErrorBoundary><ProgressPage /></ErrorBoundary>;
      case 'settings': return <SettingsPage onNavigate={navigateTo} />;
      default: return <Dashboard />;
    }
  };

  const isLightTheme = settings.theme === 'light';
  const palette = isLightTheme ? themeColors.light : themeColors.dark;
  const antdTheme = {
    algorithm: isLightTheme ? theme.defaultAlgorithm : theme.darkAlgorithm,
    token: {
      colorPrimary: palette.primary,
      colorSuccess: palette.success,
      colorError: palette.error,
      colorWarning: palette.warning,
      colorInfo: palette.info,
      colorBgBase: palette.background,
      colorBgContainer: palette.surface,
      colorBgElevated: palette.elevated,
      colorBorder: palette.border,
      colorText: palette.text,
      colorTextSecondary: palette.textSecondary,
      borderRadius: 10,
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      fontSize: settings.density === 'compact' ? 13 : 14,
    },
    components: {
      Menu: {
        itemBg: 'transparent',
        itemSelectedBg: palette.accentSurface,
        itemSelectedColor: palette.success,
        itemHoverBg: palette.accentSurfaceSubtle,
        itemHoverColor: palette.text,
      },
      Select: {
        colorBgContainer: palette.surface,
        colorBorder: palette.border,
        colorText: palette.text,
      },
      Table: {
        colorBgContainer: 'transparent',
        headerBg: palette.accentSurfaceSubtle,
        rowHoverBg: palette.accentSurfaceSubtle,
      },
      Progress: {
        colorFillSecondary: isLightTheme ? 'rgba(26,54,43,0.08)' : 'rgba(255,255,255,0.06)',
      },
    },
  };

  return (
    <ConfigProvider theme={antdTheme}>
      <Layout className="qs-layout" style={{ height: '100vh', overflow: 'hidden' }}>
        <Sidebar
          collapsed={collapsed}
          selectedKey={selectedNavKey}
          onSelect={navigateTo}
          mobileOpen={mobileNavOpen}
          onMobileClose={() => setMobileNavOpen(false)}
        />
        <Layout style={{ minWidth: 0, height: '100%', overflow: 'hidden' }}>
          <TopNavbar
            collapsed={collapsed}
            onToggle={() => {
              if (window.matchMedia('(max-width: 767px)').matches) {
                setViewportMode('mobile');
                setMobileNavOpen(true);
              }
              else setCollapsed((value) => !value);
            }}
            selectedKey={selectedKey}
            onNavigate={navigateTo}
            isMobile={window.matchMedia('(max-width: 767px)').matches}
          />
          <Content style={{ flex: '1 1 0', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', scrollbarGutter: 'stable', overscrollBehavior: 'contain' }}>
            <Suspense fallback={RouteFallback}>
              {renderPage()}
            </Suspense>
          </Content>
        </Layout>
      </Layout>
      <WelcomeModal onNavigate={setSelectedKey} />
    </ConfigProvider>
  );
}

const App = () => (
  <SettingsProvider>
    <AppInner />
  </SettingsProvider>
);

export default App;
