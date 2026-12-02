// src/components/portfolio/GoalsPanel.jsx
// Optional goals: target portfolio value and target invested amount, with progress.
// The timeline is a HYPOTHETICAL what-if based on assumptions the user types in. It is not a prediction.

import React, { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Col,
    Form,
    InputNumber,
    Popconfirm,
    Progress,
    Row,
    Skeleton,
    Space,
    Tag,
    Typography,
    message,
} from 'antd';
import dayjs from 'dayjs';
import { deleteGoal, fetchGoal, saveGoal } from '../../services/portfolioApi';

const { Text } = Typography;

function formatInr(value) {
    return `₹${Number(value).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function describeMonths(months) {
    const years = Math.floor(months / 12);
    const rest = months % 12;
    const parts = [];
    if (years > 0) parts.push(`${years} year${years === 1 ? '' : 's'}`);
    if (rest > 0) parts.push(`${rest} month${rest === 1 ? '' : 's'}`);
    return parts.join(' ');
}

function ProgressCard({ title, caption, progress }) {
    if (!progress) return null;
    return (
        <Card size="small" title={title} style={{ height: '100%' }}>
            {progress.available ? (
                <>
                    <Progress
                        percent={Math.min(progress.percent, 100)}
                        status={progress.percent >= 100 ? 'success' : 'active'}
                    />
                    <div style={{ fontSize: 16, fontWeight: 600 }}>
                        {formatInr(progress.current)} of {formatInr(progress.target)} ({progress.percent.toFixed(1)}%)
                    </div>
                    <Text type="secondary">
                        {progress.percent >= 100 ? 'Target reached.' : `${formatInr(progress.remaining)} to go.`}
                    </Text>
                    <div style={{ marginTop: 6 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {caption}
                        </Text>
                    </div>
                </>
            ) : (
                <Alert type="info" showIcon message="Not known yet" description={progress.reason} />
            )}
        </Card>
    );
}

function ProjectionCard({ goal, projection }) {
    if (goal.targetValue === null) return null;

    let body;
    if (!projection) {
        body = (
            <Alert
                type="info"
                showIcon
                message="Add an assumed annual return below to see a what-if timeline."
            />
        );
    } else if (!projection.available) {
        body = <Alert type="info" showIcon message="Not available yet" description={projection.reason} />;
    } else if (projection.reached && projection.months === 0) {
        body = <Text>Your portfolio value is already at or above this target.</Text>;
    } else if (projection.reached) {
        body = (
            <Text>
                If your portfolio grew by {projection.assumptions.annualReturnPercent}% a year and you added{' '}
                {formatInr(projection.assumptions.monthlyContribution)} a month, it would reach your target in about{' '}
                <b>{describeMonths(projection.months)}</b> (around {dayjs().add(projection.months, 'month').format('MMM YYYY')}).
            </Text>
        );
    } else {
        body = (
            <Text>
                Under these assumptions your target is not reached within 50 years. Try a higher monthly addition or a
                different target.
            </Text>
        );
    }

    return (
        <Card
            size="small"
            title={
                <Space>
                    What-if timeline <Tag color="gold">Hypothetical</Tag>
                </Space>
            }
            style={{ marginTop: 16 }}
        >
            {body}
            <div style={{ marginTop: 8 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>
                    This is a calculation from the assumptions you entered, not a forecast and not a promise of returns. Real
                    returns can be higher, lower or negative.
                </Text>
            </div>
        </Card>
    );
}

function GoalForm({ goal, onSaved }) {
    const [form] = Form.useForm();
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        let values;
        try {
            values = await form.validateFields();
        } catch {
            return;
        }
        if ((values.targetValue ?? null) === null && (values.targetInvested ?? null) === null) {
            message.error('Set a target portfolio value or a target invested amount.');
            return;
        }

        setSaving(true);
        try {
            await saveGoal({
                target_value: values.targetValue ?? null,
                target_invested: values.targetInvested ?? null,
                expected_annual_return: values.annualReturn ?? null,
                monthly_contribution: values.monthly ?? null,
            });
            message.success('Goal saved.');
            onSaved();
        } catch (err) {
            message.error(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Form
            form={form}
            layout="vertical"
            initialValues={{
                targetValue: goal?.targetValue ?? undefined,
                targetInvested: goal?.targetInvested ?? undefined,
                annualReturn: goal?.expectedAnnualReturn ?? undefined,
                monthly: goal?.monthlyContribution ?? undefined,
            }}
        >
            <Row gutter={16}>
                <Col xs={24} md={12}>
                    <Form.Item name="targetValue" label="Target portfolio value (₹)" extra="Compared with your portfolio's current value.">
                        <InputNumber style={{ width: '100%' }} min={0} />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item
                        name="targetInvested"
                        label="Target amount invested (₹)"
                        extra="Compared with the cost of the shares you currently hold."
                    >
                        <InputNumber style={{ width: '100%' }} min={0} />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item
                        name="annualReturn"
                        label="Assumed annual return (% per year, optional)"
                        extra="Only used for the what-if timeline. It is your assumption, not a prediction."
                    >
                        <InputNumber style={{ width: '100%' }} min={-50} max={100} />
                    </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                    <Form.Item name="monthly" label="Planned monthly addition (₹, optional)" extra="Used only for the what-if timeline.">
                        <InputNumber style={{ width: '100%' }} min={0} />
                    </Form.Item>
                </Col>
            </Row>
            <Button type="primary" onClick={handleSave} loading={saving}>
                Save goal
            </Button>
        </Form>
    );
}

export default function GoalsPanel({ refreshKey }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setData(await fetchGoal());
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load, refreshKey]);

    const handleClear = async () => {
        try {
            await deleteGoal();
            message.success('Goal cleared.');
            load();
        } catch (err) {
            message.error(err.message);
        }
    };

    if (error) {
        return (
            <Alert
                type="error"
                showIcon
                message="Could not load your goal"
                description={error}
                action={
                    <Button size="small" onClick={load}>
                        Retry
                    </Button>
                }
            />
        );
    }

    if (loading && !data) {
        return (
            <Card>
                <Skeleton active paragraph={{ rows: 6 }} />
            </Card>
        );
    }

    const { goal, progress } = data;

    return (
        <div>
            {goal ? (
                <>
                    <Row gutter={[16, 16]}>
                        <Col xs={24} lg={12}>
                            <ProgressCard
                                title="Portfolio value goal"
                                caption="Actual result: uses the manual prices you entered."
                                progress={progress.value}
                            />
                        </Col>
                        <Col xs={24} lg={12}>
                            <ProgressCard
                                title="Amount invested goal"
                                caption="Actual result: cost of the shares you currently hold."
                                progress={progress.invested}
                            />
                        </Col>
                    </Row>
                    <ProjectionCard goal={goal} projection={progress.projection} />
                </>
            ) : (
                <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="No goal set yet"
                    description="Goals are optional. Set a target below to track your progress."
                />
            )}

            <Card
                size="small"
                title={goal ? 'Edit your goal' : 'Set your goal'}
                style={{ marginTop: 16 }}
                extra={
                    goal ? (
                        <Popconfirm title="Clear your goal?" okText="Clear" onConfirm={handleClear}>
                            <Button size="small" danger>
                                Clear goal
                            </Button>
                        </Popconfirm>
                    ) : null
                }
            >
                <GoalForm key={goal?.updatedAt ?? 'new'} goal={goal} onSaved={load} />
            </Card>
        </div>
    );
}