import { API_URL } from '../../services/config';

export const NEWS_COMPANIES = [
    { symbol: 'RELIANCE', name: 'Reliance Industries', must: 'Reliance' },
    { symbol: 'TCS', name: 'Tata Consultancy Services', must: 'TCS' },
    { symbol: 'HDFCBANK', name: 'HDFC Bank', must: 'HDFC' },
    { symbol: 'INFY', name: 'Infosys', must: 'Infosys' },
    { symbol: 'ICICIBANK', name: 'ICICI Bank', must: 'ICICI' },
    { symbol: 'SBIN', name: 'State Bank of India', must: 'SBI' },
    { symbol: 'ITC', name: 'ITC Limited', must: 'ITC' },
    { symbol: 'LT', name: 'Larsen and Toubro', must: 'L&T' },
    { symbol: 'BHARTIARTL', name: 'Bharti Airtel', must: 'Airtel' },
    { symbol: 'HINDUNILVR', name: 'Hindustan Unilever', must: 'Hindustan Unilever' },
];

export const SENTIMENT_LABELS = {
    positive: { text: 'Positive', color: '#00c853', tag: 'green' },
    negative: { text: 'Negative', color: '#ff3d5a', tag: 'red' },
    neutral: { text: 'Neutral', color: '#8c9bb5', tag: 'default' },
    unknown: { text: 'Unrecognised', color: '#8c9bb5', tag: 'default' },
};

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const asText = (value) => (
    value === null || value === undefined
        ? ''
        : typeof value === 'string'
            ? value
            : value.name || value.title || ''
);

function findItems(value) {
    if (Array.isArray(value)) {
        if (value.length && value.every((item) => item && typeof item === 'object') && value.some((item) => 'label' in item)) {
            return value;
        }
        for (const item of value) {
            const found = findItems(item);
            if (found) return found;
        }
    } else if (value && typeof value === 'object') {
        for (const nested of Object.values(value)) {
            const found = findItems(nested);
            if (found) return found;
        }
    }
    return null;
}

function normalizeItem(item, index) {
    const rawLabel = String(item.label ?? item.sentiment ?? '').toLowerCase();
    const label = Object.hasOwn(SENTIMENT_LABELS, rawLabel) ? rawLabel : 'unknown';
    const scores = item.scores && typeof item.scores === 'object' ? item.scores : {};
    const probabilities = {};

    for (const key of ['positive', 'negative', 'neutral']) {
        const score = isFiniteNumber(item[key]) ? item[key] : scores[key];
        if (isFiniteNumber(score)) probabilities[key] = score;
    }

    const title = asText(item.title ?? item.headline ?? item.text);
    const published = item.published ?? item.date ?? item.pubDate ?? item.published_at ?? null;
    const link = item.link ?? item.url ?? null;

    return {
        id: item.id ?? link ?? `${title}-${published || index}`,
        title,
        summary: asText(item.summary ?? item.description ?? item.snippet) || null,
        link: typeof link === 'string' ? link : null,
        source: asText(item.source ?? item.publisher),
        published,
        label,
        score: isFiniteNumber(item.score) ? item.score : null,
        confidence: isFiniteNumber(item.confidence) ? item.confidence : null,
        probabilities,
    };
}

export function normalizeSentimentResponse(body, requestedCompany = '') {
    const rawItems = Array.isArray(body?.items) ? body.items : findItems(body) ?? [];
    const items = rawItems.map(normalizeItem);
    const labels = ['positive', 'negative', 'neutral'];
    const responseCounts = body?.counts && typeof body.counts === 'object' ? body.counts : {};
    const counts = Object.fromEntries(labels.map((label) => [
        label,
        isFiniteNumber(responseCounts[label])
            ? responseCounts[label]
            : items.filter((item) => item.label === label).length,
    ]));

    return {
        company: asText(body?.company) || requestedCompany,
        available: typeof body?.available === 'boolean' ? body.available : items.length > 0,
        headlineCount: isFiniteNumber(body?.headlines) ? body.headlines : items.length,
        model: asText(body?.model) || null,
        newsSource: asText(body?.news_source) || null,
        fetchedAt: body?.fetched_at ?? null,
        overallScore: isFiniteNumber(body?.score) ? body.score : null,
        overallLabel: asText(body?.label) || null,
        counts,
        note: asText(body?.note) || null,
        disclaimer: asText(body?.disclaimer) || null,
        items,
        raw: body ?? null,
    };
}

export async function fetchCompanySentiment(company, { signal, limit = 10 } = {}) {
    const params = new URLSearchParams({
        company: company.name,
        must: company.must,
        limit: String(limit),
    });
    let response;
    try {
        response = await fetch(`${API_URL}/api/ml/sentiment?${params.toString()}`, { signal });
    } catch (error) {
        if (error?.name === 'AbortError') throw error;
        throw new Error('The Node backend is unreachable. Start the project development stack and retry.');
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
        const detail = body?.error ?? body?.detail;
        throw new Error(detail ? (typeof detail === 'string' ? detail : JSON.stringify(detail)) : `HTTP ${response.status}`);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new Error('The sentiment service returned an empty or invalid response.');
    }
    return normalizeSentimentResponse(body, company.name);
}
