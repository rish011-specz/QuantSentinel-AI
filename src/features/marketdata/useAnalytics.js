// src/features/marketdata/useAnalytics.js
import { useCallback, useEffect, useState } from 'react';
import { fetchPortfolioAnalytics } from './dataApi';

// Loads portfolio value history and risk metrics. Reloads whenever refreshKey changes.
export default function useAnalytics(refreshKey) {
    const [state, setState] = useState({ loading: true, error: null, data: null });

    const load = useCallback(async () => {
        setState((previous) => ({ ...previous, loading: true, error: null }));
        try {
            setState({ loading: false, error: null, data: await fetchPortfolioAnalytics() });
        } catch (err) {
            setState({ loading: false, error: err.message, data: null });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load, refreshKey]);

    return { ...state, reload: load };
}