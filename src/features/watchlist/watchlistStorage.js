export const WATCHLIST_STORAGE_KEY = 'quantsentinel-ai.watchlist.v1';
export const WATCHLISTS_STORAGE_KEY = 'quantsentinel-ai.watchlists.v2';

const SYMBOL_PATTERN = /^[A-Z0-9&-]{1,20}$/;
const LIST_ID_PATTERN = /^[a-z0-9-]{1,80}$/;

export function normalizeWatchlistSymbol(value) {
    const symbol = String(value ?? '').trim().toUpperCase();
    if (!SYMBOL_PATTERN.test(symbol)) {
        throw new Error('Enter a valid NSE symbol, for example TCS.');
    }
    return symbol;
}

function readLegacyWatchlist(storage) {
    let saved;
    try {
        saved = storage.getItem(WATCHLIST_STORAGE_KEY);
    } catch (error) {
        throw new Error(`Could not read the browser-local watchlist. ${error.message}`);
    }
    if (saved === null) return [];

    let parsed;
    try {
        parsed = JSON.parse(saved);
    } catch {
        throw new Error('Saved watchlist data is invalid. Add a symbol to replace it.');
    }
    if (!Array.isArray(parsed)) {
        throw new Error('Saved watchlist data is invalid. Add a symbol to replace it.');
    }

    return [...new Set(parsed.map(normalizeWatchlistSymbol))];
}

export function readWatchlists(storage = globalThis.localStorage) {
    let saved;
    try {
        saved = storage.getItem(WATCHLISTS_STORAGE_KEY);
    } catch (error) {
        throw new Error(`Could not read browser-local watchlists. ${error.message}`);
    }

    if (saved === null) {
        return {
            lists: [{ id: 'main', name: 'Main', symbols: readLegacyWatchlist(storage) }],
            activeId: 'main',
        };
    }

    let parsed;
    try {
        parsed = JSON.parse(saved);
    } catch {
        throw new Error('Saved watchlists are invalid. Create a new list to replace them.');
    }
    if (!parsed || !Array.isArray(parsed.lists) || parsed.lists.length === 0) {
        throw new Error('Saved watchlists are invalid. At least one list is required.');
    }

    const ids = new Set();
    const lists = parsed.lists.map((list) => {
        const id = String(list?.id ?? '');
        const name = String(list?.name ?? '').trim();
        if (!LIST_ID_PATTERN.test(id) || ids.has(id) || !name || name.length > 32 || !Array.isArray(list.symbols)) {
            throw new Error('Saved watchlists contain an invalid list.');
        }
        ids.add(id);
        return { id, name, symbols: [...new Set(list.symbols.map(normalizeWatchlistSymbol))] };
    });
    const activeId = ids.has(parsed.activeId) ? parsed.activeId : lists[0].id;
    return { lists, activeId };
}

export function writeWatchlists(value, storage = globalThis.localStorage) {
    if (!value || !Array.isArray(value.lists) || value.lists.length === 0) {
        throw new Error('At least one watchlist is required.');
    }
    const ids = new Set();
    const lists = value.lists.map((list) => {
        const id = String(list?.id ?? '');
        const name = String(list?.name ?? '').trim();
        if (!LIST_ID_PATTERN.test(id) || ids.has(id) || !name || name.length > 32 || !Array.isArray(list.symbols)) {
            throw new Error('Use a unique list ID and a name between 1 and 32 characters.');
        }
        ids.add(id);
        return { id, name, symbols: [...new Set(list.symbols.map(normalizeWatchlistSymbol))] };
    });
    const activeId = ids.has(value.activeId) ? value.activeId : lists[0].id;
    try {
        storage.setItem(WATCHLISTS_STORAGE_KEY, JSON.stringify({ lists, activeId }));
    } catch (error) {
        throw new Error(`Could not save browser-local watchlists. ${error.message}`);
    }
}

export function readWatchlist(storage = globalThis.localStorage) {
    let hasLists;
    try {
        hasLists = storage.getItem(WATCHLISTS_STORAGE_KEY) !== null;
    } catch (error) {
        throw new Error(`Could not read the browser-local watchlist. ${error.message}`);
    }
    if (!hasLists) return readLegacyWatchlist(storage);
    const state = readWatchlists(storage);
    return state.lists.find((list) => list.id === state.activeId)?.symbols ?? [];
}

export function writeWatchlist(symbols, storage = globalThis.localStorage) {
    const normalized = [...new Set(symbols.map(normalizeWatchlistSymbol))];
    let hasLists;
    try {
        hasLists = storage.getItem(WATCHLISTS_STORAGE_KEY) !== null;
    } catch (error) {
        throw new Error(`Could not save the browser-local watchlist. ${error.message}`);
    }
    if (!hasLists) {
        try {
            storage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(normalized));
        } catch (error) {
            throw new Error(`Could not save the browser-local watchlist. ${error.message}`);
        }
        return;
    }
    const state = readWatchlists(storage);
    const lists = state.lists.map((list) => (
        list.id === state.activeId ? { ...list, symbols: normalized } : list
    ));
    writeWatchlists({ lists, activeId: state.activeId }, storage);
}
