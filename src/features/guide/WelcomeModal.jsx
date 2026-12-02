// src/features/guide/WelcomeModal.jsx
// First-visit welcome message. Shown once per browser.

import React, { useState } from 'react';
import { Button, Modal, Typography } from 'antd';

const { Paragraph, Text } = Typography;
const KEY = 'qs_welcome_v1';

function alreadySeen() {
    try {
        return localStorage.getItem(KEY) === 'yes';
    } catch {
        return false;
    }
}

export default function WelcomeModal({ onNavigate }) {
    const [open, setOpen] = useState(() => !alreadySeen());

    const close = (page) => {
        try {
            localStorage.setItem(KEY, 'yes');
        } catch {
            // remembering is a convenience only
        }
        setOpen(false);
        if (page) onNavigate?.(page);
    };

    return (
        <Modal
            open={open}
            title="Welcome to QuantSentinel-AI"
            onCancel={() => close()}
            maskClosable={false}
            footer={[
                <Button key="caution" onClick={() => close('caution')}>
                    Read the caution page
                </Button>,
                <Button key="guide" onClick={() => close('guide')}>
                    Open the guide
                </Button>,
                <Button key="start" type="primary" onClick={() => close()}>
                    Start exploring
                </Button>,
            ]}
        >
            <Paragraph>
                This app helps you understand your own investments: profit and loss, how your money is split, and how risky your
                portfolio has been.
            </Paragraph>
            <Paragraph>
                <Text strong>Good to know:</Text> prices are end-of-day, not live. The app never places trades and never asks for
                bank or broker passwords. Nothing in it is investment advice.
            </Paragraph>
            <Paragraph style={{ marginBottom: 0 }}>
                New here? Open the guide for a five-step quick start.
            </Paragraph>
        </Modal>
    );
}