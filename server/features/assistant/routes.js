// server/features/assistant/routes.js
// /api/assistant: the investor profile and Quanty's chat memory (all stored on this computer).

import { Router } from 'express';
import {
    ValidationError,
    clearMessages,
    countMessages,
    deleteProfile,
    getMessages,
    getProfile,
    initAssistantTables,
    saveProfile,
} from './store.js';

export function createAssistantRouter({ db }) {
    initAssistantTables(db);
    const router = Router();

    const fail = (res, error, fallback) => {
        if (error instanceof ValidationError) return res.status(400).json({ error: error.message });
        console.error(fallback, error);
        return res.status(500).json({ error: fallback });
    };

    router.get('/profile', (req, res) => {
        try {
            res.json({ profile: getProfile(db) });
        } catch (error) {
            fail(res, error, 'Could not load the profile.');
        }
    });

    router.put('/profile', (req, res) => {
        try {
            res.json({ profile: saveProfile(db, req.body ?? {}) });
        } catch (error) {
            fail(res, error, 'Could not save the profile.');
        }
    });

    router.delete('/profile', (req, res) => {
        try {
            deleteProfile(db);
            res.json({ profile: null });
        } catch (error) {
            fail(res, error, 'Could not delete the profile.');
        }
    });

    router.get('/history', (req, res) => {
        try {
            res.json({ count: countMessages(db), messages: getMessages(db, 50) });
        } catch (error) {
            fail(res, error, 'Could not load the chat history.');
        }
    });

    router.delete('/history', (req, res) => {
        try {
            clearMessages(db);
            res.json({ count: 0 });
        } catch (error) {
            fail(res, error, 'Could not clear the chat history.');
        }
    });

    return router;
}