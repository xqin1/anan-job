/**
 * usajobs.js — USAJobs.gov API integration
 * Docs: https://developer.usajobs.gov/api-reference/
 */
require('dotenv').config();
const axios = require('axios');
const { normalizeJob, detectLocationCategory } = require('../utils/helpers');

const BASE_URL = 'https://data.usajobs.gov/api/search';

const HEADERS = {
  'Host': 'data.usajobs.gov',
  'User-Agent': process.env.USAJOBS_USER_AGENT || '',
  'Authorization-Key': process.env.USAJOBS_API_KEY || '',
};

const DEFAULT_KEYWORDS = [
  'data analyst',
  'software developer',
  'business analyst',
  'data scientist',
  'systems analyst',
  'IT specialist',
];

const DEFAULT_LOCATIONS = [
  'Seattle, WA',
  'Washington, DC',
  'Remote',
];

/**
 * Search USAJobs with given parameters
 */
async function searchUSAJobs({ keywords = DEFAULT_KEYWORDS, locations = DEFAULT_LOCATIONS, resultsPerPage = 25 } = {}) {
  if (!process.env.USAJOBS_API_KEY || process.env.USAJOBS_API_KEY === 'your_usajobs_api_key_here') {
    console.warn('[USAJobs] API key not configured — skipping.');
    return [];
  }

  const allJobs = [];

  for (const keyword of keywords) {
    for (const location of locations) {
      try {
        const params = {
          Keyword: keyword,
          LocationName: location === 'Remote' ? undefined : location,
          RemoteIndicator: location === 'Remote' ? true : undefined,
          ResultsPerPage: resultsPerPage,
          Fields: 'Min',
        };

        // Remove undefined params
        Object.keys(params).forEach(k => params[k] === undefined && delete params[k]);

        const response = await axios.get(BASE_URL, { headers: HEADERS, params });
        const items = response.data?.SearchResult?.SearchResultItems || [];

        for (const item of items) {
          const pos = item.MatchedObjectDescriptor;
          if (!pos) continue;

          const salary = pos.PositionRemuneration?.[0];
          const jobLocation = pos.PositionLocation?.[0];

          const raw = {
            id:           `usajobs-${pos.PositionID}`,
            title:        pos.PositionTitle,
            organization: pos.OrganizationName,
            location:     jobLocation
              ? `${jobLocation.CityName}, ${jobLocation.CountrySubDivisionCode}`
              : 'Various',
            salary: salary ? {
              min: salary.MinimumRange,
              max: salary.MaximumRange,
              interval: salary.RateIntervalCode,
            } : null,
            jobType:      pos.PositionSchedule?.[0]?.Name || 'Full-Time',
            postedDate:   pos.PublicationStartDate,
            closingDate:  pos.ApplicationCloseDate,
            applyUrl:     pos.ApplyURI?.[0] || pos.PositionURI,
            detailUrl:    pos.PositionURI,
            description:  pos.UserArea?.Details?.JobSummary || '',
            remote:       pos.PositionRemuneration?.[0]?.Description?.toLowerCase().includes('remote') ||
                          pos.PositionLocation?.some(l => l.LocationName?.toLowerCase().includes('remote')) || false,
            tags:         (pos.JobCategory || []).map(c => c.Name),
          };

          allJobs.push(normalizeJob(raw, 'usajobs'));
        }

        // Slight delay to be polite to the API
        await delay(300);

      } catch (err) {
        console.error(`[USAJobs] Error searching "${keyword}" in "${location}":`, err.message);
      }
    }
  }

  // Deduplicate by id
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

module.exports = { searchUSAJobs };
