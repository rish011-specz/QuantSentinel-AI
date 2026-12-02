import React from 'react';
import { Form, Select, Switch, Button, Space, Divider, message, Row, Col, InputNumber, Tag, Alert } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

const { Option } = Select;

export default function MarketDataSettings() {
  const { settings, updateSettings } = useSettings();
  const [form] = Form.useForm();

  React.useEffect(() => {
    form.setFieldsValue({
      marketRegion: settings.marketRegion,
      defaultWatchlistSymbol: settings.defaultWatchlistSymbol,
      defaultChartTimeframe: settings.defaultChartTimeframe,
      autoRefresh: settings.autoRefresh,
      refreshInterval: settings.refreshInterval,
      paperTradingMode: settings.paperTradingMode,
      chartPreference: settings.chartPreference,
    });
  }, [settings, form]);

  const onSave = (values) => {
    updateSettings(values);
    message.success('Market data settings saved');
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">📊 Market Data & Trading</div>
        <div className="qs-settings-section-desc">Configure market region, watchlist, and chart preferences.</div>
      </div>

      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 24 }}
        message="Sample Data Only"
        description="All market data shown is simulated sample data for demonstration. No broker connection is active. API Connection Status: Not Connected."
      />

      <Form form={form} layout="vertical" onFinish={onSave} className="qs-settings-form">
        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Market Region" name="marketRegion">
              <Select>
                <Option value="US">🇺🇸 United States</Option>
                <Option value="EU">🇪🇺 Europe</Option>
                <Option value="UK">🇬🇧 United Kingdom</Option>
                <Option value="JP">🇯🇵 Japan</Option>
                <Option value="IN">🇮🇳 India</Option>
                <Option value="CN">🇨🇳 China</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Default Watchlist Symbol" name="defaultWatchlistSymbol">
              <Select>
                {['AAPL', 'MSFT', 'NVDA', 'TSLA', 'META', 'AMZN', 'JPM', 'GOOGL'].map(s => (
                  <Option key={s} value={s}>{s}</Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Default Chart Timeframe" name="defaultChartTimeframe">
              <Select>
                <Option value="1W">1 Week</Option>
                <Option value="1M">1 Month</Option>
                <Option value="3M">3 Months</Option>
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Default Chart Type" name="chartPreference">
              <Select>
                <Option value="area">📈 Area / Line</Option>
                <Option value="bar">📊 Bar</Option>
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Auto-Refresh Data" name="autoRefresh" valuePropName="checked">
              <Switch />
            </Form.Item>
            <div className="qs-settings-hint">Simulates data refresh intervals. No live API is active.</div>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="Refresh Interval (seconds)" name="refreshInterval">
              <InputNumber min={10} max={300} style={{ width: '100%' }} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col xs={24} md={12}>
            <Form.Item label="Paper Trading Mode" name="paperTradingMode" valuePropName="checked">
              <Switch />
            </Form.Item>
            <div className="qs-settings-hint">
              <Tag color="orange">Demo Only</Tag> Paper trading is always active. No real orders are placed.
            </div>
          </Col>
        </Row>

        <div className="qs-settings-group" style={{ marginTop: 16 }}>
          <div className="qs-settings-group-title">API Connection Status</div>
          <div className="qs-settings-row">
            <span className="qs-settings-row-label">Broker API</span>
            <Tag color="red">Not Connected</Tag>
          </div>
          <div className="qs-settings-row">
            <span className="qs-settings-row-label">Market Data Feed</span>
            <Tag color="orange">Sample Data</Tag>
          </div>
          <div className="qs-settings-notice qs-settings-notice--info" style={{ marginTop: 8 }}>
            To connect a real broker or data feed, backend API integration is required. This feature is not yet implemented.
          </div>
        </div>

        <Divider style={{ borderColor: 'var(--border-subtle)' }} />
        <Button type="primary" icon={<SaveOutlined />} htmlType="submit">Save Market Settings</Button>
      </Form>
    </div>
  );
}
