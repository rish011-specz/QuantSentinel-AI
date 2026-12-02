import { useCallback, useEffect, useRef, useState } from 'react';
import { getMarketOverview } from '../services/api';

const OPEN_MS = 15 * 1000; // market open
const CLOSED_MS = 2 * 60 * 1000; // market closed
const HIDDEN_MS = 60 * 1000; // browser tab in the background

// Loads the market overview and keeps it fresh.
// Refreshes every 15 s while the market is open, and slower otherwise.
export default function useMarketOverview() {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const dataRef = useRef(null);
    const runRef = useRef(null);

    useEffect(() => {
        let cancelled = false;
        let timer = null;
        let controller = null;

        const run = async () => {
            clearTimeout(timer);
            controller?.abort();
            controller = new AbortController();
            const { signal } = controller;
            setRefreshing(true);

            try {
                const result = await getMarketOverview({ signal });
                if (cancelled || signal.aborted) return;
                dataRef.current = result;
                setData(result);
                setError(null);
            } catch (err) {
                if (cancelled || signal.aborted) return;
                setError(err);
            }

            if (cancelled || signal.aborted) return;
            setLoading(false);
            setRefreshing(false);

            const open = dataRef.current?.market?.isOpen;
            const delay = document.visibilityState === 'hidden' ? HIDDEN_MS : open ? OPEN_MS : CLOSED_MS;
            timer = setTimeout(run, delay);
        };

        runRef.current = run;
        run();

        return () => {
            cancelled = true;
            clearTimeout(timer);
            controller?.abort();
        };
    }, []);

    const refresh = useCallback(() => runRef.current?.(), []);

    return { data, error, loading, refreshing, refresh };
}