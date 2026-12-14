export function currentAlertStatus(alert) {
    return alert.active ? alert.status : 'paused';
}

export function filterAlerts(alerts, query, statusFilter, categoryFilter) {
    const needle = query.trim().toLowerCase();
    return alerts.filter((alert) => {
        const category = alert.symbol ? 'stock' : 'portfolio';
        const status = currentAlertStatus(alert);
        const searchable = [alert.symbol, alert.exchange, alert.label, alert.type, alert.message]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
        return (!needle || searchable.includes(needle))
            && (statusFilter === 'all' || status === statusFilter)
            && (categoryFilter === 'all' || category === categoryFilter);
    });
}
