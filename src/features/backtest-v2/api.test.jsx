import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchBacktestV2 } from './api';
import { API_URL } from '../../services/config';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('Backtest V2 API integration', () => {
    it('uses the central Node API origin rather than the Vite origin', async () => {
        const payload = {
            meta: { stocksUsed: ['TCS'] },
            strategies: [{ id: 'baseline', name: 'Baseline', perStock: {}, aggregate: {} }],
        };
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: vi.fn().mockResolvedValue(payload),
        });
        vi.stubGlobal('fetch', fetchMock);

        await expect(fetchBacktestV2()).resolves.toEqual(payload);
        expect(fetchMock).toHaveBeenCalledWith(
            `${API_URL}/api/backtest-v2-results`,
            expect.objectContaining({
                headers: { Accept: 'application/json' },
            })
        );
    });

    it('returns a clear backend-reachability error', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network failure')));

        await expect(fetchBacktestV2()).rejects.toThrow('Cannot reach the backend');
    });

    it('preserves HTTP error payload details', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
            ok: false,
            status: 500,
            json: vi.fn().mockResolvedValue({ error: 'Backtest results unavailable' }),
        }));

        await expect(fetchBacktestV2()).rejects.toThrow('Backtest results unavailable');
    });
});
