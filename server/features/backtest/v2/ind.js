// server/features/backtest/v2/ind.js
// Causal indicators: the value at index i uses ONLY data at indexes <= i.
// (A test proves this: computing on a truncated series gives the same value.)

const nulls = (n) => new Array(n).fill(null);

export function sma(a, n) {
    const o = nulls(a.length);
    let s = 0;
    for (let i = 0; i < a.length; i++) {
        s += a[i];
        if (i >= n) s -= a[i - n];
        if (i >= n - 1) o[i] = s / n;
    }
    return o;
}

export function ema(a, n) {
    const o = nulls(a.length);
    if (a.length < n) return o;
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i];
    let e = s / n;
    o[n - 1] = e;
    const k = 2 / (n + 1);
    for (let i = n; i < a.length; i++) {
        e = a[i] * k + e * (1 - k);
        o[i] = e;
    }
    return o;
}

export function rsi(a, n = 14) {
    const o = nulls(a.length);
    if (a.length <= n) return o;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) {
        const d = a[i] - a[i - 1];
        if (d >= 0) g += d; else l -= d;
    }
    let ag = g / n, al = l / n;
    o[n] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    for (let i = n + 1; i < a.length; i++) {
        const d = a[i] - a[i - 1];
        ag = (ag * (n - 1) + Math.max(d, 0)) / n;
        al = (al * (n - 1) + Math.max(-d, 0)) / n;
        o[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    }
    return o;
}

function trueRange(h, l, c) {
    const tr = nulls(c.length);
    for (let i = 1; i < c.length; i++) {
        tr[i] = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    }
    return tr;
}

export function atr(h, l, c, n = 14) {
    const o = nulls(c.length);
    if (c.length <= n) return o;
    const tr = trueRange(h, l, c);
    let s = 0;
    for (let i = 1; i <= n; i++) s += tr[i];
    let v = s / n;
    o[n] = v;
    for (let i = n + 1; i < c.length; i++) {
        v = (v * (n - 1) + tr[i]) / n;
        o[i] = v;
    }
    return o;
}

export function adx(h, l, c, n = 14) {
    const L = c.length;
    const o = nulls(L);
    if (L < 2 * n + 1) return o;
    const tr = trueRange(h, l, c);
    const pdm = nulls(L), ndm = nulls(L);
    for (let i = 1; i < L; i++) {
        const up = h[i] - h[i - 1];
        const down = l[i - 1] - l[i];
        pdm[i] = up > down && up > 0 ? up : 0;
        ndm[i] = down > up && down > 0 ? down : 0;
    }
    let trS = 0, pS = 0, nS = 0;
    for (let i = 1; i <= n; i++) { trS += tr[i]; pS += pdm[i]; nS += ndm[i]; }
    const dx = nulls(L);
    const calcDx = () => {
        const pdi = trS === 0 ? 0 : (100 * pS) / trS;
        const ndi = trS === 0 ? 0 : (100 * nS) / trS;
        return pdi + ndi === 0 ? 0 : (100 * Math.abs(pdi - ndi)) / (pdi + ndi);
    };
    dx[n] = calcDx();
    for (let i = n + 1; i < L; i++) {
        trS = trS - trS / n + tr[i];
        pS = pS - pS / n + pdm[i];
        nS = nS - nS / n + ndm[i];
        dx[i] = calcDx();
    }
    let s = 0;
    for (let i = n; i <= 2 * n - 1; i++) s += dx[i];
    let v = s / n;
    o[2 * n - 1] = v;
    for (let i = 2 * n; i < L; i++) {
        v = (v * (n - 1) + dx[i]) / n;
        o[i] = v;
    }
    return o;
}

// Highest / lowest of the PREVIOUS n values (today excluded), so a breakout test is not trivial.
export function rollMaxPrev(a, n) {
    const o = nulls(a.length);
    for (let i = n; i < a.length; i++) {
        let m = -Infinity;
        for (let j = i - n; j < i; j++) if (a[j] > m) m = a[j];
        o[i] = m;
    }
    return o;
}

export function rollMinPrev(a, n) {
    const o = nulls(a.length);
    for (let i = n; i < a.length; i++) {
        let m = Infinity;
        for (let j = i - n; j < i; j++) if (a[j] < m) m = a[j];
        o[i] = m;
    }
    return o;
}

export function roc(a, n) {
    const o = nulls(a.length);
    for (let i = n; i < a.length; i++) o[i] = a[i] / a[i - n] - 1;
    return o;
}
