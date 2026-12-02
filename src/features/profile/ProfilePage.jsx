// src/features/profile/ProfilePage.jsx
// Your investor profile (one person) and Quanty's memory. Stored on this computer only.
// There are NO bank, broker, PAN, Aadhaar or card fields, on purpose.

import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Form,
    Input,
    InputNumber,
    Popconfirm,
    Row,
    Select,
    Skeleton,
    Typography,
    message,
} from 'antd';
import { useSettings } from '../../context/SettingsContext';
import { clearHistory, deleteProfile, fetchHistory, fetchProfile, saveProfile } from './profileApi';

const { Title, Text, Paragraph } = Typography;

const EXPERIENCE_OPTIONS = [
    { value: 'beginner', label: 'Beginner: I am just starting' },
    { value: 'intermediate', label: 'Intermediate: I have invested for a while' },
    { value: 'experienced', label: 'Experienced: I follow markets closely' },
];

const RISK_OPTIONS = [
    { value: 'low', label: 'Low: I get very uncomfortable when my money falls' },
    { value: 'medium', label: 'Medium: I can handle moderate ups and downs' },
    { value: 'high', label: 'High: I can handle big swings for higher potential' },
];

function ProfileForm({ profile, onSave }) {
    const [form] = Form.useForm();
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        let values;
        try {
            values = await form.validateFields();
        } catch {
            return;
        }
        setSaving(true);
        try {
            await onSave(values);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Form
            form={form}
            layout="vertical"
            initialValues={{
                displayName: profile?.displayName,
                email: profile?.email ?? undefined,
                experience: profile?.experience,
                riskTolerance: profile?.riskTolerance,
                horizonYears: profile?.horizonYears ?? undefined,
                monthlyInvestable: profile?.monthlyInvestable ?? undefined,
                goals: profile?.goals ?? undefined,
            }}
        >
            <Row gutter={16}>
                <Col xs={24} md={12}>
                    <Form.Item
                        name="displayName"
                        label="Your name"
                        rules={[{ required: true, whitespace: true, message: 'Enter your name' }, { max: 60 }]}
                    >
                        <Input />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item
                        name="email"
                        label="Email (optional)"
                        extra="Stays on this computer. It is never sent to the AI."
                        rules={[{ type: 'email', message: 'Enter a valid email or leave it empty' }]}
                    >
                        <Input />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item name="experience" label="Investing experience" rules={[{ required: true, message: 'Choose one' }]}>
                        <Select options={EXPERIENCE_OPTIONS} placeholder="Choose" />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item name="riskTolerance" label="How much risk can you handle?" rules={[{ required: true, message: 'Choose one' }]}>
                        <Select options={RISK_OPTIONS} placeholder="Choose" />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item name="horizonYears" label="Investment horizon (years)" extra="How long you can leave the money invested.">
                        <InputNumber style={{ width: '100%' }} min={0.5} max={60} />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item name="monthlyInvestable" label="Amount you can invest each month (₹)">
                        <InputNumber style={{ width: '100%' }} min={0} addonBefore="₹" />
                    </Form.Item>
                </Col>
                <Col xs={24}>
                    <Form.Item name="goals" label="Your goals (optional)" rules={[{ max: 500, message: 'Maximum 500 characters' }]}>
                        <Input.TextArea rows={3} maxLength={500} showCount placeholder="For example: build an emergency fund, save for a house in 5 years" />
                    </Form.Item>
                </Col>
            </Row>
            <Button type="primary" onClick={handleSave} loading={saving}>
                Save profile
            </Button>
        </Form>
    );
}

export default function ProfilePage() {
    const { updateSettings, settings } = useSettings();
    const [state, setState] = useState({ loading: true, error: null, profile: null, messageCount: 0 });

    const load = useCallback(async () => {
        try {
            const [profileData, historyData] = await Promise.all([fetchProfile(), fetchHistory()]);
            setState({ loading: false, error: null, profile: profileData.profile, messageCount: historyData.count });
        } catch (err) {
            setState({ loading: false, error: err.message, profile: null, messageCount: 0 });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    // Keeps the top-right profile icon in step with the saved profile.
    useEffect(() => {
        const profile = state.profile;
        if (profile && settings.profileName !== profile.displayName) {
            updateSettings({
                profileName: profile.displayName,
                profileEmail: profile.email ?? '',
                profileInitial: profile.displayName[0].toUpperCase(),
            });
        }
    }, [state.profile, settings.profileName, updateSettings]);

    const handleSave = async (values) => {
        try {
            const result = await saveProfile({
                displayName: values.displayName,
                email: values.email ?? '',
                experience: values.experience,
                riskTolerance: values.riskTolerance,
                horizonYears: values.horizonYears ?? null,
                monthlyInvestable: values.monthlyInvestable ?? null,
                goals: values.goals ?? '',
            });
            const saved = result.profile;
            updateSettings({
                profileName: saved.displayName,
                profileEmail: saved.email ?? '',
                profileInitial: saved.displayName[0].toUpperCase(),
            });
            message.success('Profile saved. Quanty will use it from now on.');
            await load();
        } catch (err) {
            message.error(err.message);
        }
    };

    const handleDeleteProfile = async () => {
        try {
            await deleteProfile();
            updateSettings({ profileName: '', profileEmail: '', profileInitial: 'U' });
            message.success('Profile deleted.');
            await load();
        } catch (err) {
            message.error(err.message);
        }
    };

    const handleClearMemory = async () => {
        try {
            await clearHistory();
            message.success("Quanty's chat memory was cleared.");
            await load();
        } catch (err) {
            message.error(err.message);
        }
    };

    return (
        <div className="qs-content fade-in">
            <Title level={3} style={{ marginTop: 0 }}>
                My profile
            </Title>

            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="Never type bank details, PAN, Aadhaar, card numbers, passwords or OTPs here or in the chat."
                description="This app never asks for them. If something that looks like one of these is typed into the chat or the goals box, it is masked before it is saved or sent."
            />

            {state.error ? (
                <Alert type="error" showIcon message="Could not load your profile" description={state.error} action={<Button size="small" onClick={load}>Retry</Button>} />
            ) : state.loading ? (
                <Card>
                    <Skeleton active paragraph={{ rows: 6 }} />
                </Card>
            ) : (
                <>
                    <Card
                        title={state.profile ? 'Your investor profile' : 'Create your profile'}
                        style={{ marginBottom: 16 }}
                        extra={
                            state.profile ? (
                                <Popconfirm title="Delete your profile?" okText="Delete" onConfirm={handleDeleteProfile}>
                                    <Button size="small" danger>
                                        Delete profile
                                    </Button>
                                </Popconfirm>
                            ) : null
                        }
                    >
                        {state.profile ? null : (
                            <Paragraph type="secondary">
                                Quanty uses this to give guidance that fits you. It is one profile for one person, stored on this computer.
                            </Paragraph>
                        )}
                        <ProfileForm key={state.profile?.updatedAt ?? 'new'} profile={state.profile} onSave={handleSave} />
                    </Card>

                    <Card title="Quanty's memory" style={{ marginBottom: 16 }}>
                        <Paragraph>
                            Quanty remembers your recent conversation so you can continue where you left off. It keeps the last 200
                            messages ({state.messageCount} saved now).
                        </Paragraph>
                        <Popconfirm title="Clear Quanty's chat memory?" okText="Clear" onConfirm={handleClearMemory}>
                            <Button disabled={state.messageCount === 0}>Clear chat memory</Button>
                        </Popconfirm>
                    </Card>

                    <Card title="What is stored, and what is sent">
                        <Paragraph>
                            <Text strong>Stored on this computer only:</Text> your profile, your portfolio records and Quanty's chat
                            memory.
                        </Paragraph>
                        <Paragraph>
                            <Text strong>Never collected:</Text> bank account or IFSC, broker logins, card numbers, PAN, Aadhaar,
                            passwords and OTPs.
                        </Paragraph>
                        <Paragraph style={{ marginBottom: 0 }}>
                            <Text strong>Sent to the AI service (Groq) when you chat:</Text> your message, your recent conversation,
                            your profile (name, experience, risk level, horizon, monthly amount and goals, but not your email), and,
                            for investing questions, a summary of your holdings.
                        </Paragraph>
                    </Card>
                </>
            )}
        </div>
    );
}