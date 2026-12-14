// src/features/alerts/AlertsPage.jsx
// Alerts page: reuses the Portfolio alerts panel (saved alerts, checked against your latest prices).

import React from 'react';
import { Typography } from 'antd';
import AlertsPanel from '../../components/portfolio/AlertsPanel';
import './alertsPage.css';

const { Title } = Typography;

export default function AlertsPage() {
    return (
        <div className="qs-content qs-alerts-page fade-in">
            <header className="qs-alerts-page-header">
                <div>
                    <Title level={3}>Alerts</Title>
                    <Typography.Text type="secondary">Manage supported portfolio and stock conditions.</Typography.Text>
                </div>
            </header>
            <AlertsPanel refreshKey={0} />
        </div>
    );
}