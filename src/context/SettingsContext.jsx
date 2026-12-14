import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { message } from 'antd';

const DEFAULT_SETTINGS = {
  appName: 'QuantSentinel-AI',
  language: 'en',
  timezone: 'Asia/Kolkata',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  defaultLandingPage: 'dashboard',
  theme: 'dark',
  density: 'comfortable',
  sidebarCollapsedByDefault: false,
  chartPreference: 'area',
  highContrast: false,
  reducedMotion: false,
  profileName: 'Demo User',
  profileEmail: 'demo@quantsentinel.ai',
  profileInitial: 'D',
  marketRegion: 'IN',
  defaultWatchlistSymbol: 'RELIANCE',
  defaultChartTimeframe: '1M',
  autoRefresh: false,
  refreshInterval: 30,
  paperTradingMode: true,
  inAppNotifications: true,
  priceAlerts: true,
  aiSignalAlerts: true,
  riskWarnings: true,
  systemNotifications: true,
  soundNotifications: false,
  soundVolume: 50,
  browserNotifications: false,
  assistantEnabled: true,
  assistantName: 'Quanty',
  voiceCommandEnabled: false,
  spokenResponseEnabled: false,
  selectedVoiceURI: '',
  selectedVoiceLang: 'en-US',
  pushToTalkEnabled: true,
};

const STORAGE_KEY = 'qs_settings_v1';

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      delete parsed.floatingAssistantEnabled;
      delete parsed.floatingAssistantCorner;
    }
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch { }
}

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettingsState] = useState(() => loadSettings());

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const updateSetting = useCallback((key, value) => {
    setSettingsState(prev => ({ ...prev, [key]: value }));
  }, []);

  const updateSettings = useCallback((partial) => {
    setSettingsState(prev => ({ ...prev, ...partial }));
  }, []);

  const resetToDefaults = useCallback(() => {
    setSettingsState({ ...DEFAULT_SETTINGS });
    try { localStorage.removeItem(STORAGE_KEY); } catch { }
    message.success('Settings reset to defaults');
  }, []);

  const exportSettings = useCallback(() => {
    const data = JSON.stringify(settings, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quantsentinel-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    message.success('Settings exported');
  }, [settings]);

  const importSettings = useCallback((jsonString) => {
    try {
      const parsed = JSON.parse(jsonString);
      if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
      const safe = {};
      Object.keys(DEFAULT_SETTINGS).forEach(k => {
        if (k in parsed) safe[k] = parsed[k];
      });
      setSettingsState({ ...DEFAULT_SETTINGS, ...safe });
      message.success('Settings imported successfully');
      return true;
    } catch {
      message.error('Invalid settings file.');
      return false;
    }
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, updateSetting, updateSettings, resetToDefaults, exportSettings, importSettings, DEFAULT_SETTINGS }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}

export default SettingsContext;
