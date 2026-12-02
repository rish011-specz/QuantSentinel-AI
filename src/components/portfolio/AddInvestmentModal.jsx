// src/components/portfolio/AddInvestmentModal.jsx
// Form to record a BUY or SELL. The backend validates everything again and refuses bad transactions.

import React, { useState } from 'react';
import { Alert, DatePicker, Form, Input, InputNumber, Modal, Radio, Select, message } from 'antd';
import dayjs from 'dayjs';
import { createTransaction } from '../../services/portfolioApi';

function mustBeGreaterThanZero(_, value) {
    if (value === null || value === undefined || value > 0) return Promise.resolve();
    return Promise.reject(new Error('Must be greater than 0'));
}

export default function AddInvestmentModal({ open, onClose, onSaved }) {
    const [form] = Form.useForm();
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState(null);

    const handleCancel = () => {
        form.resetFields();
        setServerError(null);
        onClose();
    };

    const handleOk = async () => {
        let values;
        try {
            values = await form.validateFields();
        } catch {
            return; // the form already shows which fields need fixing
        }

        setSubmitting(true);
        setServerError(null);
        try {
            await createTransaction({
                type: values.type,
                symbol: values.symbol.trim(),
                exchange: values.exchange,
                company_name: values.company_name?.trim() || undefined,
                sector: values.sector?.trim() || undefined,
                quantity: values.quantity,
                price: values.price,
                fees: values.fees ?? 0,
                trade_date: values.trade_date.format('YYYY-MM-DD'),
                notes: values.notes?.trim() || undefined,
            });
            message.success(`${values.type} recorded.`);
            form.resetFields();
            onSaved();
        } catch (err) {
            setServerError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            title="Add Investment"
            open={open}
            onOk={handleOk}
            onCancel={handleCancel}
            okText="Record transaction"
            confirmLoading={submitting}
            maskClosable={false}
        >
            {serverError ? (
                <Alert
                    type="error"
                    showIcon
                    message="Transaction not saved"
                    description={serverError}
                    style={{ marginBottom: 16 }}
                />
            ) : null}

            <Form
                form={form}
                layout="vertical"
                initialValues={{
                    type: 'BUY',
                    exchange: 'NSE',
                    fees: 0,
                    trade_date: dayjs(),
                }}
            >
                <Form.Item name="type" label="Transaction type">
                    <Radio.Group optionType="button" buttonStyle="solid">
                        <Radio.Button value="BUY">Buy</Radio.Button>
                        <Radio.Button value="SELL">Sell</Radio.Button>
                    </Radio.Group>
                </Form.Item>

                <Form.Item
                    name="symbol"
                    label="Stock symbol"
                    rules={[
                        { required: true, message: 'Enter the stock symbol, for example TCS' },
                        { pattern: /^[A-Za-z0-9&-]{1,20}$/, message: 'Use letters and numbers only (up to 20 characters)' },
                    ]}
                >
                    <Input placeholder="e.g. TCS" />
                </Form.Item>

                <Form.Item name="exchange" label="Exchange" rules={[{ required: true }]}>
                    <Select
                        options={[
                            { value: 'NSE', label: 'NSE' },
                            { value: 'BSE', label: 'BSE' },
                        ]}
                    />
                </Form.Item>

                <Form.Item
                    name="company_name"
                    label="Company name"
                    extra="Needed the first time you add a stock. Optional if you already hold it."
                >
                    <Input placeholder="e.g. Tata Consultancy Services" />
                </Form.Item>

                <Form.Item
                    name="sector"
                    label="Sector (optional)"
                    extra="Leave empty if you are not sure. It will show as Unclassified."
                >
                    <Input placeholder="e.g. IT Services" />
                </Form.Item>

                <Form.Item
                    name="quantity"
                    label="Quantity"
                    rules={[
                        { required: true, message: 'Enter the quantity' },
                        { validator: mustBeGreaterThanZero },
                    ]}
                >
                    <InputNumber style={{ width: '100%' }} min={0} placeholder="Number of shares" />
                </Form.Item>

                <Form.Item
                    name="price"
                    label="Price per share (₹)"
                    rules={[
                        { required: true, message: 'Enter the price per share' },
                        { validator: mustBeGreaterThanZero },
                    ]}
                >
                    <InputNumber style={{ width: '100%' }} min={0} placeholder="Execution price" />
                </Form.Item>

                <Form.Item
                    name="fees"
                    label="Brokerage and charges (₹)"
                    extra="Total for this transaction. Leave 0 if none."
                >
                    <InputNumber style={{ width: '100%' }} min={0} />
                </Form.Item>

                <Form.Item
                    name="trade_date"
                    label="Transaction date"
                    rules={[{ required: true, message: 'Choose the transaction date' }]}
                >
                    <DatePicker
                        style={{ width: '100%' }}
                        format="DD MMM YYYY"
                        disabledDate={(current) => current && current.isAfter(dayjs(), 'day')}
                    />
                </Form.Item>

                <Form.Item name="notes" label="Notes (optional)">
                    <Input.TextArea rows={2} maxLength={500} />
                </Form.Item>
            </Form>
        </Modal>
    );
}