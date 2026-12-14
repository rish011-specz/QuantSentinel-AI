import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfilePage from './ProfilePage';
import { SettingsProvider } from '../../context/SettingsContext';

vi.mock('./profileApi', () => ({
    fetchProfile: vi.fn(),
    fetchHistory: vi.fn(),
    saveProfile: vi.fn(),
    deleteProfile: vi.fn(),
    clearHistory: vi.fn(),
}));

import { fetchProfile, fetchHistory } from './profileApi';

describe('ProfilePage', () => {
    beforeEach(() => {
        window.localStorage.clear();
        fetchProfile.mockResolvedValue({ profile: null });
        fetchHistory.mockResolvedValue({ count: 0 });
    });

    it('renders the real API-backed profile form and preserves empty API state', async () => {
        render(<SettingsProvider><ProfilePage /></SettingsProvider>);

        expect(await screen.findByRole('heading', { name: 'My profile' })).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Save profile' })).toBeInTheDocument());
        expect(screen.getByText('Create your profile')).toBeInTheDocument();
    });
});
