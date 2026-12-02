'use strict';
/**
 * Small client so your Express server can ask the Python ML service for sentiment.
 * Usage (inside any route):
 *   const { getSentiment } = require('./sentimentClient.cjs');
 *   const data = await getSentiment('Reliance Industries');
 * Node 18+ has fetch built in (you use Node 24).
 */
const ML_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

async function getSentiment(company, limit = 10) {
  const url = `${ML_URL}/sentiment?company=${encodeURIComponent(company)}&limit=${limit}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) }); // first call loads the model
  if (!res.ok) throw new Error(`ML service error ${res.status}: ${await res.text()}`);
  return res.json();
}

module.exports = { getSentiment };
