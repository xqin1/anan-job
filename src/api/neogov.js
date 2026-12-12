/**
 * neogov.js — State & local government jobs
 *
 * Reality check: NeoGov / Governmentjobs.com has no public API.
 * WA State, Seattle, and King County all use Workday which requires
 * browser-side CSRF tokens — not scriptable without a headless browser.
 *
 * State/local jobs ARE covered indirectly via JSearch (which aggregates
 * Indeed and LinkedIn, both of which list government postings).
 *
 * This module provides the manual links for the Gov Links page.
 * The search function returns [] cleanly so the rest of the app is unaffected.
 */

async function searchNeoGov() {
  console.log('[NeoGov] No public API available — state/local jobs come through JSearch (Indeed/LinkedIn). Use Gov Links page to browse directly.');
  return [];
}

function getNeoGovManualLinks() {
  return [
    { name: 'Washington State Jobs',       url: 'https://www.governmentjobs.com/careers/washington',      note: 'Powered by NeoGov' },
    { name: 'City of Seattle Jobs',        url: 'https://www.governmentjobs.com/careers/seattle',         note: 'Powered by NeoGov' },
    { name: 'King County Jobs',            url: 'https://www.governmentjobs.com/careers/kingcounty',      note: 'Powered by NeoGov' },
    { name: 'WA State (Workday)',          url: 'https://statewa.wd5.myworkdayjobs.com/External',         note: 'DES / Enterprise roles' },
    { name: 'City of Seattle (Workday)',   url: 'https://seattle.wd5.myworkdayjobs.com/SeattleCityJobs', note: 'Direct city portal' },
    { name: 'King County (Workday)',       url: 'https://kingcountywa.wd5.myworkdayjobs.com/King_County_External_Career_Site', note: 'Direct county portal' },
    { name: 'DC Government Jobs',          url: 'https://www.dchr.dc.gov/page/job-opportunities',         note: '' },
    { name: 'Maryland State Jobs',         url: 'https://www.governmentjobs.com/careers/maryland',        note: 'Powered by NeoGov' },
    { name: 'Virginia Jobs',              url: 'https://www.governmentjobs.com/careers/commonwealthofva', note: 'Powered by NeoGov' },
  ];
}

module.exports = { searchNeoGov, getNeoGovManualLinks };
