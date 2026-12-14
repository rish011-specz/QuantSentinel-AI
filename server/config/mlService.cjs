'use strict';

const DEFAULT_ML_SERVICE_URL = 'http://127.0.0.1:8000';

function getMlServiceUrl() {
    const configuredUrl = process.env.ML_SERVICE_URL || DEFAULT_ML_SERVICE_URL;
    let url;
    try {
        url = new URL(configuredUrl);
    } catch {
        throw new Error('ML_SERVICE_URL must be a valid HTTP or HTTPS URL.');
    }

    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('ML_SERVICE_URL must be an HTTP or HTTPS base URL without credentials, query, or fragment.');
    }

    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

module.exports = { DEFAULT_ML_SERVICE_URL, getMlServiceUrl };
