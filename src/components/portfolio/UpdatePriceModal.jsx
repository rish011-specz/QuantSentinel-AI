// src/components/portfolio/UpdatePriceModal.jsx
// Small form to enter a stock's current price by hand.
// The backend saves it as a "manual" price together with the time it was entered.

import React, { useState } from 'react';
import { Alert, Form, InputNumber, Modal, Typography, message } from 'antd';
import { updateStockPrice } from '../../services/portfolioApi';

const { Text } = Typography;

function mustBeGreaterThanZero(_, value) {
    if (value === null || value === undefined || value > 0) return Promise.resolve();
    return Promise.reject(new Error('Must be greater than 0'));
}

// Render this only while a holding is selected, so the form always starts fresh.
export default function UpdatePriceModal({ holding, onClose, onSaved }) {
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
            await updateStockPrice(holding.stockId, values.price);
            message.success(`Price updated for ${holding.symbol} (manual).`);
            onSaved();
        } catch (err) {
            setServerError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            title={`Update price: ${holding.symbol} (${holding.exchange})`}
            open
            onOk={handleOk}
            onCancel={onClose}
            okText="Save price"
            confirmLoading={submitting}
            maskClosable={false}
        >
            <Text type="secondary">{holding.companyName}</Text>

            {serverError ? (
                <Alert
                    type="error"
                    showIcon
                    message="Price not saved"
                    description={serverError}
                    style={{ marginTop: 12 }}
                />
            ) : null}

            <Form
                form={form}
                layout="vertical"
                style={{ marginTop: 16 }}
                initialValues={{ price: holding.currentPrice ?? undefined }}
            >
                <Form.Item
                    name="price"
                    label="Current price per share (₹)"
                    extra="Saved as a manual price with the time you enter it. It is not a live market price."
                    rules={[
                        { required: true, message: 'Enter the current price' },
                        { validator: mustBeGreaterThanZero },
                    ]}
                >
                    <InputNumber style={{ width: '100%' }} min={0} autoFocus />
                </Form.Item>
            </Form>
        </Modal>
    );
}