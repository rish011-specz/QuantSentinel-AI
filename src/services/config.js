// src/services/config.js
// Centralised backend and ML service base URLs.
// Override in .env with VITE_API_URL and VITE_ML_URL when deploying elsewhere.

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
export const ML_URL = import.meta.env.VITE_ML_URL || 'http://localhost:8000';
