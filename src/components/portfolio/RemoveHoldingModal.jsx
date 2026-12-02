// src/components/portfolio/RemoveHoldingModal.jsx
// Permanently removes a stock and ALL of its transactions, after the user types the symbol.

import React, { useState } from 'react';
import { Alert, Input, Modal, Typography, message } from 'antd';
import { deleteStock } from '../../services/portfolioApi';

const { Text } = Typography;

// Render this only while a holding is selected, so the form always starts fresh.
export default function RemoveHoldingModal({ holding, onClose, onRemoved }) {
    const [typed, setTyped] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState(null);

    const matches = typed.trim().toUpperCase() === holding.symbol;

    const handleOk = async () => {
        if (!matches) return;
        setSubmitting(true);
        setServerError(null);
        try {
            const result = await deleteStock(holding.stockId, holding.symbol);
            message.success(result.message);
            onRemoved();
        } catch (err) {
            setServerError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            title={`Remove ${holding.symbol} permanently?`}
            open
            onOk={handleOk}
            onCancel={onClose}
            okText="Remove permanently"
            okButtonProps={{ danger: true, disabled: !matches }}
            confirmLoading={submitting}
            maskClosable={false}
        >
            <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 16 }}
                message="This cannot be undone"
                description={`This deletes ${holding.companyName} (${holding.symbol}) and every BUY and SELL you recorded for it. Your realized P&L will change because those sales are deleted too. Your other stocks are not affected.`}
            />

            {serverError ? (
                <Alert
                    type="error"
                    showIcon
                    message="Not removed"
                    description={serverError}
                    style={{ marginBottom: 16 }}
                />
            ) : null}

            <Text>
                To confirm, type <Text strong>{holding.symbol}</Text> below:
            </Text>
            <Input
                style={{ marginTop: 8 }}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={holding.symbol}
                autoFocus
            />
        </Modal>
    );
}