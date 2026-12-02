// server/features/marketdata/dates.js

export function shiftDays(dateStr, days) {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

// Today's date in India (IST), as YYYY-MM-DD.
export function todayIst(now = Date.now()) {
    return new Date(now + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}