/**
 * usajobs.js — USAJobs.gov API integration
 * Docs: https://developer.usajobs.gov/api-reference/
 */
require('dotenv').config();
const axios = require('axios');
const https = require('https');
const config = require('../../config.json');
const { normalizeJob } = require('../utils/helpers');

// FDA network uses a corporate SSL proxy — tell axios to trust it
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

const BASE_URL = 'https://data.usajobs.gov/api/search';

const HEADERS = {
  'Host': 'data.usajobs.gov',
  'User-Agent': process.env.USAJOBS_USER_AGENT || '',
  'Authorization-Key': process.env.USAJOBS_API_KEY || '',
};

async function searchUSAJobs() {
  if (!process.env.USAJOBS_API_KEY || process.env.USAJOBS_API_KEY === 'your_usajobs_api_key_here') {
    console.warn('[USAJobs] API key not configured — skipping.');
    return [];
  }

  const { fields } = config.search;
  const { primary, secondary, remote } = config.profile.locations;
  const locations = [...primary, ...secondary, ...(remote ? ['Remote'] : [])];

  const allJobs = [];

  for (const keyword of fields) {
    for (const location of locations) {
      try {
        const params = {
          Keyword: keyword,
          ResultsPerPage: 25,
          Fields: 'Min',
        };

        if (location === 'Remote') {
          params.RemoteIndicator = true;
        } else {
          params.LocationName = location;
        }

        const response = await axios.get(BASE_URL, { headers: HEADERS, params, httpsAgent });
        const items = response.data?.SearchResult?.SearchResultItems || [];

        for (const item of items) {
          const pos = item.MatchedObjectDescriptor;
          if (!pos) continue;

          const salary = pos.PositionRemuneration?.[0];
          const jobLocation = pos.PositionLocation?.[0];

          allJobs.push(normalizeJob({
            id:           `usajobs-${pos.PositionID}`,
            title:        pos.PositionTitle,
            organization: pos.OrganizationName,
            location:     jobLocation
              ? `${jobLocation.CityName}, ${jobLocation.CountrySubDivisionCode}`
              : 'Various Locations',
            salary: salary ? {
              min: salary.MinimumRange,
              max: salary.MaximumRange,
              interval: salary.RateIntervalCode,
            } : null,
            jobType:     pos.PositionSchedule?.[0]?.Name || 'Full-Time',
            postedDate:  pos.PublicationStartDate,
            closingDate: pos.ApplicationCloseDate,
            applyUrl:    pos.ApplyURI?.[0] || pos.PositionURI,
            detailUrl:   pos.PositionURI,
            description: pos.UserArea?.Details?.JobSummary || '',
            remote:      pos.PositionLocation?.some(l =>
                           l.LocationName?.toLowerCase().includes('remote')) || false,
            tags:        (pos.JobCategory || []).map(c => c.Name),
          }, 'usajobs'));
        }

        await delay(300);

      } catch (err) {
        console.error(`[USAJobs] Error for "${keyword}" / "${location}":`, err.message);
      }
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

module.exports = { searchUSAJobs };
