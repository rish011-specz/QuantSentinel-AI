import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CautionPage from './CautionPage';

describe('CautionPage', () => {
    it('renders the educational and real-risk disclosures', () => {
        render(<CautionPage />);

        expect(screen.getByRole('heading', { name: 'Caution: please read before you use this app' })).toBeInTheDocument();
        expect(screen.getByText(/Educational information only/i)).toBeInTheDocument();
        expect(screen.getByText('3. The data has limits')).toBeInTheDocument();
        expect(screen.getByText('7. Your security and privacy')).toBeInTheDocument();
    });
});
