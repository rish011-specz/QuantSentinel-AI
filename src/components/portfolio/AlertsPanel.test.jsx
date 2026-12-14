import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AlertsPanel from './AlertsPanel';

const api = vi.hoisted(() => ({
    createAlert: vi.fn(),
    deleteAlert: vi.fn(),
    fetchAlerts: vi.fn(),
    fetchHoldings: vi.fn(),
    setAlertActive: vi.fn(),
}));

vi.mock('../../services/portfolioApi', () => api);

const types = [{
    type: 'PORTFOLIO_VALUE_ABOVE',
    label: 'Portfolio value rises above',
    unit: '₹',
    needsStock: false,
    unavailable: null,
}];
const monitoring = { note: 'Checked on request only.', live: false };
let savedAlerts;

function makeAlert(overrides = {}) {
    return {
        id: 8,
        type: 'PORTFOLIO_VALUE_ABOVE',
        label: 'Portfolio value rises above',
        unit: '₹',
        threshold: 200000,
        stockId: null,
        symbol: null,
        exchange: null,
        active: true,
        status: 'ok',
        message: 'Not triggered.',
        ...overrides,
    };
}

describe('AlertsPanel', () => {
    beforeEach(() => {
        savedAlerts = [];
        api.fetchAlerts.mockReset();
        api.fetchHoldings.mockReset();
        api.createAlert.mockReset();
        api.deleteAlert.mockReset();
        api.setAlertActive.mockReset();
        api.fetchAlerts.mockImplementation(async () => ({
            alerts: savedAlerts.map((alert) => ({ ...alert })),
            types,
            monitoring,
        }));
        api.fetchHoldings.mockResolvedValue({ holdings: [] });
        api.setAlertActive.mockImplementation(async (id, active) => {
            savedAlerts = savedAlerts.map((alert) => (alert.id === id ? { ...alert, active } : alert));
        });
        api.deleteAlert.mockImplementation(async (id) => {
            savedAlerts = savedAlerts.filter((alert) => alert.id !== id);
        });
    });

    it('pauses and deletes an alert using the supported API actions', async () => {
        savedAlerts = [makeAlert()];
        render(<AlertsPanel refreshKey={0} />);
        const row = await screen.findByRole('row', { name: /Portfolio value rises above/ });

        fireEvent.click(within(row).getByRole('switch'));
        await waitFor(() => expect(api.setAlertActive).toHaveBeenCalledWith(8, false));
        const pausedRow = await screen.findByRole('row', { name: /Paused/ });
        expect(within(pausedRow).getByText('Paused')).toBeInTheDocument();
        fireEvent.click(within(pausedRow).getByRole('button', { name: 'Delete' }));
        const deleteButtons = await screen.findAllByRole('button', { name: 'Delete', exact: true });
        fireEvent.click(deleteButtons[deleteButtons.length - 1]);
        await waitFor(() => expect(api.deleteAlert).toHaveBeenCalledWith(8));
        expect(await screen.findByText('No alerts yet.')).toBeInTheDocument();
    });
});
