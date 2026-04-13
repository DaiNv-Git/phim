/**
 * Cache Service - Core caching logic
 * 
 * Strategy:
 * 1. User request comes in → check api_cache table by cache_key
 * 2. If found AND not expired → return cached data (HIT), increment hit_count
 * 3. If not found OR expired → fetch from partner API → save to DB → return (MISS)
 * 4. For movie detail endpoints, also extract & save structured data to movies table
 */
const pool = require('./db');
const { fetchFromAPI } = require('./apiClient');

// TTL configuration in seconds
const TTL = {
  home: parseInt(process.env.CACHE_TTL_HOME || '300'),        // 5 min
  list: parseInt(process.env.CACHE_TTL_LIST || '600'),         // 10 min
  search: parseInt(process.env.CACHE_TTL_SEARCH || '600'),     // 10 min
  detail: parseInt(process.env.CACHE_TTL_DETAIL || '3600'),    // 1 hour
  images: parseInt(process.env.CACHE_TTL_DETAIL || '3600'),    // 1 hour
  actors: parseInt(process.env.CACHE_TTL_DETAIL || '3600'),    // 1 hour
  keywords: parseInt(process.env.CACHE_TTL_DETAIL || '3600'),  // 1 hour
  categories: parseInt(process.env.CACHE_TTL_STATIC || '86400'), // 24 hours
  countries: parseInt(process.env.CACHE_TTL_STATIC || '86400'),  // 24 hours
  years: parseInt(process.env.CACHE_TTL_STATIC || '86400'),      // 24 hours
  other: parseInt(process.env.CACHE_TTL_LIST || '600'),           // 10 min
};

/**
 * Build a unique cache key from path + query params
 */
function buildCacheKey(path, params = {}) {
  const sortedParams = Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== '')
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return sortedParams ? `${path}?${sortedParams}` : path;
}

/**
 * Determine endpoint type from the path
 */
function getEndpointType(path) {
  if (path === '/home' || path === '/') return 'home';
  if (path.startsWith('/danh-sach/')) return 'list';
  if (path.startsWith('/tim-kiem')) return 'search';
  if (path === '/the-loai') return 'categories';
  if (path === '/quoc-gia') return 'countries';
  if (path === '/nam-phat-hanh') return 'years';
  if (path.match(/^\/the-loai\//)) return 'list';
  if (path.match(/^\/quoc-gia\//)) return 'list';
  if (path.match(/^\/nam\//)) return 'list';
  if (path.match(/^\/phim\/[^/]+\/images/)) return 'images';
  if (path.match(/^\/phim\/[^/]+\/peoples/)) return 'actors';
  if (path.match(/^\/phim\/[^/]+\/keywords/)) return 'keywords';
  if (path.match(/^\/phim\/[^/]+$/)) return 'detail';
  return 'other';
}

/**
 * Get cached response from DB
 */
async function getFromCache(cacheKey) {
  const [rows] = await pool.query(
    `SELECT id, response_data, http_status, cached_at, expires_at 
     FROM api_cache 
     WHERE cache_key = ? AND expires_at > NOW()`,
    [cacheKey]
  );
  
  if (rows.length > 0) {
    // Update hit count asynchronously (fire & forget)
    pool.query(
      `UPDATE api_cache SET hit_count = hit_count + 1, last_hit_at = NOW() WHERE id = ?`,
      [rows[0].id]
    ).catch(() => {}); // Ignore errors on hit tracking
    
    return {
      data: JSON.parse(rows[0].response_data),
      status: rows[0].http_status,
      cachedAt: rows[0].cached_at,
      expiresAt: rows[0].expires_at,
    };
  }
  return null;
}

/**
 * Save response to cache DB
 */
async function saveToCache(cacheKey, endpointType, data, httpStatus = 200) {
  const ttlSeconds = TTL[endpointType] || TTL.other;
  const responseJson = JSON.stringify(data);
  
  await pool.query(
    `INSERT INTO api_cache (cache_key, endpoint_type, response_data, http_status, cached_at, expires_at)
     VALUES (?, ?, ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ? SECOND))
     ON DUPLICATE KEY UPDATE 
       response_data = VALUES(response_data),
       http_status = VALUES(http_status),
       cached_at = NOW(),
       expires_at = DATE_ADD(NOW(), INTERVAL ? SECOND),
       hit_count = 0`,
    [cacheKey, endpointType, responseJson, httpStatus, ttlSeconds, ttlSeconds]
  );
}

/**
 * Save structured movie data from a detail response
 */
async function saveMovieData(apiResponse) {
  try {
    const item = apiResponse?.data?.item;
    if (!item || !item.slug) return;

    const tmdb = item.tmdb || {};
    const imdb = item.imdb || {};
    
    const movieData = {
      ophim_id: item._id || null,
      slug: item.slug,
      name: item.name || '',
      origin_name: item.origin_name || '',
      alternative_names: JSON.stringify(item.alternative_names || []),
      type: ['single', 'series', 'hoathinh', 'tvshows'].includes(item.type) ? item.type : 'single',
      status: item.status || null,
      content: item.content || null,
      thumb_url: item.thumb_url || null,
      poster_url: item.poster_url || null,
      trailer_url: item.trailer_url || null,
      time: item.time || null,
      episode_current: item.episode_current || null,
      episode_total: item.episode_total || null,
      quality: item.quality || null,
      lang: item.lang || null,
      year: item.year || null,
      view_count: item.view || 0,
      is_copyright: item.is_copyright ? 1 : 0,
      sub_docquyen: item.sub_docquyen ? 1 : 0,
      chieurap: item.chieurap ? 1 : 0,
      tmdb_id: tmdb.id || null,
      tmdb_type: tmdb.type || null,
      tmdb_season: tmdb.season || null,
      tmdb_vote_average: tmdb.vote_average || null,
      tmdb_vote_count: tmdb.vote_count || null,
      imdb_id: imdb.id || null,
      imdb_vote_average: imdb.vote_average || null,
      imdb_vote_count: imdb.vote_count || null,
      notify: item.notify || null,
      showtimes: item.showtimes || null,
      actors: JSON.stringify(item.actor || []),
      directors: JSON.stringify(item.director || []),
      categories: JSON.stringify(item.category || []),
      countries: JSON.stringify(item.country || []),
      episodes: JSON.stringify(item.episodes || []),
      raw_data: JSON.stringify(item),
    };

    const columns = Object.keys(movieData);
    const placeholders = columns.map(() => '?').join(', ');
    const updateCols = columns
      .filter(c => c !== 'slug') // Don't update the unique key
      .map(c => `${c} = VALUES(${c})`)
      .join(', ');

    await pool.query(
      `INSERT INTO movies (${columns.join(', ')}) VALUES (${placeholders})
       ON DUPLICATE KEY UPDATE ${updateCols}`,
      Object.values(movieData)
    );

    // Save categories & countries to their tables + junction tables
    await saveMovieRelations(item);

    console.log(`💾 Saved movie: ${item.name} (${item.slug})`);
  } catch (err) {
    console.error(`⚠️  Error saving movie data:`, err.message);
  }
}

/**
 * Save category/country relations for a movie
 */
async function saveMovieRelations(item) {
  const conn = await pool.getConnection();
  try {
    // Get movie ID
    const [movieRows] = await conn.query('SELECT id FROM movies WHERE slug = ?', [item.slug]);
    if (movieRows.length === 0) return;
    const movieId = movieRows[0].id;

    // Save categories
    const categories = item.category || [];
    for (const cat of categories) {
      if (!cat.id || !cat.name || !cat.slug) continue;
      await conn.query(
        `INSERT IGNORE INTO categories (ophim_id, name, slug) VALUES (?, ?, ?)`,
        [cat.id, cat.name, cat.slug]
      );
      const [catRows] = await conn.query('SELECT id FROM categories WHERE ophim_id = ?', [cat.id]);
      if (catRows.length > 0) {
        await conn.query(
          `INSERT IGNORE INTO movie_categories (movie_id, category_id) VALUES (?, ?)`,
          [movieId, catRows[0].id]
        );
      }
    }

    // Save countries
    const countries = item.country || [];
    for (const country of countries) {
      if (!country.id || !country.name || !country.slug) continue;
      await conn.query(
        `INSERT IGNORE INTO countries (ophim_id, name, slug) VALUES (?, ?, ?)`,
        [country.id, country.name, country.slug]
      );
      const [countryRows] = await conn.query('SELECT id FROM countries WHERE ophim_id = ?', [country.id]);
      if (countryRows.length > 0) {
        await conn.query(
          `INSERT IGNORE INTO movie_countries (movie_id, country_id) VALUES (?, ?)`,
          [movieId, countryRows[0].id]
        );
      }
    }
  } finally {
    conn.release();
  }
}

/**
 * Save movies from list/home responses to movies table
 */
async function saveMoviesFromList(apiResponse) {
  try {
    const items = apiResponse?.data?.items;
    if (!Array.isArray(items)) return;

    for (const item of items) {
      if (!item.slug) continue;
      
      const tmdb = item.tmdb || {};
      const imdb = item.imdb || {};

      await pool.query(
        `INSERT INTO movies (ophim_id, slug, name, origin_name, alternative_names, type, 
          thumb_url, time, episode_current, quality, lang, year, sub_docquyen,
          tmdb_id, tmdb_type, tmdb_season, tmdb_vote_average, tmdb_vote_count,
          imdb_id, imdb_vote_average, imdb_vote_count,
          categories, countries)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE 
          name = VALUES(name), origin_name = VALUES(origin_name), 
          episode_current = VALUES(episode_current), quality = VALUES(quality),
          lang = VALUES(lang), tmdb_vote_average = VALUES(tmdb_vote_average),
          tmdb_vote_count = VALUES(tmdb_vote_count)`,
        [
          item._id, item.slug, item.name || '', item.origin_name || '',
          JSON.stringify(item.alternative_names || []),
          ['single', 'series', 'hoathinh', 'tvshows'].includes(item.type) ? item.type : 'single',
          item.thumb_url || null, item.time || null, item.episode_current || null,
          item.quality || null, item.lang || null, item.year || null,
          item.sub_docquyen ? 1 : 0,
          tmdb.id || null, tmdb.type || null, tmdb.season || null,
          tmdb.vote_average || null, tmdb.vote_count || null,
          imdb.id || null, imdb.vote_average || null, imdb.vote_count || null,
          JSON.stringify(item.category || []), JSON.stringify(item.country || []),
        ]
      );
    }
    console.log(`💾 Saved ${items.length} movies from list`);
  } catch (err) {
    console.error(`⚠️  Error saving movies from list:`, err.message);
  }
}

/**
 * Save categories list
 */
async function saveCategoriesList(apiResponse) {
  try {
    const items = apiResponse?.data?.items;
    if (!Array.isArray(items)) return;
    for (const item of items) {
      await pool.query(
        `INSERT INTO categories (ophim_id, name, slug) VALUES (?, ?, ?) 
         ON DUPLICATE KEY UPDATE name = VALUES(name)`,
        [item._id, item.name, item.slug]
      );
    }
    console.log(`💾 Saved ${items.length} categories`);
  } catch (err) {
    console.error(`⚠️  Error saving categories:`, err.message);
  }
}

/**
 * Save countries list
 */
async function saveCountriesList(apiResponse) {
  try {
    const items = apiResponse?.data?.items;
    if (!Array.isArray(items)) return;
    for (const item of items) {
      await pool.query(
        `INSERT INTO countries (ophim_id, name, slug) VALUES (?, ?, ?) 
         ON DUPLICATE KEY UPDATE name = VALUES(name)`,
        [item._id, item.name, item.slug]
      );
    }
    console.log(`💾 Saved ${items.length} countries`);
  } catch (err) {
    console.error(`⚠️  Error saving countries:`, err.message);
  }
}

/**
 * Update daily cache stats
 */
async function updateStats(endpointType, isHit) {
  try {
    const today = new Date().toISOString().split('T')[0];
    const hitCol = isHit ? 'cache_hits' : 'cache_misses';
    const apiCol = isHit ? 'cache_hits' : 'api_calls';
    
    await pool.query(
      `INSERT INTO cache_stats (date, endpoint_type, ${hitCol}, ${isHit ? 'cache_hits' : 'api_calls'})
       VALUES (?, ?, 1, 1)
       ON DUPLICATE KEY UPDATE ${hitCol} = ${hitCol} + 1${isHit ? '' : ', api_calls = api_calls + 1'}`,
      [today, endpointType]
    );
  } catch (err) {
    // Non-critical, ignore
  }
}

/**
 * MAIN: Get data with cache-first strategy
 * 
 * @param {string} apiPath - Path on the ophim API (without base URL)
 * @param {object} queryParams - Query parameters
 * @returns {Promise<{data: object, source: string, status: number}>}
 */
async function getWithCache(apiPath, queryParams = {}) {
  const cacheKey = buildCacheKey(apiPath, queryParams);
  const endpointType = getEndpointType(apiPath);

  // 1. Try cache first
  const cached = await getFromCache(cacheKey);
  if (cached) {
    updateStats(endpointType, true); // async, don't await
    return {
      data: cached.data,
      source: 'cache',
      status: cached.status,
      cachedAt: cached.cachedAt,
      expiresAt: cached.expiresAt,
    };
  }

  // 2. Cache miss - fetch from partner API
  const apiResponse = await fetchFromAPI(apiPath, queryParams);
  
  // 3. Save to cache (async, don't block response)
  saveToCache(cacheKey, endpointType, apiResponse.data, apiResponse.status).catch(err => {
    console.error(`⚠️  Failed to save cache for ${cacheKey}:`, err.message);
  });

  // 4. Extract & save structured data based on endpoint type
  if (endpointType === 'detail') {
    saveMovieData(apiResponse.data).catch(() => {});
  } else if (['home', 'list', 'search'].includes(endpointType)) {
    saveMoviesFromList(apiResponse.data).catch(() => {});
  } else if (endpointType === 'categories') {
    saveCategoriesList(apiResponse.data).catch(() => {});
  } else if (endpointType === 'countries') {
    saveCountriesList(apiResponse.data).catch(() => {});
  }

  updateStats(endpointType, false);

  return {
    data: apiResponse.data,
    source: 'api',
    status: apiResponse.status,
    elapsed: apiResponse.elapsed,
  };
}

/**
 * Invalidate cache for a specific key or pattern
 */
async function invalidateCache(pattern) {
  if (pattern) {
    await pool.query('DELETE FROM api_cache WHERE cache_key LIKE ?', [`%${pattern}%`]);
  } else {
    await pool.query('DELETE FROM api_cache');
  }
}

/**
 * Get cache statistics
 */
async function getCacheStats() {
  const [totalEntries] = await pool.query('SELECT COUNT(*) as total FROM api_cache');
  const [activeEntries] = await pool.query('SELECT COUNT(*) as total FROM api_cache WHERE expires_at > NOW()');
  const [expiredEntries] = await pool.query('SELECT COUNT(*) as total FROM api_cache WHERE expires_at <= NOW()');
  const [totalMovies] = await pool.query('SELECT COUNT(*) as total FROM movies');
  const [totalCategories] = await pool.query('SELECT COUNT(*) as total FROM categories');
  const [totalCountries] = await pool.query('SELECT COUNT(*) as total FROM countries');
  
  const [topEndpoints] = await pool.query(
    `SELECT endpoint_type, COUNT(*) as entries, SUM(hit_count) as total_hits 
     FROM api_cache GROUP BY endpoint_type ORDER BY total_hits DESC`
  );

  const [dailyStats] = await pool.query(
    `SELECT * FROM cache_stats WHERE date >= DATE_SUB(NOW(), INTERVAL 7 DAY) ORDER BY date DESC, endpoint_type`
  );

  return {
    cache: {
      totalEntries: totalEntries[0].total,
      activeEntries: activeEntries[0].total,
      expiredEntries: expiredEntries[0].total,
    },
    data: {
      movies: totalMovies[0].total,
      categories: totalCategories[0].total,
      countries: totalCountries[0].total,
    },
    topEndpoints,
    dailyStats,
    ttlConfig: TTL,
  };
}

/**
 * Clean expired cache entries
 */
async function cleanExpiredCache() {
  const [result] = await pool.query('DELETE FROM api_cache WHERE expires_at <= NOW()');
  console.log(`🧹 Cleaned ${result.affectedRows} expired cache entries`);
  return result.affectedRows;
}

module.exports = {
  getWithCache,
  invalidateCache,
  getCacheStats,
  cleanExpiredCache,
  buildCacheKey,
  getEndpointType,
};
