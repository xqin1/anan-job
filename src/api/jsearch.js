/**
 * jsearch.js — JSearch API integration (via RapidAPI)
 * Covers: Indeed, LinkedIn, Glassdoor, and more
 * Docs: https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch
 */
require('dotenv').config();
const axios = require('axios');
const { normalizeJob } = require('../utils/helpers');

const BASE_URL = 'https://jsearch.p.rapidapi.com/search';

const SEARCH_QUERIES = [
  'data analyst Seattle WA',
  'software developer Seattle WA',
  'business analyst Seattle WA',
  'data analyst Washington DC',
  'software developer Washington DC',
  'data analyst remote',
  'business analyst remote',
];

/**
 * Search JSearch API for private sector jobs
 */
async function searchJSearch({ queries = SEARCH_QUERIES, numPages = 1 } = {}) {
  if (!process.env.RAPIDAPI_KEY || process.env.RAPIDAPI_KEY === 'your_rapidapi_key_here') {
    console.warn('[JSearch] API key not configured — skipping.');
    return [];
  }

  const allJobs = [];
  const headers = {
    'X-RapidAPI-Key': process.env.RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
  };

  for (const query of queries) {
    try {
      const params = {
        query,
        page: '1',
        num_pages: String(numPages),
        date_posted: 'month',
      };

      const response = await axios.get(BASE_URL, { headers, params });
      const items = response.data?.data || [];

      for (const item of items) {
        const raw = {
          id:           `jsearch-${item.job_id}`,
          title:        item.job_title,
          organization: item.employer_name,
          location:     item.job_city
            ? `${item.job_city}, ${item.job_state || item.job_country}`
            : (item.job_country || 'Unknown'),
          salary: item.job_min_salary ? {
            min: item.job_min_salary,
            max: item.job_max_salary,
            interval: item.job_salary_period,
          } : null,
          jobType:      item.job_employment_type || 'Full-Time',
          postedDate:   item.job_posted_at_datetime_utc,
          closingDate:  null,
          applyUrl:     item.job_apply_link,
          detailUrl:    item.job_apply_link,
          description:  item.job_description || '',
          remote:       item.job_is_remote || false,
          tags:         item.job_required_skills || [],
        };

        allJobs.push(normalizeJob(raw, 'jsearch'));
      }

      await delay(500); // respect rate limits

    } catch (err) {
      console.error(`[JSearch] Error searching "${query}":`, err.message);
    }
  }

  // Deduplicate
  const seen = new Set();
  return allJobs.filter(j => {
    if (seen.has(j.id)) return false;
    seen.add(j.id);
    return true;
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchJSearch };
