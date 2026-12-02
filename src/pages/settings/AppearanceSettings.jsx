import React from 'react';
import { Form, Switch, Select, Button, Space, Divider, message, Row, Col, Slider, Tag } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

const { Option } = Select;

export default function AppearanceSettings() {
  const { settings, updateSettings } = useSettings();
  const [form] = Form.useForm();

  React.useEffect(() => {
    form.setFieldsValue({
      theme: settings.theme,
      density: settings.density,
      sidebarCollapsedByDefault: settings.sidebarCollapsedByDefault,
      chartPreference: settings.chartPreference,
      highContrast: settings.highContrast,
      reducedMotion: settings.reducedMotion,
    });
  }, [settings, form]);

  const onSave = (values) => {
    updateSettings(values);
    message.success('Appearance settings saved');
  };

  const themeVal = Form.useWatch('theme', form);

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">🎨 Appearance</div>
        <div className="qs-settings-section-desc">Customize the look and feel of QuantSentinel-AI.</div>
      </div>

      <Form form={form} layout="vertical" onFinish={onSave} className="qs-settings-form">
        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Theme" name="theme">
              <Select>
                <Option value="dark">🌙 Dark (Default)</Option>
                <Option value="light">☀️ Light (Beta)</Option>
              </Select>
            </Form.Item>
            {themeVal === 'light' && (
              <div className="qs-settings-notice qs-settings-notice--warning">
                ⚠️ Light theme is a beta feature. Some components may have reduced contrast.
              </div>
            )}
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Density" name="density">
              <Select>
                <Option value="comfortable">Comfortable (Default)</Option>
                <Option value="compact">Compact</Option>
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Default Chart Type" name="chartPreference">
              <Select>
                <Option value="area">📈 Area / Line</Option>
                <Option value="bar">📊 Bar</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Collapse Sidebar by Default" name="sidebarCollapsedByDefault" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="High Contrast Mode" name="highContrast" valuePropName="checked">
              <Switch />
            </Form.Item>
            <div className="qs-settings-hint">Increases text and border contrast for accessibility.</div>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Reduce Motion" name="reducedMotion" valuePropName="checked">
              <Switch />
            </Form.Item>
            <div className="qs-settings-hint">Disables slide-in and fade animations across the app.</div>
          </Col>
        </Row>

        <Divider style={{ borderColor: 'var(--border-subtle)' }} />
        <Space>
          <Button type="primary" icon={<SaveOutlined />} htmlType="submit">Save Appearance</Button>
        </Space>
      </Form>
    </div>
  );
}
