/**
 * OPhim Cache Proxy Server
 * 
 * Flow: User Request → Check MySQL Cache → 
 *   HIT  → Return cached data
 *   MISS → Fetch from ophim API → Save to MySQL → Return data
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const routes = require('./routes');
const { cleanExpiredCache } = require('./cacheService');

const app = express();
const PORT = parseInt(process.env.PORT || '3456');

// Middleware
app.use(cors());
app.use(compression());
app.use(express.json());

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const elapsed = Date.now() - start;
    const cacheSource = res.getHeader('X-Cache-Source') || 'none';
    const icon = cacheSource === 'cache' ? '⚡' : '🌐';
    console.log(`${icon} ${req.method} ${req.originalUrl} [${res.statusCode}] ${elapsed}ms (${cacheSource})`);
  });
  next();
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// API routes - mount at /v1/api to match ophim URL structure
app.use('/v1/api', routes);

// Also mount at /api for convenience
app.use('/api', routes);

// Error handler
app.use((err, req, res, next) => {
  console.error(`💥 Error on ${req.method} ${req.path}:`, err.message);
  
  // If the partner API returned an error, proxy it
  if (err.response) {
    return res.status(err.response.status || 502).json({
      status: 'error',
      message: 'Partner API error',
      error: err.response.data || err.message,
    });
  }

  res.status(500).json({
    status: 'error',
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'production' ? undefined : err.message,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.path}`,
    availableEndpoints: {
      home: 'GET /v1/api/home',
      list: 'GET /v1/api/danh-sach/:slug?page=&limit=',
      search: 'GET /v1/api/tim-kiem?keyword=',
      movieDetail: 'GET /v1/api/phim/:slug',
      movieImages: 'GET /v1/api/phim/:slug/images',
      movieActors: 'GET /v1/api/phim/:slug/peoples',
      movieKeywords: 'GET /v1/api/phim/:slug/keywords',
      categories: 'GET /v1/api/the-loai',
      categoryMovies: 'GET /v1/api/the-loai/:slug',
      countries: 'GET /v1/api/quoc-gia',
      countryMovies: 'GET /v1/api/quoc-gia/:slug',
      yearMovies: 'GET /v1/api/nam/:year',
      years: 'GET /v1/api/nam-phat-hanh',
      cacheStats: 'GET /v1/api/cache/stats',
      cacheClean: 'POST /v1/api/cache/clean',
      cacheInvalidate: 'DELETE /v1/api/cache/invalidate',
    },
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║          🎬 OPhim Cache Proxy Server                     ║
║                                                          ║
║  Server:  http://0.0.0.0:${PORT}                          ║
║  API:     http://0.0.0.0:${PORT}/v1/api/                  ║
║  Stats:   http://0.0.0.0:${PORT}/v1/api/cache/stats       ║
║  Health:  http://0.0.0.0:${PORT}/health                   ║
║                                                          ║
║  Cache Strategy: MySQL (Check DB → Fetch API → Save)    ║
╚══════════════════════════════════════════════════════════╝
  `);
});

// Auto-clean expired cache every 30 minutes
setInterval(() => {
  cleanExpiredCache().catch(err => {
    console.error('Auto-clean error:', err.message);
  });
}, 30 * 60 * 1000);

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received. Shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received. Shutting down gracefully...');
  process.exit(0);
});
