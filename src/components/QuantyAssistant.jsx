import React, { useState, useRef, useEffect } from 'react';
import { Input, Button, Tooltip } from 'antd';
import { SendOutlined, AudioOutlined, CloseOutlined, MinusOutlined, FullscreenOutlined, ArrowsAltOutlined, ShrinkOutlined } from '@ant-design/icons';
import { useSettings } from '../context/SettingsContext';
import { fetchHoldings } from '../services/portfolioApi';
import { API_URL } from '../services/config';
import QuantyVoiceMode from './QuantyVoiceMode';


const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasSpeechRec = !!SpeechRecognitionAPI;
const hasSpeechSyn = !!window.speechSynthesis;

const NAV_COMMANDS = [
  { triggers: ['dashboard', 'home'], key: 'dashboard', label: 'Dashboard' },
  { triggers: ['global', 'global markets'], key: 'global', label: 'Global Markets' },
  { triggers: ['market', 'markets'], key: 'markets', label: 'Markets' },
  { triggers: ['portfolio'], key: 'portfolio', label: 'Portfolio' },
  { triggers: ['paper', 'practice trading'], key: 'paper', label: 'Practice Trading' },
  { triggers: ['ai signal', 'ai signals', 'signals'], key: 'ai-signals', label: 'AI Signals' },
  { triggers: ['backtest'], key: 'backtest', label: 'Backtest V2' },
  { triggers: ['prediction', 'lstm'], key: 'prediction', label: 'AI Prediction' },
  { triggers: ['consensus', 'langgraph'], key: 'consensus', label: 'Consensus' },
  { triggers: ['signal review', 'review', 'feedback'], key: 'review', label: 'Signal Review' },
  { triggers: ['analytics', 'analysis'], key: 'analytics', label: 'Analytics' },
  { triggers: ['risk', 'risk manager'], key: 'risk', label: 'Risk Manager' },
  { triggers: ['screener', 'stock screener'], key: 'screener', label: 'Stock Screener' },
  { triggers: ['alerts', 'alert'], key: 'alerts', label: 'Alerts' },
  { triggers: ['guide'], key: 'guide', label: 'Guide' },
  { triggers: ['caution'], key: 'caution', label: 'Caution' },
  { triggers: ['progress', 'tracker', 'roadmap'], key: 'progress', label: 'Project Progress' },
  { triggers: ['profile'], key: 'profile', label: 'My profile' },
  { triggers: ['settings', 'setting'], key: 'settings', label: 'Settings' },
];

function matchNavCommand(text) {
  const lower = text.toLowerCase();
  for (const cmd of NAV_COMMANDS) {
    if (cmd.triggers.some(t => lower.includes(t))) return cmd;
  }
  return null;
}

function cleanForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>~|]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function QuantyAvatar({ pulsing, listening, onClick }) {
  const cls = `qs-quanty-avatar ${pulsing ? 'qs-quanty-avatar--pulse' : ''} ${listening ? 'qs-quanty-avatar--listening' : ''}`;
  return (
    <div className={cls} onClick={onClick} title="Open Quanty AI Assistant" role="button" tabIndex={0} onKeyDown={e => e.key === 'Enter' && onClick()}>
      <svg width="64" height="64" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="qbg" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#1677ff" />
            <stop offset="100%" stopColor="#00d4ff" />
          </radialGradient>
        </defs>
        <circle cx="22" cy="22" r="22" fill="url(#qbg)" />
        {/* eyes */}
        <circle className="qs-quanty-eye" cx="15" cy="19" r="3" fill="white" />
        <circle className="qs-quanty-eye" cx="29" cy="19" r="3" fill="white" />
        <circle className="qs-quanty-eye" cx="16" cy="19" r="1.5" fill="#0a1628" />
        <circle className="qs-quanty-eye" cx="30" cy="19" r="1.5" fill="#0a1628" />
        {/* smile */}
        <path d="M15 27 Q22 33 29 27" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" />
        {/* antenna */}
        <line x1="22" y1="0" x2="22" y2="6" stroke="#00d4ff" strokeWidth="2" strokeLinecap="round" />
        <circle className="qs-quanty-antenna" cx="22" cy="4" r="2.5" fill="#00d4ff" />
      </svg>
    </div>
  );
}

export default function QuantyAssistant({ onNavigate }) {
  const [isThinking, setIsThinking] = useState(false);
  const { settings } = useSettings();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([
    { id: 0, role: 'assistant', content: `Hi! I'm ${settings.assistantName}. I can navigate the app for you. Try: "Open portfolio" or "Open risk manager".` },
  ]);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const recognizerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const continueVoiceRef = useRef(false);
  const isListeningRef = useRef(false);
  const speakIdRef = useRef(0);
  const voiceModeRef = useRef(false);

  // Update greeting when assistant name changes
  useEffect(() => {
    setMessages([{ id: 0, role: 'assistant', content: `Hi! I'm ${settings.assistantName}. I can navigate the app for you. Try: "Open portfolio" or "Open risk manager".` }]);
  }, [settings.assistantName]);

  useEffect(() => {
    if (open && !minimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, minimized]);

  useEffect(() => {
    if (!open) {
      continueVoiceRef.current = false;
      recognizerRef.current?.stop();
      window.speechSynthesis?.cancel();
    }
  }, [open]);

  if (!settings.assistantEnabled) return null;

  const cornerStyle = {
    'bottom-right': { bottom: 24, right: 24 },
    'bottom-left': { bottom: 24, left: 24 },
    'top-right': { top: 80, right: 24 },
    'top-left': { top: 80, left: 24 },
  }[settings.floatingAssistantCorner] || { bottom: 24, right: 24 };

  const panelStyle = settings.floatingAssistantCorner?.includes('right')
    ? { right: 0, bottom: 70 }
    : { left: 0, bottom: 70 };

  if (settings.floatingAssistantCorner?.includes('top')) {
    panelStyle.bottom = 'auto';
    panelStyle.top = 70;
  }

  const speak = (msg, onEnd) => {
    if ((!settings.spokenResponseEnabled && !voiceModeRef.current) || !hasSpeechSyn) return;
    const myId = ++speakIdRef.current;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(cleanForSpeech(msg));
    if (settings.selectedVoiceURI) {
      const v = window.speechSynthesis.getVoices().find(v => v.voiceURI === settings.selectedVoiceURI);
      if (v) utt.voice = v;
    }
    utt.onstart = () => { if (myId === speakIdRef.current) setSpeaking(true); };
    utt.onend = () => {
      if (myId !== speakIdRef.current) return;
      setSpeaking(false);
      if (onEnd) onEnd();
    };
    utt.onerror = () => { if (myId === speakIdRef.current) setSpeaking(false); };
    window.speechSynthesis.speak(utt);
  };

  const afterSpeak = () => {
    if (continueVoiceRef.current) beginListening();
  };

  const handleSend = async (inputText, fromVoice = false) => {
    const raw = (inputText ?? text).trim();

    if (!raw || isThinking) return;
    if (!fromVoice) continueVoiceRef.current = false;

    setMessages(prev => [
      ...prev,
      { id: Date.now(), role: 'user', content: raw }
    ]);
    setText('');

    const matched = matchNavCommand(raw);

    if (matched) {
      const reply = `Navigating to ${matched.label}…`;

      setMessages(prev => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', content: reply }
      ]);

      speak(reply, afterSpeak);
      if (voiceModeRef.current) {
        setTimeout(() => { closeVoiceMode(); onNavigate?.(matched.key); }, 1800);
      } else {
        setTimeout(() => onNavigate?.(matched.key), 500);
      }
      return;
    }

    setIsThinking(true);

    try {
      // Send portfolio context when the message is portfolio-related
      const isPortfolioRelated = /portfolio|holding|stock|invest|profit|loss|p&l|pnl|return|allocation|sector|risk|diversif|position|goal|alert/i.test(raw);
      let context = null;
      if (isPortfolioRelated) {
        try {
          const data = await fetchHoldings();
          if (data && data.holdings && data.holdings.length > 0) {
            const h = data.holdings;
            const pricedH = h.filter(x => x.currentValue !== null);
            context = {
              holdingsCount: h.length,
              totalInvested: Math.round(h.reduce((s, x) => s + x.investedValue, 0) * 100) / 100,
              totalCurrentValue: pricedH.length > 0 ? Math.round(pricedH.reduce((s, x) => s + x.currentValue, 0) * 100) / 100 : null,
              totalUnrealizedPnl: pricedH.length > 0 ? Math.round(pricedH.reduce((s, x) => s + x.unrealizedPnl, 0) * 100) / 100 : null,
              totalRealizedPnl: data.summary.totalRealizedPnl,
              unpricedCount: h.length - pricedH.length,
              holdings: h.map(x => ({
                symbol: x.symbol, exchange: x.exchange, company: x.companyName,
                sector: x.sector, qty: x.quantity, avgPrice: x.avgPrice,
                currentPrice: x.currentPrice, invested: x.investedValue,
                currentValue: x.currentValue, pnl: x.unrealizedPnl, returnPct: x.returnPercent,
              })),
            };
          }
        } catch { /* portfolio data optional */ }
      }

      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message: raw, context })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'AI request failed.');
      }

      const reply = data.reply || 'Sorry, I could not generate a response.';

      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: reply,
          ragSources: Array.isArray(data.ragSources) ? data.ragSources : [],
          ragAvailable: data.ragAvailable,
        }
      ]);

      speak(reply, afterSpeak);
    } catch (error) {
      console.error('Quanty chat error:', error);

      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: 'I could not connect to my AI brain. Please check whether the backend is running and the API key is configured correctly.'
        }
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const beginListening = () => {
    if (!hasSpeechRec || isListeningRef.current) return;
    const rec = new SpeechRecognitionAPI();
    rec.lang = settings.selectedVoiceLang || 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript || '';
      if (transcript) handleSend(transcript, true);
    };
    rec.onerror = () => { isListeningRef.current = false; setListening(false); };
    rec.onend = () => { isListeningRef.current = false; setListening(false); };
    recognizerRef.current = rec;
    try {
      rec.start();
      isListeningRef.current = true;
      setListening(true);
    } catch (err) {
      console.error('Mic start failed:', err);
    }
  };

  const startListening = () => {
    if (!hasSpeechRec) return;
    if (isListeningRef.current) {
      continueVoiceRef.current = false;
      recognizerRef.current?.stop();
      return;
    }
    window.speechSynthesis?.cancel();
    continueVoiceRef.current = true;
    beginListening();
  };

  const stopSpeaking = () => {
    speakIdRef.current += 1;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const openVoiceMode = () => {
    voiceModeRef.current = true;
    setVoiceMode(true);
    startListening();
  };

  const closeVoiceMode = () => {
    voiceModeRef.current = false;
    continueVoiceRef.current = false;
    recognizerRef.current?.stop();
    stopSpeaking();
    setVoiceMode(false);
  };

  return (
    <div className="qs-quanty-wrapper" style={{ position: 'fixed', zIndex: 1050, ...cornerStyle }}>
      {/* Panel */}
      {open && (
        <div className={`qs-quanty-panel ${minimized ? 'qs-quanty-panel--minimized' : ''} ${maximized ? 'qs-quanty-panel--max' : ''}`} style={maximized ? undefined : panelStyle}>
          <div className="qs-quanty-panel-header">
            <div className="qs-quanty-panel-title">
              <span>⚡</span> {settings.assistantName}
              <span className="qs-quanty-panel-badge">AI</span>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="qs-quanty-btn-icon" onClick={() => { setMinimized(false); setMaximized(m => !m); }} title={maximized ? 'Restore size' : 'Full screen'}>
                {maximized ? <ShrinkOutlined /> : <ArrowsAltOutlined />}
              </button>
              <button className="qs-quanty-btn-icon" onClick={openVoiceMode} title="Full-screen voice mode">
                <FullscreenOutlined />
              </button>
              <button className="qs-quanty-btn-icon" onClick={() => { setMaximized(false); setMinimized(m => !m); }} title="Minimize">
                <MinusOutlined />
              </button>
              <button className="qs-quanty-btn-icon" onClick={() => setOpen(false)} title="Close">
                <CloseOutlined />
              </button>
            </div>
          </div>

          {!minimized && (
            <>
              <div className="qs-quanty-messages">
                {messages.map(m => (
                  <div key={m.id} className={`qs-quanty-msg qs-quanty-msg--${m.role}`}>
                    <div>{m.content}</div>
                    {m.role === 'assistant' && m.ragSources?.length > 0 && (
                      <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {m.ragSources.map((src) => (
                          <span
                            key={src}
                            style={{
                              fontSize: '0.68rem',
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'rgba(22, 119, 255, 0.14)',
                              color: 'var(--accent-cyan)',
                            }}
                          >
                            Source: {src}
                          </span>
                        ))}
                      </div>
                    )}
                    {m.role === 'assistant' && m.ragAvailable === false && (
                      <div style={{ marginTop: 4, fontSize: '0.68rem', opacity: 0.7 }}>
                        Knowledge base (ML service) offline — answered without RAG notes.
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Suggested commands */}
              <div className="qs-quanty-suggestions">
                {['Open dashboard', 'Open portfolio', 'Analyze my portfolio', 'Open settings'].map(cmd => (
                  <button key={cmd} className="qs-quanty-suggestion-pill" onClick={() => handleSend(cmd)}>
                    {cmd}
                  </button>
                ))}
              </div>

              <div className="qs-quanty-input-row">
                <Input
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onPressEnter={() => handleSend()}
                  placeholder="Ask Quanty or type a command…"
                  style={{ flex: 1 }}
                  size={maximized ? 'large' : 'small'}
                />
                <Tooltip title={!hasSpeechRec ? 'Voice input needs Chrome or Edge' : listening ? 'Stop listening' : 'Push-to-talk'}>
                  <button
                    className={`qs-quanty-btn-icon qs-quanty-btn-mic ${listening ? 'active' : ''}`}
                    onClick={startListening}
                    disabled={!hasSpeechRec}
                  >
                    <AudioOutlined />
                  </button>
                </Tooltip>
                <button className="qs-quanty-btn-send" onClick={() => handleSend()}>
                  <SendOutlined />
                </button>
              </div>

              <div className="qs-quanty-disclaimer">
                Quanty can make mistakes. Not financial advice.
              </div>
            </>
          )}
        </div>
      )}

      {/* Avatar toggle */}
      <QuantyVoiceMode
        open={voiceMode}
        onClose={closeVoiceMode}
        name={settings.assistantName}
        supported={hasSpeechRec}
        listening={listening}
        thinking={isThinking}
        speaking={speaking}
        messages={messages}
        onMicClick={startListening}
        onStopSpeaking={stopSpeaking}
      />

      {!(open && maximized) && (
        <QuantyAvatar pulsing={!open} listening={listening} onClick={() => setOpen(o => !o)} />
      )}
    </div>
  );
}
