import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EodChart from './EodChart';

const candles = Array.from({ length: 45 }, (_, index) => {
    const close = 100 + index * 0.6 + Math.sin(index) * 2;
    return {
        date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
        open: close - 0.5,
        high: close + 1,
        low: close - 1,
        close,
        volume: 1000 + index * 30,
    };
});

describe('EOD chart controls', () => {
    it('switches chart style and renders selected daily technical indicators', () => {
        const onRangeChange = vi.fn();
        render(<EodChart candles={candles} symbol="TCS" range="ALL" onRangeChange={onRangeChange} />);

        expect(screen.getByRole('img', { name: 'TCS daily candles chart with volume' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('radio', { name: 'Line' }));
        expect(screen.getByRole('img', { name: 'TCS daily line chart with volume' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('checkbox', { name: 'RSI 14' }));
        fireEvent.click(screen.getByRole('checkbox', { name: 'MACD' }));
        expect(screen.getByRole('img', { name: 'RSI (14) technical indicator' })).toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'MACD (12, 26) technical indicator' })).toBeInTheDocument();
        expect(screen.getByText('VWAP requires intraday session data; it is not inferred from daily candles.')).toBeInTheDocument();
    });

    it('exposes daily range selection without implying intraday data', () => {
        const onRangeChange = vi.fn();
        render(<EodChart candles={candles} symbol="TCS" range="ALL" onRangeChange={onRangeChange} />);

        expect(screen.getByText('Intraday unavailable')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('radio', { name: '1W' }));
        expect(onRangeChange).toHaveBeenCalledWith('1W');
    });

    it('handles chart zoom with a cancelable non-passive wheel event', () => {
        render(<EodChart candles={candles} symbol="TCS" range="ALL" />);

        const chart = screen.getByRole('img', { name: 'TCS daily candles chart with volume' });
        const event = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
        act(() => chart.dispatchEvent(event));

        expect(event.defaultPrevented).toBe(true);
    });
});
