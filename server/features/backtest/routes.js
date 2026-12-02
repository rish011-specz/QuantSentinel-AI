// server/features/backtest/routes.js
// /api/backtest-v2: serves the generated Backtest V2 results to the dashboard. READ ONLY.
// It never edits the backtest engine or its results. Missing data is reported, never invented.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';

const here = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(here, '..', '..', '..');
export const DEFAULT_RESULTS_FILE = path.join(PROJECT_ROOT, 'backtest-v2.json');
export const DEFAULT_SERIES_FILE = path.join(PROJECT_ROOT, 'backtest-v2-series.json');

const PERIODS = ['train', 'val', 'test'];
const NAME_PATTERN = /^[A-Za-z0-9_&.-]{1,40}$/;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

class ReadError extends Error {
    constructor(message, { status = 500, code = 'READ_ERROR', detail = null } = {}) {
        super(message);
        this.status = status;
        this.code = code;
        this.detail = detail;
    }
}

// Reads and parses a JSON file. The parsed result is reused until the file changes.
function createReader() {
    const cache = new Map();
    return function read(file) {
        let stat;
        try {
            stat = fs.statSync(file);
        } catch {
            return null; // the file does not exist
        }
        const key = `${stat.mtimeMs}:${stat.size}`;
        const cached = cache.get(file);
        if (cached && cached.key === key) return cached.value;

        let data;
        try {
            data = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
        } catch (error) {
            throw new ReadError(`${path.basename(file)} could not be read as JSON.`, {
                code: 'INVALID_JSON',
                detail: error.message,
            });
        }
        const value = {
            data,
            info: {
                name: path.basename(file),
                sizeKb: Math.round(stat.size / 1024),
                modifiedAt: new Date(stat.mtimeMs).toISOString(),
            },
        };
        cache.set(file, { key, value });
        return value;
    };
}

// Returns { errors, warnings }. Errors stop the dashboard. Warnings are shown to the user.
export function validateResults(data) {
    const errors = [];
    const warnings = [];
    if (!isObject(data)) return { errors: ['The file does not contain a JSON object.'], warnings };

    if (!isObject(data.meta)) warnings.push('meta is missing, so the run details (dates, costs, split) cannot be shown.');
    if (!Array.isArray(data.strategies) || data.strategies.length === 0) {
        errors.push('strategies is missing or empty.');
        return { errors, warnings };
    }

    const seen = new Set();
    data.strategies.forEach((strategy, index) => {
        if (!isObject(strategy)) {
            errors.push(`Strategy #${index + 1} is not an object.`);
            return;
        }
        const label = strategy.name || `strategy #${index + 1}`;
        if (!strategy.id) errors.push(`${label} has no id.`);
        else if (seen.has(strategy.id)) errors.push(`The strategy id "${strategy.id}" appears more than once.`);
        else seen.add(strategy.id);

        if (!isObject(strategy.aggregate)) {
            warnings.push(`${label}: aggregate metrics are missing.`);
        } else {
            for (const period of PERIODS) {
                if (!isObject(strategy.aggregate[period])) warnings.push(`${label}: aggregate.${period} is missing.`);
            }
        }
        if (!isObject(strategy.perStock)) {
            warnings.push(`${label}: per-stock results are missing.`);
        } else {
            for (const period of PERIODS) {
                if (!Array.isArray(strategy.perStock[period])) warnings.push(`${label}: perStock.${period} is missing.`);
            }
        }
    });
    return { errors, warnings };
}

const hasEquityArrays = (item) =>
    isObject(item) &&
    Array.isArray(item.dates) &&
    Array.isArray(item.strategyEquity) &&
    Array.isArray(item.buyAndHoldEquity) &&
    item.dates.length > 1 &&
    item.dates.length === item.strategyEquity.length &&
    item.dates.length === item.buyAndHoldEquity.length;

// Lists which strategy, period and stock combinations have a usable series.
export function buildSeriesIndex(seriesData) {
    const root = isObject(seriesData) && isObject(seriesData.series) ? seriesData.series : null;
    if (!root) return null;

    const index = {};
    for (const [strategyId, periods] of Object.entries(root)) {
        if (!isObject(periods)) continue;
        for (const period of PERIODS) {
            const stocks = periods[period];
            if (!isObject(stocks)) continue;
            const valid = Object.keys(stocks).filter((symbol) => hasEquityArrays(stocks[symbol]));
            if (valid.length > 0) {
                if (!Object.hasOwn(index, strategyId)) index[strategyId] = {};
                index[strategyId][period] = valid;
            }
        }
    }
    return Object.keys(index).length > 0 ? index : null;
}

export function createBacktestRouter({
    resultsFile = process.env.BACKTEST_V2_JSON || DEFAULT_RESULTS_FILE,
    seriesFile = process.env.BACKTEST_V2_SERIES_JSON || DEFAULT_SERIES_FILE,
} = {}) {
    const router = Router();
    const read = createReader();

    const fail = (res, error) => {
        if (error instanceof ReadError) {
            return res.status(error.status).json({ error: error.message, code: error.code, detail: error.detail });
        }
        console.error('Backtest V2:', error);
        return res.status(500).json({ error: 'Could not load the Backtest V2 results.', code: 'INTERNAL' });
    };

    function loadSeries() {
        try {
            const loaded = read(seriesFile);
            if (!loaded) {
                return {
                    available: false,
                    reason:
                        'No series file was found. backtest-v2.json stores metrics only, so equity curves, drawdown curves and trade history cannot be shown.',
                };
            }
            const index = buildSeriesIndex(loaded.data);
            if (!index) return { available: false, reason: `${loaded.info.name} was found but contains no usable series.` };
            return { available: true, index, loaded };
        } catch (error) {
            return { available: false, reason: error.message };
        }
    }

    router.get('/', (req, res) => {
        try {
            const loaded = read(resultsFile);
            if (!loaded) {
                return res.status(404).json({
                    error: 'Backtest V2 results file not found.',
                    code: 'NOT_FOUND',
                    detail: `Expected ${path.basename(resultsFile)} in the project folder. Set BACKTEST_V2_JSON in server/.env to use another location.`,
                });
            }
            const { errors, warnings } = validateResults(loaded.data);
            if (errors.length > 0) {
                return res.status(500).json({
                    error: `${loaded.info.name} does not have the expected structure.`,
                    code: 'INVALID_STRUCTURE',
                    detail: errors.join(' '),
                });
            }
            const series = loadSeries();
            return res.json({
                results: loaded.data,
                file: loaded.info,
                warnings,
                series: series.available ? { available: true, index: series.index } : { available: false, reason: series.reason },
            });
        } catch (error) {
            return fail(res, error);
        }
    });

    router.get('/series/:strategy/:period/:symbol', (req, res) => {
        try {
            const { strategy, period, symbol } = req.params;
            if (!NAME_PATTERN.test(strategy) || !NAME_PATTERN.test(symbol) || !PERIODS.includes(period)) {
                return res.status(400).json({ error: 'Invalid strategy, period or symbol.', code: 'BAD_REQUEST' });
            }
            const series = loadSeries();
            if (!series.available) return res.status(404).json({ error: series.reason, code: 'NO_SERIES' });

            const known =
                Object.hasOwn(series.index, strategy) &&
                Object.hasOwn(series.index[strategy], period) &&
                series.index[strategy][period].includes(symbol);
            if (!known) {
                return res.status(404).json({ error: 'No series is stored for this strategy, period and stock.', code: 'NOT_FOUND' });
            }

            const item = series.loaded.data.series[strategy][period][symbol];
            return res.json({
                strategy,
                period,
                symbol,
                dates: item.dates,
                strategyEquity: item.strategyEquity,
                buyAndHoldEquity: item.buyAndHoldEquity,
                trades: Array.isArray(item.trades) ? item.trades : null,
            });
        } catch (error) {
            return fail(res, error);
        }
    });

    return router;
}