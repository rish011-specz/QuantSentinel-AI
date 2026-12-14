import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GlobalMarketsPage from './GlobalMarketsPage';

describe('Global Markets honest placeholder', () => {
    it('discloses unavailable feeds instead of displaying or simulating global prices', () => {
        const navigate = vi.fn();
        render(<GlobalMarketsPage onNavigate={navigate} />);

        expect(screen.getByRole('heading', { name: 'Global Markets' })).toBeInTheDocument();
        expect(screen.getByText('No global market feed is connected')).toBeInTheDocument();
        expect(screen.getAllByText('Not connected')).toHaveLength(5);
    });
});
