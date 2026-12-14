import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsProvider, useSettings } from './SettingsContext.jsx';

function SettingsProbe() {
    const { settings } = useSettings();
    return (
        <div>
            <span>{`assistant:${settings.assistantEnabled}`}</span>
            <span>{`voice:${settings.voiceCommandEnabled}`}</span>
            <span>{`floating:${Object.prototype.hasOwnProperty.call(settings, 'floatingAssistantEnabled')}`}</span>
            <span>{`corner:${Object.prototype.hasOwnProperty.call(settings, 'floatingAssistantCorner')}`}</span>
        </div>
    );
}

describe('assistant settings migration', () => {
    beforeEach(() => {
        window.localStorage.clear();
        window.localStorage.setItem('qs_settings_v1', JSON.stringify({
            assistantEnabled: false,
            voiceCommandEnabled: true,
            floatingAssistantEnabled: true,
            floatingAssistantCorner: 'top-right',
        }));
    });

    it('removes obsolete floating controls while preserving assistant and voice preferences', async () => {
        render(
            <SettingsProvider>
                <SettingsProbe />
            </SettingsProvider>,
        );

        expect(screen.getByText('assistant:false')).toBeInTheDocument();
        expect(screen.getByText('voice:true')).toBeInTheDocument();
        expect(screen.getByText('floating:false')).toBeInTheDocument();
        expect(screen.getByText('corner:false')).toBeInTheDocument();
        await waitFor(() => {
            const saved = JSON.parse(window.localStorage.getItem('qs_settings_v1'));
            expect(saved.floatingAssistantEnabled).toBeUndefined();
            expect(saved.floatingAssistantCorner).toBeUndefined();
        });
    });
});
