import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RealBrokerPage from './RealBrokerPage.jsx';
import {
    checkBrokerConnection,
    getConnectionStatus,
    syncBrokerAccount,
} from './realBrokerApi';

vi.mock('./realBrokerApi', () => ({
    checkBrokerConnection: vi.fn(),
    getConnectionStatus: vi.fn(),
    syncBrokerAccount: vi.fn(),
}));

describe('RealBrokerPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getConnectionStatus.mockResolvedValue({
            status: 'not_checked',
            lastCheckedAt: null,
            lastSyncedAt: null,
        });
    });

    it('shows secure setup guidance without requesting or displaying a token', async () => {
        render(<RealBrokerPage />);

        expect(await screen.findByText(/Connect using an Upstox read-only Analytics Token/i)).toBeInTheDocument();
        expect(screen.getByText(/Do not paste tokens into this page/i)).toBeInTheDocument();
        expect(screen.queryByLabelText(/token|secret|password/i)).not.toBeInTheDocument();
        expect(screen.getByText(/READ-ONLY · NO ORDER PLACEMENT/i)).toBeInTheDocument();
    });

    it('shows a disconnected state when the feature is not configured', async () => {
        getConnectionStatus.mockResolvedValue({
            status: 'disconnected',
            message: 'Read-only broker access is disabled or not configured on the server.',
        });
        render(<RealBrokerPage />);

        expect(await screen.findByText('Disconnected')).toBeInTheDocument();
        expect(screen.getByText(/Connect using an Upstox read-only Analytics Token/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Sync account data/i })).toBeDisabled();
    });

    it('verifies connection and renders synchronized broker datasets without trading controls', async () => {
        checkBrokerConnection.mockResolvedValue({
            status: 'connected',
            profile: { broker: 'UPSTOX', userName: 'Test Account', accountId: '****3456', exchanges: ['NSE'] },
            lastCheckedAt: '2026-12-13T10:00:00.000Z',
        });
        syncBrokerAccount.mockResolvedValue({
            status: 'connected',
            profile: { broker: 'UPSTOX', userName: 'Test Account', accountId: '****3456', exchanges: ['NSE'] },
            lastSyncedAt: '2026-12-13T10:01:00.000Z',
            datasets: {
                holdings: { status: 'available', data: [{ symbol: 'TCS', quantity: 2, averagePrice: 100, lastPrice: 110, pnl: 20, instrumentKey: 'NSE_EQ|1' }] },
                positions: { status: 'empty', data: [] },
                funds: { status: 'available', data: { availableMargin: 5000, usedMargin: 100, payinAmount: 0, notionalCash: 4500 } },
                orders: { status: 'available', data: [{ orderId: 'O1', symbol: 'TCS', side: 'BUY', quantity: 2, filledQuantity: 2, status: 'complete', placedAt: '2026-12-13 09:20:00' }] },
                marketData: { status: 'available', data: [{ symbol: 'TCS', lastPrice: 110, exchangeKey: 'NSE_EQ:TCS' }], omittedInstrumentCount: 0 },
            },
        });
        render(<RealBrokerPage />);

        fireEvent.click(await screen.findByRole('button', { name: /Verify connection/i }));
        await waitFor(() => expect(screen.getByText('Connected')).toBeInTheDocument());
        expect(screen.getByText('Test Account')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Sync account data/i }));
        expect((await screen.findAllByText('TCS')).length).toBeGreaterThanOrEqual(1);
        expect(await screen.findByText(/Order history · current trading day/i)).toBeInTheDocument();
        expect(screen.getByText(/Available margin/i)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /place order|buy order|sell order|cancel order/i })).not.toBeInTheDocument();
        expect(syncBrokerAccount).toHaveBeenCalledTimes(1);
    });

    it('surfaces expired-token state', async () => {
        checkBrokerConnection.mockResolvedValue({
            status: 'expired',
            message: 'The Upstox Analytics Token is expired or revoked.',
        });
        render(<RealBrokerPage />);
        fireEvent.click(await screen.findByRole('button', { name: /Verify connection/i }));
        expect(await screen.findByText(/Token expired/i)).toBeInTheDocument();
        expect(screen.getByText(/Refresh the Upstox Analytics Token/i)).toBeInTheDocument();
    });
});
