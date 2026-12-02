import React from 'react';
import { Form, Input, Select, Button, Space, Divider, message, Row, Col } from 'antd';
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

const { Option } = Select;

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'ja', label: '日本語' },
  { value: 'zh', label: '中文' },
];

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Australia/Sydney',
  'UTC',
];

const PAGES = [
  { value: 'dashboard', label: 'Dashboard' },
  { value: 'markets', label: 'Markets' },
  { value: 'portfolio', label: 'Portfolio' },
  { value: 'ai-signals', label: 'AI Signals' },
  { value: 'analytics', label: 'Analytics' },
  { value: 'risk', label: 'Risk Manager' },
  { value: 'screener', label: 'Stock Screener' },
  { value: 'global', label: 'Global Markets' },
  { value: 'alerts', label: 'Alerts' },
];

export default function GeneralSettings() {
  const { settings, updateSettings } = useSettings();
  const [form] = Form.useForm();

  React.useEffect(() => {
    form.setFieldsValue({
      appName: settings.appName,
      language: settings.language,
      timezone: settings.timezone,
      dateFormat: settings.dateFormat,
      timeFormat: settings.timeFormat,
      defaultLandingPage: settings.defaultLandingPage,
    });
  }, [settings, form]);

  const onSave = (values) => {
    updateSettings(values);
    message.success('General settings saved');
  };

  const onReset = () => {
    form.setFieldsValue({
      appName: settings.appName,
      language: settings.language,
      timezone: settings.timezone,
      dateFormat: settings.dateFormat,
      timeFormat: settings.timeFormat,
      defaultLandingPage: settings.defaultLandingPage,
    });
    message.info('Form reset to current saved values');
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">🌐 General</div>
        <div className="qs-settings-section-desc">Application preferences, language, and date/time settings.</div>
      </div>

      <Form form={form} layout="vertical" onFinish={onSave} className="qs-settings-form">
        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Application Name" name="appName" rules={[{ required: true, message: 'Required' }]}>
              <Input placeholder="QuantSentinel-AI" maxLength={40} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Default Landing Page" name="defaultLandingPage">
              <Select>
                {PAGES.map(p => <Option key={p.value} value={p.value}>{p.label}</Option>)}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Language" name="language">
              <Select>
                {LANGUAGES.map(l => <Option key={l.value} value={l.value}>{l.label}</Option>)}
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Time Zone" name="timezone">
              <Select showSearch filterOption={(input, option) => (option?.children ?? '').toLowerCase().includes(input.toLowerCase())}>
                {TIMEZONES.map(tz => <Option key={tz} value={tz}>{tz}</Option>)}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Date Format" name="dateFormat">
              <Select>
                <Option value="MM/DD/YYYY">MM/DD/YYYY</Option>
                <Option value="DD/MM/YYYY">DD/MM/YYYY</Option>
                <Option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Time Format" name="timeFormat">
              <Select>
                <Option value="12h">12-hour (AM/PM)</Option>
                <Option value="24h">24-hour</Option>
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Divider style={{ borderColor: 'var(--border-subtle)' }} />
        <Space>
          <Button type="primary" icon={<SaveOutlined />} htmlType="submit">Save Changes</Button>
          <Button icon={<ReloadOutlined />} onClick={onReset}>Reset Form</Button>
        </Space>
      </Form>
    </div>
  );
}
