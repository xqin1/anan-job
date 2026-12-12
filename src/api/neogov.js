/**
 * neogov.js — NeoGov / Governmentjobs.com state & local jobs
 * No stable public API — returns curated direct links for manual browsing,
 * and attempts the public search endpoint where available.
 */
require('dotenv').config();
const axios = require('axios');
const https = require('https');
const config = require('../../config.json');
const { normalizeJob } = require('../utils/helpers');

// FDA network uses a corporate SSL proxy — tell axios to trust it
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

async function searchNeoGov() {
  const { fields } = config.search;
  const allJobs = [];

  const headers = {
    'Accept': 'application/json',
    'User-Agent': 'Mozilla/5.0 (compatible; job-search-tool)',
  };

  for (const keyword of fields) {
    try {
      const response = await axios.get(
        'https://www.governmentjobs.com/api/agencylist/jobs/search',
        {
          headers,
          params: { keyword, state: 'Washington', limit: 25 },
          timeout: 10000,
          httpsAgent,
        }
      );

      const items = response.data?.jobs || response.data?.items || response.data || [];
      const jobArray = Array.isArray(items) ? items : [];

      for (const item of jobArray) {
        allJobs.push(normalizeJob({
          id:           `neogov-${item.id || item.JobID || Math.random().toString(36).slice(2)}`,
          title:        item.jobtitle || item.JobTitle || item.title,
          organization: item.agency || item.Agency || item.department,
          location:     item.location || item.Location || 'Washington State',
          salary:       item.salaryMin ? { min: item.salaryMin, max: item.salaryMax } : null,
          jobType:      item.jobtype || 'Full-Time',
          postedDate:   item.opendate || item.OpenDate || null,
          closingDate:  item.closedate || item.CloseDate || null,
          applyUrl:     item.applyurl || item.ApplyURL || item.url,
          detailUrl:    item.url || item.applyurl,
          description:  item.description || '',
          remote:       false,
          tags:         [],
        }, 'neogov'));
      }

      await delay(400);

    } catch (err) {
      // NeoGov doesn't expose a stable public API — this is expected to fail quietly
      if (![403, 404].includes(err.response?.status)) {
        console.warn(`[NeoGov] "${keyword}" failed:`, err.message);
      }
    }
  }

  return dedupe(allJobs);
}

/**
 * Direct links to state/local job boards — always works as a fallback
 */
function getNeoGovManualLinks() {
  return [
    { name: 'Washington State Jobs',  url: 'https://www.governmentjobs.com/careers/washington' },
    { name: 'City of Seattle Jobs',   url: 'https://www.governmentjobs.com/careers/seattle' },
    { name: 'King County Jobs',       url: 'https://www.governmentjobs.com/careers/kingcounty' },
    { name: 'DC Government Jobs',     url: 'https://www.dchr.dc.gov/page/job-opportunities' },
    { name: 'Maryland State Jobs',    url: 'https://www.governmentjobs.com/careers/maryland' },
    { name: 'Virginia Jobs',          url: 'https://www.governmentjobs.com/careers/commonwealthofva' },
  ];
}

function dedupe(jobs) {
  const seen = new Set();
  return jobs.filter(j => !seen.has(j.id) && seen.add(j.id));
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { searchNeoGov, getNeoGovManualLinks };
