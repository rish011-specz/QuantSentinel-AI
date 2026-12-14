import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import TradingAcademyPage from './TradingAcademyPage.jsx';
import { ACADEMY_MODULES } from './curriculum.js';
import { SettingsProvider } from '../../context/SettingsContext';

describe('Trading Academy', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it('offers twelve selectable modules and interactive schematic candle learning', () => {
        render(<SettingsProvider><TradingAcademyPage /></SettingsProvider>);

        expect(ACADEMY_MODULES).toHaveLength(12);
        expect(screen.getByText(/0 \/ 12/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Understanding Candlestick Charts/ }));
        expect(screen.getByText('Explore one schematic candle')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Long upper wick' }));
        expect(screen.getByText('Price reached higher during the period and finished nearer the open.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Mark module complete/ }));
        expect(screen.getByText(/1 \/ 12/)).toBeInTheDocument();
        expect(JSON.parse(window.localStorage.getItem('quantsentinel-academy-progress-v1'))).toEqual(['candlesticks']);
    });

    it('filters the glossary using the search field', () => {
        render(<SettingsProvider><TradingAcademyPage /></SettingsProvider>);
        fireEvent.click(screen.getByRole('button', { name: /Understanding Charts/ }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Search trading glossary' }), { target: { value: 'liquidity' } });

        expect(screen.getByText('Liquidity')).toBeInTheDocument();
        expect(screen.queryByText('Breakout')).not.toBeInTheDocument();
    });
});
