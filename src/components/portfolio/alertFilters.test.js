import { describe, expect, it } from 'vitest';
import { currentAlertStatus, filterAlerts } from './alertFilters';

const alerts = [
    { id: 1, active: true, status: 'triggered', symbol: 'TCS', label: 'Price above', message: '₹4,000' },
    { id: 2, active: false, status: 'ok', symbol: null, label: 'Portfolio loss', message: 'Not triggered' },
    { id: 3, active: true, status: 'unavailable', symbol: 'INFY', label: 'Price above', message: 'No price' },
];

describe('alert list filtering', () => {
    it('treats inactive alerts as paused and filters by current status', () => {
        expect(currentAlertStatus(alerts[1])).toBe('paused');
        expect(filterAlerts(alerts, '', 'paused', 'all').map((alert) => alert.id)).toEqual([2]);
    });

    it('combines text search with stock-specific category', () => {
        expect(filterAlerts(alerts, 'infy', 'all', 'stock').map((alert) => alert.id)).toEqual([3]);
        expect(filterAlerts(alerts, 'tcs', 'unavailable', 'stock')).toEqual([]);
    });
});
