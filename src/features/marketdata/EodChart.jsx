import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Checkbox, Segmented, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { filterCandlesByRange, withTechnicalIndicators } from './chartIndicators';
import './eodChart.css';

const { Text } = Typography;

const WIDTH = 1000;
const HEIGHT = 410;
const LEFT = 68;
const RIGHT = 18;
const TOP = 18;
const PRICE_BOTTOM = 275;
const VOLUME_TOP = 310;
const VOLUME_BOTTOM = 370;
const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
const RANGE_OPTIONS = ['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL'];
const OVERLAYS = [
    { label: 'SMA 20', value: 'sma20' },
    { label: 'EMA 20', value: 'ema20' },
    { label: 'Bollinger Bands', value: 'bollinger' },
    { label: 'RSI 14', value: 'rsi14' },
    { label: 'MACD', value: 'macd' },
    { label: 'Volume SMA 20', value: 'volumeSma20' },
];
const COLORS = {
    positive: 'var(--accent-green)',
    negative: 'var(--accent-red)',
    sma20: 'var(--accent-gold)',
    ema20: 'var(--accent-cyan)',
    bollinger: 'var(--accent-purple)',
    rsi: 'var(--accent-purple)',
    macd: 'var(--accent-cyan)',
};

const formatPrice = (value, unit) => (
    `${unit}${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
);
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const linePath = (rows, key, xAt, yAt) => {
    let active = false;
    return rows.reduce((path, row, index) => {
        if (!finite(row[key])) {
            active = false;
            return path;
        }
        const command = `${active ? 'L' : 'M'}${xAt(index).toFixed(2)},${yAt(row[key]).toFixed(2)}`;
        active = true;
        return `${path}${command} `;
    }, '');
};

function indicatorSeries(rows, selected, xAt, yAt) {
    const series = [];
    if (selected.includes('sma20')) series.push({ key: 'sma20', color: COLORS.sma20 });
    if (selected.includes('ema20')) series.push({ key: 'ema20', color: COLORS.ema20 });
    if (selected.includes('bollinger')) {
        series.push({ key: 'bollingerUpper', color: COLORS.bollinger });
        series.push({ key: 'bollingerLower', color: COLORS.bollinger });
    }
    return series.map(({ key, color }) => (
        <path key={key} d={linePath(rows, key, xAt, yAt)} fill="none" stroke={color} strokeWidth="1.5" opacity="0.9" />
    ));
}

function MomentumPanel({ rows, start, end, keyName, label, color, unit = '' }) {
    const visible = rows.slice(start, end);
    const current = [...visible].reverse().find((row) => finite(row[keyName]));
    const values = keyName === 'macd'
        ? visible.flatMap((row) => [row.macd, row.macdSignal, row.macdHistogram].filter(finite))
        : visible.map((row) => row[keyName]).filter(finite);
    if (!values.length) {
        return <Text type="secondary" className="qs-eod-indicator-empty">{label} needs more daily history.</Text>;
    }

    const min = keyName === 'rsi14' ? 0 : Math.min(...values);
    const max = keyName === 'rsi14' ? 100 : Math.max(...values);
    const span = max - min || 1;
    const yAt = (value) => 56 - ((value - min) / span) * 44;
    const xAt = (index) => (visible.length < 2 ? 500 : 12 + (index / (visible.length - 1)) * 976);
    const path = linePath(visible, keyName, xAt, yAt);
    const signalPath = keyName === 'macd' ? linePath(visible, 'macdSignal', xAt, yAt) : '';

    return (
        <div className="qs-eod-momentum-panel">
            <div className="qs-eod-momentum-heading">
                <Text strong>{label}</Text>
                <Text type="secondary">
                    {current
                        ? `${formatPrice(current[keyName], unit)} · ${dayjs(current.date).format('DD MMM YYYY')}`
                        : 'Latest value unavailable'}
                </Text>
            </div>
            <svg viewBox="0 0 1000 68" role="img" aria-label={`${label} technical indicator`}>
                {keyName === 'rsi14' ? (
                    <>
                        <line x1="0" x2="1000" y1={yAt(70)} y2={yAt(70)} stroke="#7b8797" strokeDasharray="4 5" />
                        <line x1="0" x2="1000" y1={yAt(30)} y2={yAt(30)} stroke="#7b8797" strokeDasharray="4 5" />
                    </>
                ) : (
                    <>
                        <line x1="0" x2="1000" y1={yAt(0)} y2={yAt(0)} stroke="#7b8797" strokeDasharray="4 5" />
                        {keyName === 'macd' ? visible.map((row, index) => (
                            finite(row.macdHistogram) ? (
                                <line
                                    key={`histogram-${row.date}`}
                                    x1={xAt(index)}
                                    x2={xAt(index)}
                                    y1={yAt(0)}
                                    y2={yAt(row.macdHistogram)}
                                    stroke={row.macdHistogram >= 0 ? COLORS.positive : COLORS.negative}
                                    strokeWidth="2"
                                    opacity="0.7"
                                />
                            ) : null
                        )) : null}
                    </>
                )}
                <path d={path} fill="none" stroke={color} strokeWidth="1.8" />
                {keyName === 'macd' ? <path d={signalPath} fill="none" stroke={COLORS.sma20} strokeWidth="1.4" /> : null}
            </svg>
            {keyName === 'macd' ? (
                <Text type="secondary" className="qs-eod-indicator-legend">MACD line · signal line · histogram</Text>
            ) : null}
        </div>
    );
}

export default function EodChart({
    candles = [],
    symbol = '',
    unit = '₹',
    range = '3M',
    onRangeChange,
}) {
    const svgRef = useRef(null);
    const dragRef = useRef(null);
    const [mode, setMode] = useState('Candles');
    const [selected, setSelected] = useState([]);
    const [view, setView] = useState({ start: 0, end: candles.length });
    const [hoverIndex, setHoverIndex] = useState(null);
    const rows = useMemo(
        () => filterCandlesByRange(withTechnicalIndicators(candles), range),
        [candles, range]
    );

    useEffect(() => {
        setView({ start: 0, end: rows.length });
        setHoverIndex(null);
    }, [rows]);

    const start = Math.max(0, Math.min(view.start, Math.max(0, rows.length - 1)));
    const end = Math.max(start + 1, Math.min(view.end, rows.length));
    const visible = rows.slice(start, end);
    const spacing = visible.length > 0 ? PLOT_WIDTH / visible.length : PLOT_WIDTH;
    const xAt = (index) => LEFT + spacing * index + spacing / 2;
    const selectedRows = selected.includes('bollinger')
        ? visible.flatMap((row) => [row.low, row.high, row.bollingerUpper, row.bollingerLower].filter(finite))
        : visible.flatMap((row) => [row.low, row.high].filter(finite));
    const minPrice = selectedRows.length ? Math.min(...selectedRows) : 0;
    const maxPrice = selectedRows.length ? Math.max(...selectedRows) : 1;
    const priceSpan = maxPrice - minPrice || Math.max(maxPrice * 0.01, 1);
    const priceMin = minPrice - priceSpan * 0.06;
    const priceMax = maxPrice + priceSpan * 0.06;
    const priceY = (value) => PRICE_BOTTOM - ((value - priceMin) / (priceMax - priceMin)) * (PRICE_BOTTOM - TOP);
    const volumeMax = Math.max(1, ...visible.map((row) => row.volume || 0));
    const volumeY = (value) => VOLUME_BOTTOM - ((value || 0) / volumeMax) * (VOLUME_BOTTOM - VOLUME_TOP);
    const volumeAvailable = visible.some((row) => Number(row.volume) > 0);
    const activeIndex = hoverIndex !== null && hoverIndex >= start && hoverIndex < end
        ? hoverIndex
        : end - 1;
    const active = rows[activeIndex];
    const currentX = activeIndex >= start && activeIndex < end ? xAt(activeIndex - start) : null;
    const visibleCount = end - start;

    const indexFromPointer = (event) => {
        const bounds = svgRef.current?.getBoundingClientRect();
        if (!bounds || !visible.length) return null;
        const svgX = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
        const index = Math.floor((svgX - LEFT) / spacing);
        return Math.max(start, Math.min(end - 1, start + index));
    };

    const panTo = (pointerX) => {
        if (!dragRef.current || !rows.length) return;
        const bounds = svgRef.current?.getBoundingClientRect();
        if (!bounds) return;
        const delta = pointerX - dragRef.current.pointerX;
        const shift = Math.round((-delta / bounds.width) * visibleCount);
        const nextStart = Math.max(0, Math.min(rows.length - visibleCount, dragRef.current.start + shift));
        setView({ start: nextStart, end: nextStart + visibleCount });
    };

    const zoom = useCallback((event) => {
        if (!rows.length || rows.length < 3) return;
        event.preventDefault();
        const bounds = svgRef.current?.getBoundingClientRect();
        if (!bounds) return;
        const svgX = ((event.clientX - bounds.left) / bounds.width) * WIDTH;
        const fraction = Math.max(0, Math.min(1, (svgX - LEFT) / PLOT_WIDTH));
        const anchor = start + Math.round(fraction * visibleCount);
        const nextCount = Math.max(8, Math.min(rows.length, Math.round(visibleCount * (event.deltaY > 0 ? 1.25 : 0.8))));
        const nextStart = Math.max(0, Math.min(rows.length - nextCount, Math.round(anchor - fraction * nextCount)));
        setView({ start: nextStart, end: nextStart + nextCount });
    }, [end, rows.length, start, visibleCount]);

    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return undefined;
        svg.addEventListener('wheel', zoom, { passive: false });
        return () => svg.removeEventListener('wheel', zoom);
    }, [zoom]);

    const indicatorPaths = indicatorSeries(visible, selected, (index) => xAt(index), priceY);
    const priceLines = Array.from({ length: 5 }, (_, index) => {
        const value = priceMax - ((priceMax - priceMin) * index) / 4;
        const y = priceY(value);
        return (
            <g key={`grid-${index}`}>
                <line x1={LEFT} x2={WIDTH - RIGHT} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 5" />
                <text x={LEFT - 8} y={y + 4} textAnchor="end" className="qs-eod-axis-label">
                    {formatPrice(value, unit)}
                </text>
            </g>
        );
    });

    if (!rows.length) {
        return <div className="qs-eod-chart-empty">No daily price history is available for this range.</div>;
    }

    return (
        <div className="qs-eod-chart">
            <div className="qs-eod-chart-toolbar">
                <Space wrap size={[8, 8]}>
                    {onRangeChange ? (
                        <Segmented
                            aria-label="Daily history range"
                            options={RANGE_OPTIONS}
                            value={range}
                            onChange={onRangeChange}
                        />
                    ) : null}
                    <Segmented
                        aria-label="Chart type"
                        options={['Candles', 'Line', 'OHLC']}
                        value={mode}
                        onChange={setMode}
                    />
                </Space>
                <Space wrap size={6}>
                    <Tag color="gold">Intraday unavailable</Tag>
                    <Text type="secondary">Daily EOD candles · drag to pan · scroll to zoom</Text>
                </Space>
            </div>

            <Checkbox.Group
                className="qs-eod-indicator-controls"
                aria-label="Technical indicators"
                options={OVERLAYS}
                value={selected}
                onChange={setSelected}
            />

            <div className="qs-eod-indicator-limit">
                <Tag color="gold">VWAP unavailable</Tag>
                <Text type="secondary">VWAP requires intraday session data; it is not inferred from daily candles.</Text>
            </div>

            <div className="qs-eod-svg-wrap">
                <svg
                    ref={svgRef}
                    className="qs-eod-svg"
                    viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                    role="img"
                    aria-label={`${symbol || 'Stock'} daily ${mode.toLowerCase()} chart with volume`}
                    onPointerDown={(event) => {
                        dragRef.current = { pointerX: event.clientX, start };
                        event.currentTarget.setPointerCapture?.(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                        if (dragRef.current) panTo(event.clientX);
                        else setHoverIndex(indexFromPointer(event));
                    }}
                    onPointerUp={() => { dragRef.current = null; }}
                    onPointerCancel={() => { dragRef.current = null; }}
                    onPointerLeave={() => {
                        if (!dragRef.current) setHoverIndex(null);
                    }}
                >
                    {priceLines}
                    {visible.map((candle, index) => {
                        const x = xAt(index);
                        const isPositive = candle.close >= candle.open;
                        const color = isPositive ? COLORS.positive : COLORS.negative;
                        if (mode === 'Line') return null;
                        if (mode === 'OHLC') {
                            return (
                                <g key={candle.date} stroke={color} strokeWidth="1.7">
                                    <line x1={x} x2={x} y1={priceY(candle.high)} y2={priceY(candle.low)} />
                                    <line x1={x - 5} x2={x} y1={priceY(candle.open)} y2={priceY(candle.open)} />
                                    <line x1={x} x2={x + 5} y1={priceY(candle.close)} y2={priceY(candle.close)} />
                                </g>
                            );
                        }
                        const bodyTop = priceY(Math.max(candle.open, candle.close));
                        const bodyBottom = priceY(Math.min(candle.open, candle.close));
                        const bodyWidth = Math.max(2, Math.min(12, spacing * 0.62));
                        return (
                            <g key={candle.date} stroke={color} fill={color}>
                                <line x1={x} x2={x} y1={priceY(candle.high)} y2={priceY(candle.low)} strokeWidth="1.4" />
                                <rect
                                    x={x - bodyWidth / 2}
                                    y={bodyTop}
                                    width={bodyWidth}
                                    height={Math.max(1.5, bodyBottom - bodyTop)}
                                    strokeWidth="1"
                                />
                            </g>
                        );
                    })}
                    {mode === 'Line' ? (
                        <path
                            d={linePath(visible, 'close', (index) => xAt(index), priceY)}
                            fill="none"
                            stroke={visible.length > 1 && visible[visible.length - 1].close >= visible[0].close ? COLORS.positive : COLORS.negative}
                            strokeWidth="2"
                        />
                    ) : null}
                    {indicatorPaths}
                    {visible.map((candle, index) => (
                        <rect
                            key={`volume-${candle.date}`}
                            x={xAt(index) - Math.max(1, Math.min(7, spacing * 0.32))}
                            y={volumeAvailable ? volumeY(candle.volume) : VOLUME_BOTTOM}
                            width={Math.max(2, Math.min(14, spacing * 0.64))}
                            height={volumeAvailable ? VOLUME_BOTTOM - volumeY(candle.volume) : 0}
                            fill={candle.close >= candle.open ? COLORS.positive : COLORS.negative}
                            opacity="0.5"
                        />
                    ))}
                    {selected.includes('volumeSma20') && volumeAvailable ? (
                        <path
                            d={linePath(visible, 'volumeSma20', (index) => xAt(index), volumeY)}
                            fill="none"
                            stroke={COLORS.sma20}
                            strokeWidth="1.5"
                        />
                    ) : null}
                    <line x1={LEFT} x2={WIDTH - RIGHT} y1={VOLUME_BOTTOM} y2={VOLUME_BOTTOM} stroke="var(--border-card)" />
                    <text x={LEFT} y={VOLUME_TOP - 7} className="qs-eod-axis-label">VOLUME</text>
                    {visible.map((candle, index) => {
                        const tickStep = Math.max(1, Math.floor(visible.length / 5));
                        if (index % tickStep !== 0 && index !== visible.length - 1) return null;
                        return (
                            <text key={`date-${candle.date}`} x={xAt(index)} y={HEIGHT - 8} textAnchor="middle" className="qs-eod-axis-label">
                                {dayjs(candle.date).format('DD MMM')}
                            </text>
                        );
                    })}
                    {currentX !== null ? (
                        <line x1={currentX} x2={currentX} y1={TOP} y2={VOLUME_BOTTOM} stroke="var(--text-secondary)" strokeDasharray="4 4" opacity="0.7" />
                    ) : null}
                </svg>
            </div>

            {active ? (
                <div className="qs-eod-hover-readout" aria-live="polite">
                    <Text strong>{dayjs(active.date).format('DD MMM YYYY')}</Text>
                    <Text>O {formatPrice(active.open, unit)}</Text>
                    <Text>H {formatPrice(active.high, unit)}</Text>
                    <Text>L {formatPrice(active.low, unit)}</Text>
                    <Text>C {formatPrice(active.close, unit)}</Text>
                    <Text>Vol {Number(active.volume || 0).toLocaleString('en-IN')}</Text>
                </div>
            ) : null}

            {!volumeAvailable ? (
                <Text type="secondary" className="qs-eod-volume-note">The selected data source does not return usable volume for this instrument.</Text>
            ) : null}

            {selected.includes('rsi14') ? (
                <MomentumPanel rows={rows} start={start} end={end} keyName="rsi14" label="RSI (14)" color={COLORS.rsi} />
            ) : null}
            {selected.includes('macd') ? (
                <MomentumPanel rows={rows} start={start} end={end} keyName="macd" label="MACD (12, 26)" color={COLORS.macd} />
            ) : null}
            {selected.some((indicator) => ['sma20', 'ema20', 'bollinger'].includes(indicator)) ? (
                <Space wrap className="qs-eod-chart-legend">
                    {selected.includes('sma20') ? <Tag color="gold">SMA 20</Tag> : null}
                    {selected.includes('ema20') ? <Tag color="blue">EMA 20</Tag> : null}
                    {selected.includes('bollinger') ? <Tag color="purple">Bollinger upper / lower</Tag> : null}
                    {selected.includes('volumeSma20') ? <Tag>Volume SMA 20</Tag> : null}
                </Space>
            ) : null}
            <div className="qs-eod-chart-legend">
                <Text type="secondary">{visibleCount} of {rows.length} available daily bars</Text>
                <Text type="secondary">Indicators are calculated from the returned daily OHLCV history.</Text>
            </div>
        </div>
    );
}
