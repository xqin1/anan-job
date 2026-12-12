/**
 * jsearch.js — JSearch API integration (via RapidAPI)
 * Free tier: 200 calls/month
 *
 * Query strategy (minimise calls):
 *   Instead of querying each field × each city (56 calls),
 *   we query each field × 3 area terms (Seattle area / DC metro / remote) = 24 calls/search.
 */
require('dotenv').config();
const axios = require('axios');
const https = require('https');
const config = require('../../config.json');
const { normalizeJob } = require('../utils/helpers');
const { recordJSearchCalls, checkJSearchBudget } = require('../utils/storage');

// FDA network uses a corporate SSL proxy — tell axios to trust it
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const BASE_URL = 'https://jsearch.p.rapidapi.com/search-v2';

// One broad area term per region — JSearch handles radius matching server-side
const AREA_TERMS = ['Seattle WA', 'Washington DC', 'remote'];

/**
 * Estimate how many API calls a full search will cost.
 */
function estimateCalls() {
  return config.search.fields.length * AREA_TERMS.length;
}

async function searchJSearch() {
  if (!process.env.RAPIDAPI_KEY || process.env.RAPIDAPI_KEY === 'your_rapidapi_key_here') {
    console.warn('[JSearch] API key not configured — skipping.');
    return [];
  }

  const estimated = estimateCalls();
  const budget = checkJSearchBudget(estimated);

  if (!budget.allowed) {
    console.warn(
      `[JSearch] ⛔ Skipping — not enough API calls remaining this month.\n` +
      `          Used: ${budget.used}/${budget.limit} | ` +
      `Needed: ${estimated} | Remaining: ${budget.remaining}`
    );
    return [];
  }

  console.log(
    `[JSearch] Budget check OK — using ~${estimated} of ${budget.remaining} remaining calls this month`
  );

  const headers = {
    'X-RapidAPI-Key': process.env.RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
  };

  const allJobs = [];
  let actualCalls = 0;

  for (const field of config.search.fields) {
    for (const area of AREA_TERMS) {
      const query = `${field} ${area}`;
      try {
        const response = await axios.get(BASE_URL, {
          headers,
          params: { query, num_pages: '1', country: 'us', date_posted: 'month' },
          httpsAgent,
        });
        actualCalls++;

        const items = response.data?.data?.jobs || [];
        for (const item of items) {
          // job_uid is a short stable ID; fall back to job_id (long base64) if missing
          const uid = item.job_uid || item.job_id;
          allJobs.push(normalizeJob({
            id:           `jsearch-${uid}`,
            title:        item.job_title,
            organization: item.employer_name,
            location:     item.job_location ||
                          (item.job_city
                            ? `${item.job_city}, ${item.job_state || item.job_country}`
                            : (item.job_country || 'Unknown')),
            salary: item.job_min_salary ? {
              min:      item.job_min_salary,
              max:      item.job_max_salary,
              interval: item.job_salary_period,
            } : null,
            jobType:     item.job_employment_type || item.job_employment_types?.[0] || 'Full-Time',
            postedDate:  item.job_posted_at_datetime_utc,
            closingDate: null,
            applyUrl:    item.job_apply_link,
            detailUrl:   item.job_google_link || item.job_apply_link,
            description: item.job_description || '',
            remote:      item.job_is_remote || false,
            tags:        Array.isArray(item.job_required_skills) ? item.job_required_skills : [],
          }, 'jsearch'));
        }

        await delay(500);

      } catch (err) {
        actualCalls++; // still counts against quota even on error
        console.error(`[JSearch] Error for "${query}":`, err.message);
      }
    }
  }

  // Record actual calls used
  const usage = recordJSearchCalls(actualCalls, 'auto');
  console.log(
    `[JSearch] ✅ ${actualCalls} calls used | ` +
    `Month total: ${usage.used}/${usage.limit} | Remaining: ${usage.remaining}`
  );

  return dedupe(allJobs);
}

function estimateCallsExport() {
  return estimateCalls();
}

function dedupe(jobs) {
  const seen = new Set();
  return jobs.filter(j => !seen.has(j.id) && seen.add(j.id));
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchJSearch, estimateCalls: estimateCallsExport };
