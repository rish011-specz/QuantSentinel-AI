import React, { useState, useEffect, useRef } from 'react';
import { Switch, Button, Select, Space, Divider, message, Alert, Input, Tag, Form, Row, Col } from 'antd';
import { AudioOutlined, SoundOutlined, SaveOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

const { Option } = Select;

const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const speechSynthesisAPI = window.speechSynthesis;
const hasSpeechRec = !!SpeechRecognitionAPI;
const hasSpeechSyn = !!speechSynthesisAPI;

export default function VoiceAssistantSettings({ onNavigate }) {
  const { settings, updateSetting, updateSettings } = useSettings();
  const [form] = Form.useForm();
  const [voices, setVoices] = useState([]);
  const [micStatus, setMicStatus] = useState('idle'); // idle | listening | error
  const [micTranscript, setMicTranscript] = useState('');
  const recognizerRef = useRef(null);

  // Load available voices
  useEffect(() => {
    if (!hasSpeechSyn) return;
    const loadVoices = () => {
      const v = speechSynthesisAPI.getVoices();
      setVoices(v);
    };
    loadVoices();
    speechSynthesisAPI.onvoiceschanged = loadVoices;
    return () => { speechSynthesisAPI.onvoiceschanged = null; };
  }, []);

  useEffect(() => {
    form.setFieldsValue({ assistantName: settings.assistantName });
  }, [settings.assistantName, form]);

  const saveAssistantName = (values) => {
    updateSetting('assistantName', values.assistantName);
    message.success('Assistant name saved');
  };

  const testVoice = () => {
    if (!hasSpeechSyn) { message.error('Speech synthesis not supported in this browser.'); return; }
    const utterance = new SpeechSynthesisUtterance(
      `Hello, I am ${settings.assistantName}. Your AI trading assistant is ready.`
    );
    if (settings.selectedVoiceURI) {
      const voice = voices.find(v => v.voiceURI === settings.selectedVoiceURI);
      if (voice) utterance.voice = voice;
    }
    speechSynthesisAPI.speak(utterance);
    message.info('Speaking test phrase…');
  };

  const startMicTest = () => {
    if (!hasSpeechRec) { message.error('Speech recognition not supported in this browser.'); return; }
    if (micStatus === 'listening') {
      recognizerRef.current?.stop();
      setMicStatus('idle');
      return;
    }
    const rec = new SpeechRecognitionAPI();
    rec.lang = settings.selectedVoiceLang || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
      setMicTranscript(transcript);
    };
    rec.onerror = (e) => {
      setMicStatus('error');
      message.error(`Microphone error: ${e.error}`);
    };
    rec.onend = () => { setMicStatus('idle'); };
    recognizerRef.current = rec;
    rec.start();
    setMicStatus('listening');
    setMicTranscript('');
    message.info('Listening… click again to stop.');
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">🤖 Voice & AI Assistant</div>
        <div className="qs-settings-section-desc">Configure Quanty, your AI trading assistant.</div>
      </div>

      {!hasSpeechRec && (
        <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          message="Speech Recognition Unavailable"
          description="Your browser does not support the Web Speech API. Voice commands are not available. Please use Chrome or Edge for voice features." />
      )}
      {!hasSpeechSyn && (
        <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          message="Speech Synthesis Unavailable"
          description="Your browser does not support text-to-speech. Spoken responses are not available." />
      )}

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Assistant Identity</div>
        <Form form={form} layout="inline" onFinish={saveAssistantName} style={{ marginBottom: 12 }}>
          <Form.Item name="assistantName" label="Assistant Name" rules={[{ required: true }]}>
            <Input placeholder="Quanty" maxLength={20} style={{ width: 160 }} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" icon={<SaveOutlined />} htmlType="submit" size="small">Save</Button>
          </Form.Item>
        </Form>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Enable AI Assistant</div>
            <div className="qs-settings-row-desc">Show the floating assistant panel and avatar.</div>
          </div>
          <Switch checked={settings.assistantEnabled} onChange={v => updateSetting('assistantEnabled', v)} />
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Voice Commands</div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Enable Voice Commands</div>
            <div className="qs-settings-row-desc">Use push-to-talk to navigate by voice.</div>
          </div>
          <Switch
            checked={settings.voiceCommandEnabled}
            onChange={v => updateSetting('voiceCommandEnabled', v)}
            disabled={!hasSpeechRec}
          />
        </div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Push-to-Talk Mode</div>
            <div className="qs-settings-row-desc">
              Voice activates only when you click the mic button. Continuous background listening ("Hey Quanty" wake phrase) is not supported due to browser limitations.
            </div>
          </div>
          <Switch checked={true} disabled />
        </div>

        <div className="qs-settings-notice qs-settings-notice--info" style={{ marginTop: 12 }}>
          <strong>Supported commands:</strong> "Open dashboard", "Open market", "Open portfolio", "Open AI signals", "Open analytics", "Open risk manager", "Open stock screener", "Open global markets", "Open alerts", "Open settings"
        </div>

        <div style={{ marginTop: 16 }}>
          <Button
            icon={<AudioOutlined />}
            type={micStatus === 'listening' ? 'primary' : 'default'}
            danger={micStatus === 'listening'}
            onClick={startMicTest}
            disabled={!hasSpeechRec}
          >
            {micStatus === 'listening' ? '🔴 Stop Listening' : '🎤 Test Microphone'}
          </Button>
          {micTranscript && (
            <div className="qs-settings-hint" style={{ marginTop: 8 }}>
              Heard: <em>"{micTranscript}"</em>
            </div>
          )}
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Spoken Responses</div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Enable Spoken Responses</div>
            <div className="qs-settings-row-desc">Assistant reads navigation confirmations aloud.</div>
          </div>
          <Switch
            checked={settings.spokenResponseEnabled}
            onChange={v => updateSetting('spokenResponseEnabled', v)}
            disabled={!hasSpeechSyn}
          />
        </div>

        {hasSpeechSyn && (
          <>
            <Row gutter={16} style={{ marginTop: 12 }}>
              <Col xs={24} md={12}>
                <div className="qs-settings-row-label" style={{ marginBottom: 6 }}>Voice Language</div>
                <Select
                  value={settings.selectedVoiceLang}
                  onChange={v => updateSetting('selectedVoiceLang', v)}
                  style={{ width: '100%' }}
                  size="small"
                >
                  {['en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE', 'ja-JP', 'zh-CN'].map(l => (
                    <Option key={l} value={l}>{l}</Option>
                  ))}
                </Select>
              </Col>
              <Col xs={24} md={12}>
                <div className="qs-settings-row-label" style={{ marginBottom: 6 }}>Voice ({voices.length} available)</div>
                <Select
                  value={settings.selectedVoiceURI || undefined}
                  onChange={v => updateSetting('selectedVoiceURI', v)}
                  style={{ width: '100%' }}
                  size="small"
                  placeholder="System default"
                  allowClear
                >
                  {voices.filter(v => v.lang.startsWith(settings.selectedVoiceLang?.split('-')[0] || 'en')).map(v => (
                    <Option key={v.voiceURI} value={v.voiceURI}>{v.name}</Option>
                  ))}
                </Select>
              </Col>
            </Row>
            <Button icon={<SoundOutlined />} style={{ marginTop: 12 }} onClick={testVoice}>
              🔊 Test Voice
            </Button>
          </>
        )}
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="qs-settings-group">
        <div className="qs-settings-group-title">Floating Assistant Avatar</div>
        <div className="qs-settings-row">
          <div>
            <div className="qs-settings-row-label">Show Floating Assistant</div>
            <div className="qs-settings-row-desc">Display the Quanty avatar in the corner of the screen.</div>
          </div>
          <Switch checked={settings.floatingAssistantEnabled} onChange={v => updateSetting('floatingAssistantEnabled', v)} />
        </div>
        <div className="qs-settings-row" style={{ marginTop: 12 }}>
          <div className="qs-settings-row-label">Screen Corner</div>
          <Select
            value={settings.floatingAssistantCorner}
            onChange={v => updateSetting('floatingAssistantCorner', v)}
            size="small"
            style={{ width: 160 }}
          >
            <Option value="bottom-right">Bottom Right</Option>
            <Option value="bottom-left">Bottom Left</Option>
            <Option value="top-right">Top Right</Option>
            <Option value="top-left">Top Left</Option>
          </Select>
        </div>
      </div>
    </div>
  );
}
