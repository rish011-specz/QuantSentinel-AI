// src/services/config.js
// Override in the frontend environment when deploying to different service hosts.

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
export const ML_URL = import.meta.env.VITE_ML_URL || 'http://127.0.0.1:8000';
