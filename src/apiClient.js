/**
 * OPhim API Client - Handles all requests to the partner API
 */
const axios = require('axios');

const BASE_URL = process.env.OPHIM_BASE_URL || 'https://ophim1.com/v1/api';

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Accept': 'application/json',
    'User-Agent': 'OPhimCacheProxy/1.0',
  },
});

// Retry logic with exponential backoff
client.interceptors.response.use(null, async (error) => {
  const config = error.config;
  if (!config || config.__retryCount >= 2) {
    return Promise.reject(error);
  }
  config.__retryCount = (config.__retryCount || 0) + 1;
  const delay = Math.pow(2, config.__retryCount) * 500;
  await new Promise(resolve => setTimeout(resolve, delay));
  return client(config);
});

/**
 * Fetch from partner API
 * @param {string} path - API path (e.g., '/home', '/phim/one-piece')
 * @param {object} params - Query parameters
 * @returns {Promise<{data: object, status: number}>}
 */
async function fetchFromAPI(path, params = {}) {
  const start = Date.now();
  try {
    const response = await client.get(path, { params });
    const elapsed = Date.now() - start;
    console.log(`📡 API call: ${path} [${response.status}] ${elapsed}ms`);
    return {
      data: response.data,
      status: response.status,
      elapsed,
    };
  } catch (error) {
    const elapsed = Date.now() - start;
    console.error(`❌ API error: ${path} [${error.response?.status || 'TIMEOUT'}] ${elapsed}ms - ${error.message}`);
    throw error;
  }
}

module.exports = { fetchFromAPI, BASE_URL };
