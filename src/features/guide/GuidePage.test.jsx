import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GuidePage from './GuidePage';
import { SettingsProvider } from '../../context/SettingsContext';

describe('User Guide', () => {
    it('renders quick-start and all major application guide cards', () => {
        render(<SettingsProvider><GuidePage onNavigate={vi.fn()} /></SettingsProvider>);

        expect(screen.getByRole('heading', { name: 'Guide: how QuantSentinel-AI works' })).toBeInTheDocument();
        expect(screen.getByText('Quick start')).toBeInTheDocument();
        expect(screen.getByText('What each page does')).toBeInTheDocument();
        expect(screen.getByText('Trading Academy')).toBeInTheDocument();
    });
});
