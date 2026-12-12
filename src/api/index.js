/**
 * api/index.js — Orchestrates all job source searches
 */
const { searchUSAJobs } = require('./usajobs');
const { searchJSearch }  = require('./jsearch');
const { searchNeoGov }   = require('./neogov');
const { upsertJobs, logSearch } = require('../utils/storage');
const { deduplicateJobs, detectLocationCategory } = require('../utils/helpers');
const { pullLatest, pushResults } = require('../utils/gitSync');

// Location priority: Seattle first, remote second, DC metro third, everything else last
const LOCATION_PRIORITY = { seattle: 0, remote: 1, 'dc-metro': 2, other: 3 };

function sortByLocationPreference(jobs) {
  return [...jobs].sort((a, b) => {
    const pa = LOCATION_PRIORITY[a.locationCategory] ?? 3;
    const pb = LOCATION_PRIORITY[b.locationCategory] ?? 3;
    if (pa !== pb) return pa - pb;
    return new Date(b.postedDate || 0) - new Date(a.postedDate || 0);
  });
}

/**
 * Run a full search across all configured sources.
 * Always pulls latest from GitHub first, pushes results when done.
 *
 * @param {object}   options
 * @param {function} options.onProgress  - callback(message) for live progress
 * @param {boolean}  options.skipGitSync - set true to suppress pull/push (e.g. tests)
 * @returns {{ added, total, jobs, pull, push }}
 */
async function runFullSearch({ onProgress = () => {}, skipGitSync = false } = {}) {

  // ── 1. Pull latest data from GitHub before searching ──────────────────────
  let pullResult = null;
  if (!skipGitSync) {
    onProgress('🔄 Pulling latest data from GitHub...');
    pullResult = pullLatest();
    onProgress(pullResult.message);
  }

  // ── 2. Run all source searches in parallel ─────────────────────────────────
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

  // ── 3. Merge, deduplicate, sort ────────────────────────────────────────────
  let allJobs = [];
  for (const result of results) {
    if (result.status === 'fulfilled') allJobs = allJobs.concat(result.value);
  }

  const deduped = sortByLocationPreference(
    deduplicateJobs(allJobs).map(job => ({
      ...job,
      locationCategory: detectLocationCategory(job.location),
    }))
  );

  const added = upsertJobs(deduped);
  const searchResult = { added: added.length, total: deduped.length, jobs: added };

  onProgress(`🎉 Search complete: ${added.length} new jobs added (${deduped.length} total found)`);

  // ── 4. Push updated data back to GitHub ───────────────────────────────────
  let pushResult = null;
  if (!skipGitSync) {
    onProgress('🔄 Pushing updated data to GitHub...');
    pushResult = pushResults(searchResult);
    onProgress(pushResult.message);
  }

  return { ...searchResult, pull: pullResult, push: pushResult };
}

async function runIncrementalSearch(options = {}) {
  return runFullSearch(options);
}

module.exports = { runFullSearch, runIncrementalSearch };
