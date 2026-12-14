import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../context/SettingsContext.jsx';
import QuantyAssistant from './QuantyAssistant.jsx';

describe('Quanty dedicated assistant page', () => {
    afterEach(() => {
        vi.restoreAllMocks();
        window.localStorage.clear();
        Reflect.deleteProperty(navigator, 'clipboard');
    });

    it('loads persistent history and sends an education question without treating it as navigation', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
            if (String(url).includes('/api/assistant/history')) {
                return {
                    ok: true,
                    json: async () => ({ count: 1, messages: [{ id: 1, role: 'assistant', content: 'Saved reply' }] }),
                };
            }
            if (String(url).endsWith('/api/chat') && options.method === 'POST') {
                return {
                    ok: true,
                    json: async () => ({ reply: 'Paper trading is simulated.', ragAvailable: true, ragSources: ['guide'] }),
                };
            }
            throw new Error(`Unexpected request: ${url}`);
        });
        const navigate = vi.fn();

        render(
            <SettingsProvider>
                <QuantyAssistant onNavigate={navigate} />
            </SettingsProvider>,
        );

        expect(await screen.findByText('Saved reply')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'How does Paper Trading work?' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Show all' }));
        expect(await screen.findByText('Paper trading is simulated.')).toBeInTheDocument();
        expect(screen.getByText('Source: guide')).toBeInTheDocument();
        expect(navigate).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringContaining('/api/chat'),
            expect.objectContaining({ method: 'POST' }),
        );
        expect(document.querySelector('.qs-quanty-wrapper')).not.toBeInTheDocument();
    });

    it('shows the typing indicator only while a chat request is pending', async () => {
        let resolveChat;
        vi.spyOn(globalThis, 'fetch').mockImplementation((url, options = {}) => {
            if (String(url).includes('/api/assistant/history')) {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ count: 0, messages: [] }),
                });
            }
            if (String(url).endsWith('/api/chat') && options.method === 'POST') {
                return new Promise((resolve) => {
                    resolveChat = resolve;
                });
            }
            throw new Error(`Unexpected request: ${url}`);
        });

        render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );

        await screen.findByText(/Hi, I’m Quanty/);
        expect(screen.queryByRole('status', { name: 'Quanty is preparing a response' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'What is a candlestick?' }));
        const indicator = await screen.findByRole('status', { name: 'Quanty is preparing a response' });
        expect(indicator.querySelectorAll('.qs-quanty-typing-dot')).toHaveLength(3);

        await act(async () => {
            resolveChat({
                ok: true,
                json: async () => ({ reply: 'Candlesticks show price movement.' }),
            });
        });

        fireEvent.click(await screen.findByRole('button', { name: 'Show all' }));
        expect(await screen.findByText('Candlesticks show price movement.')).toBeInTheDocument();
        await waitFor(() => {
            expect(screen.queryByRole('status', { name: 'Quanty is preparing a response' })).not.toBeInTheDocument();
        });
    });

    it('routes explicit navigation commands from Quanty', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ({
            ok: true,
            json: async () => ({ count: 0, messages: [] }),
        }));
        const navigate = vi.fn();

        render(
            <SettingsProvider>
                <QuantyAssistant onNavigate={navigate} />
            </SettingsProvider>,
        );

        await screen.findByText(/Hi, I’m Quanty/);
        const input = screen.getByRole('textbox', { name: 'Message Quanty' });
        fireEvent.change(input, { target: { value: 'Open Trading Academy' } });
        fireEvent.click(screen.getByRole('button', { name: /Send/ }));

        await waitFor(() => expect(navigate).toHaveBeenCalledWith('trading-academy'));
    });

    it('saves replies locally and supports copy, local feedback, and regeneration', async () => {
        const replies = ['First **reply**', 'Regenerated **reply**'];
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
            if (String(url).includes('/api/assistant/history')) {
                return { ok: true, json: async () => ({ count: 0, messages: [] }) };
            }
            if (String(url).endsWith('/api/chat') && options.method === 'POST') {
                return { ok: true, json: async () => ({ reply: replies.shift() }) };
            }
            throw new Error(`Unexpected request: ${url}`);
        });

        render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );

        await screen.findByText(/Hi, I’m Quanty/);
        fireEvent.click(screen.getByRole('button', { name: 'What is a candlestick?' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Show all' }));
        await waitFor(() => expect(document.querySelector('.qs-quanty-page-messages')).toHaveTextContent('First reply'));

        const copyButtons = screen.getAllByRole('button', { name: /Copy response/ });
        fireEvent.click(copyButtons[copyButtons.length - 1]);
        await waitFor(() => expect(writeText).toHaveBeenCalledWith('First **reply**'));
        expect(await screen.findByRole('button', { name: /Response copied/ })).toBeInTheDocument();

        const helpfulButtons = screen.getAllByRole('button', { name: 'Mark response helpful' });
        fireEvent.click(helpfulButtons[helpfulButtons.length - 1]);
        const updatedHelpfulButtons = screen.getAllByRole('button', { name: 'Mark response helpful' });
        expect(updatedHelpfulButtons[updatedHelpfulButtons.length - 1]).toHaveAttribute('aria-pressed', 'true');

        const regenerateButtons = screen.getAllByRole('button', { name: 'Regenerate response' });
        fireEvent.click(regenerateButtons[regenerateButtons.length - 1]);
        await waitFor(() => expect(document.querySelector('.qs-quanty-page-messages')).toHaveTextContent('Regenerated reply'));
        expect(fetchMock.mock.calls.filter(([url, options]) => String(url).endsWith('/api/chat') && options.method === 'POST')).toHaveLength(2);
        await waitFor(() => {
            const saved = JSON.parse(window.localStorage.getItem('quantsentinel-quanty-chats-v1'));
            expect(saved.chats.some((chat) => chat.messages.some((item) => item.content === 'Regenerated **reply**'))).toBe(true);
        });
    });

    it('restores a valid browser chat before server history and makes New chat display-only', async () => {
        window.localStorage.setItem('quantsentinel-quanty-chat-v1', JSON.stringify({
            version: 1,
            messages: [
                { id: 'local-user', role: 'user', content: 'Cached question' },
                { id: 'local-reply', role: 'assistant', content: 'Cached reply' },
            ],
        }));
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
            if (String(url).includes('/api/assistant/history')) {
                return {
                    ok: true,
                    json: async () => ({
                        count: 2,
                        messages: [{ id: 1, role: 'user', content: 'Older server question' }, { id: 2, role: 'assistant', content: 'Older server reply' }],
                    }),
                };
            }
            throw new Error(`Unexpected request: ${url}`);
        });

        render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );

        expect(await screen.findByText('Cached reply')).toBeInTheDocument();
        expect(screen.queryByText('Older server reply')).not.toBeInTheDocument();
        const newChatButtons = screen.getAllByRole('button', { name: /New chat/ });
        fireEvent.click(newChatButtons[newChatButtons.length - 1]);
        expect(screen.getByText(/Hi, I’m Quanty/)).toBeInTheDocument();
        expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false);
    });

    it('recovers from corrupted local chat data and confirms before clearing server history', async () => {
        window.localStorage.setItem('quantsentinel-quanty-chat-v1', '{invalid');
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
            if (String(url).includes('/api/assistant/history') && options.method !== 'DELETE') {
                return {
                    ok: true,
                    json: async () => ({
                        count: 2,
                        messages: [{ id: 1, role: 'user', content: 'Old question' }, { id: 2, role: 'assistant', content: 'Old answer' }],
                    }),
                };
            }
            if (String(url).includes('/api/assistant/history') && options.method === 'DELETE') {
                return { ok: true, json: async () => ({ success: true }) };
            }
            throw new Error(`Unexpected request: ${url}`);
        });

        render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );

        expect(await screen.findByText('Old answer')).toBeInTheDocument();
        await waitFor(() => {
            expect(JSON.parse(window.localStorage.getItem('quantsentinel-quanty-chats-v1')).version).toBe(1);
        });

        fireEvent.click(screen.getByRole('button', { name: /Clear chat/ }));
        expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false);
        expect(await screen.findByText('Clear shared chat history?')).toBeInTheDocument();
        const clearButtons = screen.getAllByRole('button', { name: /Clear chat/ });
        fireEvent.click(clearButtons[clearButtons.length - 1]);

        await waitFor(() => {
            expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(true);
            expect(screen.getByText('Old answer')).toBeInTheDocument();
        });
    });

    it('saves separate chats, restores the selected chat, and deletes only the confirmed chat', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
            if (String(url).includes('/api/assistant/history') && options.method !== 'DELETE') {
                return { ok: true, json: async () => ({ count: 0, messages: [] }) };
            }
            if (String(url).endsWith('/api/chat') && options.method === 'POST') {
                const { message } = JSON.parse(options.body);
                return {
                    ok: true,
                    json: async () => ({ reply: message.startsWith('First') ? 'First real answer.' : 'Second real answer.' }),
                };
            }
            throw new Error(`Unexpected request: ${url}`);
        });

        const firstView = render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );

        const input = screen.getByRole('textbox', { name: 'Message Quanty' });
        await screen.findByText(/Hi, I’m Quanty/);
        fireEvent.change(input, { target: { value: 'First conversation title is longer than thirty characters' } });
        fireEvent.click(screen.getByRole('button', { name: /Send/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'Show all' }));
        expect(await screen.findByText('First real answer.')).toBeInTheDocument();

        await waitFor(() => {
            const saved = JSON.parse(window.localStorage.getItem('quantsentinel-quanty-chats-v1'));
            expect(saved.chats).toHaveLength(1);
        });
        const firstChat = JSON.parse(window.localStorage.getItem('quantsentinel-quanty-chats-v1')).chats[0];
        expect(Array.from(firstChat.title).length).toBeLessThanOrEqual(30);

        const newChatButtons = screen.getAllByRole('button', { name: /New chat/ });
        fireEvent.click(newChatButtons[newChatButtons.length - 1]);
        fireEvent.change(screen.getByRole('textbox', { name: 'Message Quanty' }), { target: { value: 'Second conversation question' } });
        fireEvent.click(screen.getByRole('button', { name: /Send/ }));
        fireEvent.click(await screen.findByRole('button', { name: 'Show all' }));
        expect(await screen.findByText('Second real answer.')).toBeInTheDocument();

        fireEvent.click(screen.getByText(firstChat.title).closest('.qs-quanty-chat-list-select'));
        expect(await screen.findByText('First real answer.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Show all' })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Delete chat: Second conversation question' }));
        expect(await screen.findByText('Delete this chat?')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }));
        await waitFor(() => {
            const saved = JSON.parse(window.localStorage.getItem('quantsentinel-quanty-chats-v1'));
            expect(saved.chats).toHaveLength(1);
            expect(saved.chats[0].id).toBe(firstChat.id);
        });
        expect(screen.getByText('First real answer.')).toBeInTheDocument();

        firstView.unmount();
        render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );
        expect(await screen.findByText('First real answer.')).toBeInTheDocument();
        expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/assistant/history'))).toHaveLength(1);
    });

    it('reveals only new API replies gradually and Show all completes them', async () => {
        const longReply = 'Quanty reveals this completed API response at a readable pace without changing the backend response.';
        vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
            if (String(url).includes('/api/assistant/history')) {
                return { ok: true, json: async () => ({ count: 0, messages: [] }) };
            }
            if (String(url).endsWith('/api/chat') && options.method === 'POST') {
                return { ok: true, json: async () => ({ reply: longReply }) };
            }
            throw new Error(`Unexpected request: ${url}`);
        });

        render(
            <SettingsProvider>
                <QuantyAssistant />
            </SettingsProvider>,
        );

        await screen.findByText(/Hi, I’m Quanty/);
        fireEvent.click(screen.getByRole('button', { name: 'What is a candlestick?' }));
        const showAllButton = await screen.findByRole('button', { name: 'Show all' });
        expect(document.querySelector('.qs-quanty-page-messages')).not.toHaveTextContent(longReply);
        fireEvent.click(showAllButton);
        expect(document.querySelector('.qs-quanty-page-messages')).toHaveTextContent(longReply);
    });
});
