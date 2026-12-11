/**
 * jsearch.js — JSearch API integration (via RapidAPI)
 * Covers: Indeed, LinkedIn, Glassdoor, and more
 * Docs: https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch
 */
require('dotenv').config();
const axios = require('axios');
const config = require('../../config.json');
const { normalizeJob } = require('../utils/helpers');

const BASE_URL = 'https://jsearch.p.rapidapi.com/search';

async function searchJSearch() {
  if (!process.env.RAPIDAPI_KEY || process.env.RAPIDAPI_KEY === 'your_rapidapi_key_here') {
    console.warn('[JSearch] API key not configured — skipping.');
    return [];
  }

  const { fields } = config.search;
  const { primary, secondary, remote } = config.profile.locations;

  // Build queries: each field × each location area + remote
  const queries = [];
  for (const field of fields) {
    for (const loc of primary)   queries.push(`${field} ${loc}`);
    for (const loc of secondary) queries.push(`${field} ${loc}`);
    if (remote) queries.push(`${field} remote`);
  }

  const headers = {
    'X-RapidAPI-Key': process.env.RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
  };

  const allJobs = [];

  for (const query of queries) {
    try {
      const response = await axios.get(BASE_URL, {
        headers,
        params: { query, page: '1', num_pages: '1', date_posted: 'month' },
      });

      const items = response.data?.data || [];

      for (const item of items) {
        allJobs.push(normalizeJob({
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
          jobType:     item.job_employment_type || 'Full-Time',
          postedDate:  item.job_posted_at_datetime_utc,
          closingDate: null,
          applyUrl:    item.job_apply_link,
          detailUrl:   item.job_apply_link,
          description: item.job_description || '',
          remote:      item.job_is_remote || false,
          tags:        item.job_required_skills || [],
        }, 'jsearch'));
      }

      await delay(500);

    } catch (err) {
      console.error(`[JSearch] Error for "${query}":`, err.message);
    }
  }

  return dedupe(allJobs);
}

function dedupe(jobs) {
  const seen = new Set();
  return jobs.filter(j => !seen.has(j.id) && seen.add(j.id));
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchJSearch };
