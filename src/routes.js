/**
 * Express Router - All API routes
 * Maps our proxy endpoints to ophim partner API
 */
const express = require('express');
const { getWithCache, invalidateCache, getCacheStats, cleanExpiredCache } = require('./cacheService');

const router = express.Router();

// ============================================================
// Helper: Add cache headers to response
// ============================================================
function sendCachedResponse(req, res, result) {
  // Override CDN Domain to point to local proxy
  if (result.data && result.data.data && typeof result.data.data === 'object') {
    if (result.data.data.APP_DOMAIN_CDN_IMAGE) {
      const localDomain = process.env.LOCAL_DOMAIN_IMAGE || `${req.protocol}://${req.get('host')}`;
      result.data.data.APP_DOMAIN_CDN_IMAGE = localDomain;
      // Some templates use pathImage
      if (result.data.data.pathImage) {
        result.data.data.pathImage = localDomain;
      }
    }
  }

  res.set('X-Cache-Source', result.source);
  if (result.cachedAt) {
    res.set('X-Cache-At', new Date(result.cachedAt).toISOString());
  }
  if (result.expiresAt) {
    res.set('X-Cache-Expires', new Date(result.expiresAt).toISOString());
  }
  if (result.elapsed) {
    res.set('X-API-Response-Time', `${result.elapsed}ms`);
  }
  res.status(result.status || 200).json(result.data);
}

// ============================================================
// OPHIM API Proxy Routes  
// ============================================================

/**
 * GET /api/home - Trang chủ (phim mới nhất)
 */
router.get('/home', async (req, res, next) => {
  try {
    const result = await getWithCache('/home', req.query);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/danh-sach/:slug - Danh sách phim (Bộ lọc)
 * Params: page, limit, category, country, year, type, sort_field, sort_type
 */
router.get('/danh-sach/:slug', async (req, res, next) => {
  try {
    const result = await getWithCache(`/danh-sach/${req.params.slug}`, req.query);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/tim-kiem - Tìm kiếm phim
 * Params: keyword, page, limit
 */
router.get('/tim-kiem', async (req, res, next) => {
  try {
    const result = await getWithCache('/tim-kiem', req.query);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/the-loai - Danh sách thể loại
 */
router.get('/the-loai', async (req, res, next) => {
  try {
    const result = await getWithCache('/the-loai');
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/the-loai/:slug - Phim theo thể loại (Bộ lọc)
 */
router.get('/the-loai/:slug', async (req, res, next) => {
  try {
    const result = await getWithCache(`/the-loai/${req.params.slug}`, req.query);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/quoc-gia - Danh sách quốc gia
 */
router.get('/quoc-gia', async (req, res, next) => {
  try {
    const result = await getWithCache('/quoc-gia');
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/quoc-gia/:slug - Phim theo quốc gia (Bộ lọc)
 */
router.get('/quoc-gia/:slug', async (req, res, next) => {
  try {
    const result = await getWithCache(`/quoc-gia/${req.params.slug}`, req.query);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/nam/:year - Phim theo năm phát hành (Bộ lọc)
 */
router.get('/nam/:year', async (req, res, next) => {
  try {
    const result = await getWithCache(`/nam/${req.params.year}`, req.query);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/nam-phat-hanh - Danh sách năm phát hành
 */
router.get('/nam-phat-hanh', async (req, res, next) => {
  try {
    const result = await getWithCache('/nam-phat-hanh');
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/phim/:slug - Thông tin chi tiết phim
 */
router.get('/phim/:slug', async (req, res, next) => {
  try {
    const result = await getWithCache(`/phim/${req.params.slug}`);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/phim/:slug/images - Hình ảnh phim
 */
router.get('/phim/:slug/images', async (req, res, next) => {
  try {
    const result = await getWithCache(`/phim/${req.params.slug}/images`);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/phim/:slug/peoples - Diễn viên phim
 */
router.get('/phim/:slug/peoples', async (req, res, next) => {
  try {
    const result = await getWithCache(`/phim/${req.params.slug}/peoples`);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

/**
 * GET /api/phim/:slug/keywords - Từ khóa phim
 */
router.get('/phim/:slug/keywords', async (req, res, next) => {
  try {
    const result = await getWithCache(`/phim/${req.params.slug}/keywords`);
    sendCachedResponse(req, res, result);
  } catch (err) { next(err); }
});

// ============================================================
// Cache Management Routes
// ============================================================

/**
 * GET /api/cache/stats - Thống kê cache
 */
router.get('/cache/stats', async (req, res, next) => {
  try {
    const stats = await getCacheStats();
    res.json({ status: 'success', data: stats });
  } catch (err) { next(err); }
});

/**
 * POST /api/cache/clean - Dọn cache hết hạn
 */
router.post('/cache/clean', async (req, res, next) => {
  try {
    const cleaned = await cleanExpiredCache();
    res.json({ status: 'success', message: `Cleaned ${cleaned} expired entries` });
  } catch (err) { next(err); }
});

/**
 * DELETE /api/cache/invalidate - Xóa cache theo pattern
 * Body: { pattern: "phim/one-piece" } hoặc {} để xóa hết
 */
router.delete('/cache/invalidate', async (req, res, next) => {
  try {
    const { pattern } = req.body || {};
    await invalidateCache(pattern);
    res.json({ 
      status: 'success', 
      message: pattern ? `Invalidated cache matching: ${pattern}` : 'All cache cleared' 
    });
  } catch (err) { next(err); }
});

module.exports = router;
