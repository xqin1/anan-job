/**
 * api/index.js — Orchestrates all job source searches
 */
const { searchUSAJobs } = require('./usajobs');
const { searchJSearch }  = require('./jsearch');
const { searchNeoGov }   = require('./neogov');
const { upsertJobs, logSearch } = require('../utils/storage');
const { deduplicateJobs, detectLocationCategory } = require('../utils/helpers');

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

  // Deduplicate, enrich with location category
  const deduped = deduplicateJobs(allJobs).map(job => ({
    ...job,
    locationCategory: detectLocationCategory(job.location),
  }));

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
