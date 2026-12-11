/**
 * helpers.js — Shared utility functions
 */

const SEATTLE_KEYWORDS = ['seattle', 'bellevue', 'redmond', 'kirkland', 'tacoma', 'wa', 'washington'];
const DC_KEYWORDS = ['washington dc', 'washington, dc', 'arlington', 'bethesda', 'mclean', 'reston',
                     'alexandria', 'fairfax', 'silver spring', 'rockville', 'virginia', 'maryland', 'dc metro'];

/**
 * Normalize a raw job object from any source into a standard shape
 */
function normalizeJob(raw, source) {
  return {
    id:           raw.id,
    title:        raw.title || 'Untitled',
    organization: raw.organization || raw.company || 'Unknown',
    location:     raw.location || 'Not specified',
    salary:       raw.salary || null,
    jobType:      raw.jobType || 'Full-Time',
    source:       source,
    postedDate:   raw.postedDate || null,
    closingDate:  raw.closingDate || null,
    applyUrl:     raw.applyUrl || null,
    detailUrl:    raw.detailUrl || null,
    description:  raw.description || '',
    remote:       raw.remote || false,
    tags:         raw.tags || [],
    fetchedAt:    new Date().toISOString(),
  };
}

/**
 * Detect location category from a location string
 */
function detectLocationCategory(location) {
  if (!location) return 'other';
  const loc = location.toLowerCase();

  if (loc.includes('remote') || loc.includes('anywhere') || loc.includes('telework')) return 'remote';
  if (SEATTLE_KEYWORDS.some(k => loc.includes(k))) return 'seattle';
  if (DC_KEYWORDS.some(k => loc.includes(k))) return 'dc-metro';
  return 'other';
}

/**
 * Format a date string for display
 */
function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

/**
 * Format salary for display
 */
function formatSalary(salary) {
  if (!salary) return 'Not listed';
  if (typeof salary === 'string') return salary;
  if (salary.min && salary.max) {
    return `$${Number(salary.min).toLocaleString()} – $${Number(salary.max).toLocaleString()}`;
  }
  if (salary.min) return `From $${Number(salary.min).toLocaleString()}`;
  return 'Not listed';
}

/**
 * Deduplicate jobs by ID
 */
function deduplicateJobs(jobs) {
  const seen = new Set();
  return jobs.filter(job => {
    if (seen.has(job.id)) return false;
    seen.add(job.id);
    return true;
  });
}

/**
 * Status labels and their display colors (for CLI/UI use)
 */
const STATUS_OPTIONS = [
  { value: 'saved',     label: 'Saved',     color: '#6b7280' },
  { value: 'applied',   label: 'Applied',   color: '#3b82f6' },
  { value: 'interview', label: 'Interview', color: '#f59e0b' },
  { value: 'offer',     label: 'Offer',     color: '#10b981' },
  { value: 'rejected',  label: 'Rejected',  color: '#ef4444' },
  { value: 'withdrawn', label: 'Withdrawn', color: '#8b5cf6' },
];

function getStatusInfo(value) {
  return STATUS_OPTIONS.find(s => s.value === value) || STATUS_OPTIONS[0];
}

module.exports = {
  normalizeJob,
  detectLocationCategory,
  formatDate,
  formatSalary,
  deduplicateJobs,
  STATUS_OPTIONS,
  getStatusInfo,
};
