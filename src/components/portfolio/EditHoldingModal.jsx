// src/components/portfolio/EditHoldingModal.jsx
// Edit a stock's company name and sector.
// Symbol, exchange, quantity and prices come from your transactions and are never edited here.

import React, { useState } from 'react';
import { Alert, Form, Input, Modal, Tag, Typography, message } from 'antd';
import { updateStock } from '../../services/portfolioApi';

const { Text } = Typography;

// Render this only while a holding is selected, so the form always starts fresh.
export default function EditHoldingModal({ holding, onClose, onSaved }) {
    const [form] = Form.useForm();
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState(null);

    const handleOk = async () => {
        let values;
        try {
            values = await form.validateFields();
        } catch {
            return; // the form already shows what needs fixing
        }

        setSubmitting(true);
        setServerError(null);
        try {
            await updateStock(holding.stockId, {
                company_name: values.company_name.trim(),
                sector: (values.sector ?? '').trim(),
            });
            message.success(`${holding.symbol} details updated.`);
            onSaved();
        } catch (err) {
            setServerError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            title={`Edit holding: ${holding.symbol}`}
            open
            onOk={handleOk}
            onCancel={onClose}
            okText="Save changes"
            confirmLoading={submitting}
            maskClosable={false}
        >
            <div style={{ marginBottom: 12 }}>
                <Text strong>{holding.symbol}</Text> <Tag>{holding.exchange}</Tag>
                <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        Symbol and exchange cannot be changed. Quantity and prices come from your
                        transactions, which are never edited.
                    </Text>
                </div>
            </div>

            {serverError ? (
                <Alert
                    type="error"
                    showIcon
                    message="Changes not saved"
                    description={serverError}
                    style={{ marginBottom: 12 }}
                />
            ) : null}

            <Form
                form={form}
                layout="vertical"
                initialValues={{
                    company_name: holding.companyName,
                    sector: holding.sector === 'Unclassified' ? '' : holding.sector,
                }}
            >
                <Form.Item
                    name="company_name"
                    label="Company name"
                    rules={[
                        { required: true, whitespace: true, message: 'Enter the company name' },
                        { max: 100, message: 'Maximum 100 characters' },
                    ]}
                >
                    <Input />
                </Form.Item>

                <Form.Item
                    name="sector"
                    label="Sector (optional)"
                    extra="Leave empty to show it as Unclassified."
                    rules={[{ max: 60, message: 'Maximum 60 characters' }]}
                >
                    <Input placeholder="e.g. IT Services" />
                </Form.Item>
            </Form>
        </Modal>
    );
}