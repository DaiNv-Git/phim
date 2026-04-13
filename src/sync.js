/**
 * Sync Script - Pre-populate database with data from OPhim API
 * 
 * This script fetches:
 * 1. All categories (thể loại)
 * 2. All countries (quốc gia)
 * 3. Homepage movies
 * 4. First N pages of movie listings (configurable)
 * 5. Movie details for each discovered movie
 * 
 * Usage: node src/sync.js [pages]
 *   pages = number of listing pages to sync (default: 5)
 */
require('dotenv').config();
const pool = require('./db');
const { fetchFromAPI } = require('./apiClient');

// Import save functions from cacheService
const cacheService = require('./cacheService');

const SYNC_PAGES = parseInt(process.argv[2] || '5');
const DELAY_MS = 300; // Delay between API calls to be respectful

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function syncCategories() {
  console.log('\n📂 Syncing categories...');
  try {
    const result = await cacheService.getWithCache('/the-loai');
    const items = result.data?.data?.items || [];
    console.log(`   ✅ Synced ${items.length} categories`);
    return items;
  } catch (err) {
    console.error(`   ❌ Failed:`, err.message);
    return [];
  }
}

async function syncCountries() {
  console.log('\n🌍 Syncing countries...');
  try {
    const result = await cacheService.getWithCache('/quoc-gia');
    const items = result.data?.data?.items || [];
    console.log(`   ✅ Synced ${items.length} countries`);
    return items;
  } catch (err) {
    console.error(`   ❌ Failed:`, err.message);
    return [];
  }
}

async function syncHome() {
  console.log('\n🏠 Syncing homepage...');
  try {
    const result = await cacheService.getWithCache('/home');
    const items = result.data?.data?.items || [];
    console.log(`   ✅ Synced homepage with ${items.length} movies`);
    return items.map(m => m.slug).filter(Boolean);
  } catch (err) {
    console.error(`   ❌ Failed:`, err.message);
    return [];
  }
}

async function syncMovieList(pages = 5) {
  console.log(`\n📋 Syncing movie list (${pages} pages)...`);
  const slugs = [];
  
  const listTypes = ['phim-moi', 'phim-bo', 'phim-le', 'hoat-hinh', 'tv-shows'];
  
  for (const listType of listTypes) {
    console.log(`   📁 List: ${listType}`);
    for (let page = 1; page <= pages; page++) {
      try {
        const result = await cacheService.getWithCache(`/danh-sach/${listType}`, { page });
        const items = result.data?.data?.items || [];
        const newSlugs = items.map(m => m.slug).filter(Boolean);
        slugs.push(...newSlugs);
        console.log(`      Page ${page}: ${newSlugs.length} movies`);
        await sleep(DELAY_MS);
      } catch (err) {
        console.error(`      ❌ Page ${page} failed:`, err.message);
      }
    }
  }
  
  // Deduplicate
  const uniqueSlugs = [...new Set(slugs)];
  console.log(`   ✅ Total unique movies from lists: ${uniqueSlugs.length}`);
  return uniqueSlugs;
}

async function syncMovieDetails(slugs) {
  console.log(`\n🎬 Syncing movie details for ${slugs.length} movies...`);
  let success = 0;
  let failed = 0;
  
  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    try {
      await cacheService.getWithCache(`/phim/${slug}`);
      success++;
      if ((i + 1) % 10 === 0) {
        console.log(`   Progress: ${i + 1}/${slugs.length} (${success} ok, ${failed} failed)`);
      }
      await sleep(DELAY_MS);
    } catch (err) {
      failed++;
      console.error(`   ❌ ${slug}: ${err.message}`);
    }
  }
  
  console.log(`   ✅ Synced ${success}/${slugs.length} movie details (${failed} failed)`);
}

async function syncByCategory(categories, pages = 2) {
  console.log(`\n🏷️  Syncing movies by category (${pages} pages each)...`);
  const slugs = [];
  
  for (const cat of categories) {
    console.log(`   📁 Category: ${cat.name} (${cat.slug})`);
    for (let page = 1; page <= pages; page++) {
      try {
        const result = await cacheService.getWithCache(`/the-loai/${cat.slug}`, { page });
        const items = result.data?.data?.items || [];
        slugs.push(...items.map(m => m.slug).filter(Boolean));
        await sleep(DELAY_MS);
      } catch (err) {
        console.error(`      ❌ ${cat.slug} page ${page}:`, err.message);
      }
    }
  }
  
  return [...new Set(slugs)];
}

async function main() {
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║    🔄 OPhim Data Sync                           ║');
  console.log(`║    Pages per list: ${SYNC_PAGES}                            ║`);
  console.log('╚══════════════════════════════════════════════════╝');
  
  const startTime = Date.now();
  
  // 1. Sync static data
  const categories = await syncCategories();
  await sleep(DELAY_MS);
  
  const countries = await syncCountries();
  await sleep(DELAY_MS);
  
  // 2. Sync homepage
  const homeSlugs = await syncHome();
  await sleep(DELAY_MS);
  
  // 3. Sync movie lists
  const listSlugs = await syncMovieList(SYNC_PAGES);
  
  // 4. Sync by category (2 pages each)
  const catSlugs = await syncByCategory(categories, 2);
  
  // 5. Combine all unique slugs
  const allSlugs = [...new Set([...homeSlugs, ...listSlugs, ...catSlugs])];
  console.log(`\n📊 Total unique movies discovered: ${allSlugs.length}`);
  
  // 6. Sync movie details
  await syncMovieDetails(allSlugs);
  
  // Summary
  const elapsed = Math.round((Date.now() - startTime) / 1000);
  const stats = await cacheService.getCacheStats();
  
  console.log(`\n╔══════════════════════════════════════════════════╗`);
  console.log(`║    ✅ Sync Complete!                              ║`);
  console.log(`║    Time: ${elapsed}s                                     `);
  console.log(`║    Cache entries: ${stats.cache.totalEntries}                       `);
  console.log(`║    Movies in DB: ${stats.data.movies}                        `);
  console.log(`║    Categories: ${stats.data.categories}                          `);
  console.log(`║    Countries: ${stats.data.countries}                           `);
  console.log(`╚══════════════════════════════════════════════════╝`);
  
  await pool.end();
}

main().catch(err => {
  console.error('💥 Sync failed:', err);
  process.exit(1);
});
