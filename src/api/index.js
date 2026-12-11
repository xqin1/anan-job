/**
 * api/index.js — Orchestrates all job source searches
 */
const { searchUSAJobs } = require('./usajobs');
const { searchJSearch }  = require('./jsearch');
const { searchNeoGov }   = require('./neogov');
const { upsertJobs, logSearch } = require('../utils/storage');
const { deduplicateJobs, detectLocationCategory } = require('../utils/helpers');

// Location priority order: Seattle first, then remote, then DC metro, then everything else
const LOCATION_PRIORITY = { seattle: 0, remote: 1, 'dc-metro': 2, other: 3 };

function sortByLocationPreference(jobs) {
  return [...jobs].sort((a, b) => {
    const pa = LOCATION_PRIORITY[a.locationCategory] ?? 3;
    const pb = LOCATION_PRIORITY[b.locationCategory] ?? 3;
    if (pa !== pb) return pa - pb;
    // Within same location bucket: newest first
    return new Date(b.postedDate || 0) - new Date(a.postedDate || 0);
  });
}

/**
 * Run a full search across all configured sources
 * @param {object} options
 * @param {function} options.onProgress - callback(message) for progress updates
 * @returns {{ added: number, total: number, jobs: array }}
 */
async function runFullSearch({ onProgress = () => {} } = {}) {
  onProgress('🔍 Starting search across all sources...');
  logSearch({ type: 'full', sources: ['usajobs', 'jsearch', 'neogov'] });

  const results = await Promise.allSettled([
    (async () => {
      onProgress('📡 Searching USAJobs (federal)...');
      const jobs = await searchUSAJobs();
      onProgress(`✅ USAJobs: found ${jobs.length} jobs`);
      return jobs;
    })(),
    (async () => {
      onProgress('📡 Searching JSearch (private sector)...');
      const jobs = await searchJSearch();
      onProgress(`✅ JSearch: found ${jobs.length} jobs`);
      return jobs;
    })(),
    (async () => {
      onProgress('📡 Searching NeoGov (state/local)...');
      const jobs = await searchNeoGov();
      onProgress(`✅ NeoGov: found ${jobs.length} jobs`);
      return jobs;
    })(),
  ]);

  // Collect successful results
  let allJobs = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      allJobs = allJobs.concat(result.value);
    }
  }

  // Deduplicate, enrich with location category, then sort by preference
  const deduped = sortByLocationPreference(
    deduplicateJobs(allJobs).map(job => ({
      ...job,
      locationCategory: detectLocationCategory(job.location),
    }))
  );

  // Save to storage, get back only newly added
  const added = upsertJobs(deduped);

  onProgress(`\n🎉 Search complete: ${added.length} new jobs added (${deduped.length} total found)`);

  return {
    added: added.length,
    total: deduped.length,
    jobs:  added,
  };
}

/**
 * Run an incremental search (same as full but highlights new additions)
 */
async function runIncrementalSearch(options = {}) {
  return runFullSearch(options);
}

module.exports = { runFullSearch, runIncrementalSearch };
