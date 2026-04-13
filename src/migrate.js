/**
 * Database migration - Creates all necessary tables for OPhim cache
 */
require('dotenv').config();
const pool = require('./db');

async function migrate() {
  const conn = await pool.getConnection();
  try {
    console.log('🚀 Starting database migration...\n');

    // ============================================================
    // 1. api_cache - Generic JSON cache for all API responses
    //    This is the PRIMARY cache table. Stores raw JSON responses
    //    keyed by the full request URL (endpoint + params).
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS api_cache (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        cache_key VARCHAR(500) NOT NULL UNIQUE COMMENT 'Full API path including query params, e.g. /v1/api/home or /v1/api/danh-sach/phim-moi?page=1',
        endpoint_type ENUM('home','list','search','detail','images','actors','keywords','categories','countries','years','other') NOT NULL DEFAULT 'other' COMMENT 'Type of endpoint for TTL grouping',
        response_data LONGTEXT NOT NULL COMMENT 'Full JSON response from ophim API',
        http_status INT DEFAULT 200,
        cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL COMMENT 'When this cache entry expires',
        hit_count BIGINT DEFAULT 0 COMMENT 'Number of times this cache was served',
        last_hit_at TIMESTAMP NULL COMMENT 'Last time cache was served',
        INDEX idx_cache_key (cache_key),
        INDEX idx_endpoint_type (endpoint_type),
        INDEX idx_expires_at (expires_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: api_cache');

    // ============================================================
    // 2. movies - Structured movie data for quick lookups
    //    Extracted from detail API responses for efficient querying.
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS movies (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        ophim_id VARCHAR(50) COMMENT 'OPhim _id field',
        slug VARCHAR(300) NOT NULL UNIQUE COMMENT 'Movie slug used in URL',
        name VARCHAR(500) NOT NULL COMMENT 'Vietnamese name',
        origin_name VARCHAR(500) COMMENT 'Original name',
        alternative_names TEXT COMMENT 'JSON array of alternative names',
        type ENUM('single','series','hoathinh','tvshows') DEFAULT 'single' COMMENT 'Movie type',
        status VARCHAR(50) COMMENT 'ongoing, completed, etc.',
        content LONGTEXT COMMENT 'Movie description/synopsis (HTML)',
        thumb_url VARCHAR(500) COMMENT 'Thumbnail image path',
        poster_url VARCHAR(500) COMMENT 'Poster image path',
        trailer_url VARCHAR(500),
        time VARCHAR(100) COMMENT 'Duration per episode',
        episode_current VARCHAR(100),
        episode_total VARCHAR(100),
        quality VARCHAR(20),
        lang VARCHAR(100),
        year INT,
        view_count BIGINT DEFAULT 0,
        is_copyright BOOLEAN DEFAULT FALSE,
        sub_docquyen BOOLEAN DEFAULT FALSE,
        chieurap BOOLEAN DEFAULT FALSE,
        tmdb_id VARCHAR(50),
        tmdb_type VARCHAR(20),
        tmdb_season INT,
        tmdb_vote_average DECIMAL(4,2),
        tmdb_vote_count INT,
        imdb_id VARCHAR(50),
        imdb_vote_average DECIMAL(4,2),
        imdb_vote_count INT,
        notify TEXT,
        showtimes TEXT,
        actors TEXT COMMENT 'JSON array of actors',
        directors TEXT COMMENT 'JSON array of directors',
        categories TEXT COMMENT 'JSON array of categories [{id, name, slug}]',
        countries TEXT COMMENT 'JSON array of countries [{id, name, slug}]',
        episodes LONGTEXT COMMENT 'JSON array of episodes data',
        raw_data LONGTEXT COMMENT 'Full raw JSON from API for this movie',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_slug (slug),
        INDEX idx_name (name(100)),
        INDEX idx_type (type),
        INDEX idx_year (year),
        INDEX idx_ophim_id (ophim_id),
        FULLTEXT idx_fulltext_search (name, origin_name)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: movies');

    // ============================================================
    // 3. categories - Cache of all movie categories/genres
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        ophim_id VARCHAR(50) NOT NULL UNIQUE,
        name VARCHAR(200) NOT NULL,
        slug VARCHAR(200) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_slug (slug)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: categories');

    // ============================================================
    // 4. countries - Cache of all countries
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS countries (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        ophim_id VARCHAR(50) NOT NULL UNIQUE,
        name VARCHAR(200) NOT NULL,
        slug VARCHAR(200) NOT NULL UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_slug (slug)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: countries');

    // ============================================================
    // 5. movie_categories - Many-to-many: movies <-> categories
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS movie_categories (
        movie_id BIGINT NOT NULL,
        category_id BIGINT NOT NULL,
        PRIMARY KEY (movie_id, category_id),
        FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: movie_categories');

    // ============================================================
    // 6. movie_countries - Many-to-many: movies <-> countries
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS movie_countries (
        movie_id BIGINT NOT NULL,
        country_id BIGINT NOT NULL,
        PRIMARY KEY (movie_id, country_id),
        FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
        FOREIGN KEY (country_id) REFERENCES countries(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: movie_countries');

    // ============================================================
    // 7. cache_stats - Track API usage statistics
    // ============================================================
    await conn.query(`
      CREATE TABLE IF NOT EXISTS cache_stats (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        date DATE NOT NULL,
        endpoint_type VARCHAR(50) NOT NULL,
        cache_hits BIGINT DEFAULT 0,
        cache_misses BIGINT DEFAULT 0,
        api_calls BIGINT DEFAULT 0,
        avg_response_ms INT DEFAULT 0,
        UNIQUE KEY uk_date_endpoint (date, endpoint_type)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ Created table: cache_stats');

    console.log('\n🎉 Migration completed successfully!');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

migrate().catch(err => {
  console.error(err);
  process.exit(1);
});
