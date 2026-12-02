// src/features/alerts/AlertsPage.jsx
// Alerts page: reuses the Portfolio alerts panel (saved alerts, checked against your latest prices).

import React from 'react';
import { Typography } from 'antd';
import AlertsPanel from '../../components/portfolio/AlertsPanel';

const { Title } = Typography;

export default function AlertsPage() {
    return (
        <div className="qs-content fade-in">
            <Title level={3} style={{ marginTop: 0 }}>
                Alerts
            </Title>
            <AlertsPanel refreshKey={0} />
        </div>
    );
}