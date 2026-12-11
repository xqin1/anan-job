/**
 * neogov.js — NeoGov / Governmentjobs.com integration
 * NeoGov powers most state/local government job boards
 * They don't have a public API, so we use their public JSON feed endpoints
 */
require('dotenv').config();
const axios = require('axios');
const { normalizeJob } = require('../utils/helpers');

// Public NeoGov endpoints for WA state and major local agencies
// These are publicly accessible RSS/JSON feeds used by their hosted job boards
const NEOGOV_SOURCES = [
  {
    name: 'Washington State',
    url: 'https://www.governmentjobs.com/api/agencylist/jobs',
    params: { agency: 'washington', limit: 50, keyword: 'analyst' },
  },
  {
    name: 'City of Seattle',
    url: 'https://www.governmentjobs.com/api/agencylist/jobs',
    params: { agency: 'seattle', limit: 50 },
  },
  {
    name: 'King County',
    url: 'https://www.governmentjobs.com/api/agencylist/jobs',
    params: { agency: 'kingcounty', limit: 50 },
  },
];

// Governmentjobs.com search URL template for scrape-free public JSON
const GOVTJOBS_SEARCH = 'https://www.governmentjobs.com/api/agencylist/jobs/search';

/**
 * Search state/local government jobs via public NeoGov JSON feeds
 */
async function searchNeoGov({ keywords = ['analyst', 'developer', 'software', 'data'] } = {}) {
  const allJobs = [];

  const headers = {
    'Accept': 'application/json',
    'User-Agent': 'Mozilla/5.0 (compatible; job-search-tool)',
  };

  for (const keyword of keywords) {
    try {
      // Washington State governmentjobs.com public search
      const response = await axios.get('https://www.governmentjobs.com/api/agencylist/jobs/search', {
        headers,
        params: {
          keyword,
          state: 'Washington',
          limit: 25,
        },
        timeout: 10000,
      });

      const items = response.data?.jobs || response.data?.items || response.data || [];
      const jobArray = Array.isArray(items) ? items : [];

      for (const item of jobArray) {
        const raw = {
          id:           `neogov-${item.id || item.JobID || Math.random().toString(36).slice(2)}`,
          title:        item.jobtitle || item.JobTitle || item.title,
          organization: item.agency || item.Agency || item.department,
          location:     item.location || item.Location || 'Washington State',
          salary:       item.salary ? { min: item.salaryMin, max: item.salaryMax } : null,
          jobType:      item.jobtype || item.JobType || 'Full-Time',
          postedDate:   item.opendate || item.OpenDate || null,
          closingDate:  item.closedate || item.CloseDate || null,
          applyUrl:     item.applyurl || item.ApplyURL || item.url || item.URL,
          detailUrl:    item.url || item.URL || item.applyurl,
          description:  item.description || item.Description || '',
          remote:       false,
          tags:         [],
        };
        allJobs.push(normalizeJob(raw, 'neogov'));
      }

      await delay(400);

    } catch (err) {
      // NeoGov doesn't have a stable public API — log quietly and continue
      if (err.response?.status === 404 || err.response?.status === 403) {
        console.warn(`[NeoGov] Search endpoint unavailable (${err.response?.status}) — this source may require manual browsing.`);
      } else {
        console.warn(`[NeoGov] Search for "${keyword}" failed:`, err.message);
      }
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

/**
 * Returns direct links to browse manually — fallback when API is unavailable
 */
function getNeoGovManualLinks() {
  return [
    { name: 'Washington State Jobs', url: 'https://www.governmentjobs.com/careers/washington' },
    { name: 'City of Seattle Jobs',  url: 'https://www.governmentjobs.com/careers/seattle' },
    { name: 'King County Jobs',      url: 'https://www.governmentjobs.com/careers/kingcounty' },
    { name: 'DC Government Jobs',    url: 'https://www.dchr.dc.gov/page/job-opportunities' },
    { name: 'Maryland State Jobs',   url: 'https://www.governmentjobs.com/careers/maryland' },
    { name: 'Virginia Jobs',         url: 'https://www.governmentjobs.com/careers/commonwealthofva' },
  ];
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchNeoGov, getNeoGovManualLinks };
