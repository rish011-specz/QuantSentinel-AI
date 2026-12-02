import React, { useState } from 'react';
import { Form, Input, Button, Space, Divider, message, Tag, Row, Col, Alert } from 'antd';
import { SaveOutlined, EditOutlined, UserOutlined, MailOutlined } from '@ant-design/icons';
import { useSettings } from '../../context/SettingsContext';

export default function AccountSettings() {
  const { settings, updateSettings } = useSettings();
  const [editing, setEditing] = useState(false);
  const [form] = Form.useForm();

  React.useEffect(() => {
    form.setFieldsValue({
      profileName: settings.profileName,
      profileEmail: settings.profileEmail,
      profileInitial: settings.profileInitial,
    });
  }, [settings, form]);

  const onSave = (values) => {
    updateSettings(values);
    setEditing(false);
    message.success('Profile updated');
  };

  return (
    <div className="qs-settings-section">
      <div className="qs-settings-section-header">
        <div className="qs-settings-section-title">👤 Account & Profile</div>
        <div className="qs-settings-section-desc">Manage your display profile. This is a demo — no real authentication is active.</div>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 24 }}
        message="Demo Account Mode"
        description="QuantSentinel-AI is running without a backend authentication system. The profile fields below are stored locally and are for display purposes only. Never enter a real password or personal data."
      />

      <div className="qs-account-avatar-row">
        <div className="qs-account-avatar-circle">
          {settings.profileInitial || 'D'}
        </div>
        <div>
          <div className="qs-account-name">{settings.profileName}</div>
          <div className="qs-account-email">{settings.profileEmail}</div>
          <Tag color="blue" style={{ marginTop: 6 }}>Demo Account</Tag>
        </div>
      </div>

      <Divider style={{ borderColor: 'var(--border-subtle)' }} />

      <Form form={form} layout="vertical" onFinish={onSave} className="qs-settings-form">
        <Row gutter={24}>
          <Col xs={24} md={8}>
            <Form.Item label="Avatar Initial" name="profileInitial" rules={[{ max: 2, message: '1-2 characters' }]}>
              <Input prefix={<UserOutlined />} maxLength={2} disabled={!editing} placeholder="D" />
            </Form.Item>
          </Col>
          <Col xs={24} md={16}>
            <Form.Item label="Display Name" name="profileName" rules={[{ required: true, message: 'Required' }, { max: 40 }]}>
              <Input prefix={<UserOutlined />} disabled={!editing} />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={24}>
          <Col xs={24} md={24}>
            <Form.Item label="Display Email (demo only)" name="profileEmail" rules={[{ type: 'email', message: 'Enter a valid email format' }]}>
              <Input prefix={<MailOutlined />} disabled={!editing} />
            </Form.Item>
          </Col>
        </Row>

        <Divider style={{ borderColor: 'var(--border-subtle)' }} />
        <Space>
          {!editing ? (
            <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>Edit Profile</Button>
          ) : (
            <>
              <Button type="primary" icon={<SaveOutlined />} htmlType="submit">Save</Button>
              <Button onClick={() => { setEditing(false); form.resetFields(); }}>Cancel</Button>
            </>
          )}
        </Space>
      </Form>
    </div>
  );
}
