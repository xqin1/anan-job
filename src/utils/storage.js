/**
 * storage.js — File-based JSON storage layer
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../data');

const FILES = {
  jobs:    path.join(DATA_DIR, 'jobs.json'),
  tracker: path.join(DATA_DIR, 'tracker.json'),
  searches: path.join(DATA_DIR, 'searches.json'),
};

// Ensure data directory and files exist
function init() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILES.jobs))     fs.writeFileSync(FILES.jobs,    JSON.stringify({ jobs: [], lastUpdated: null }, null, 2));
  if (!fs.existsSync(FILES.tracker))  fs.writeFileSync(FILES.tracker, JSON.stringify({ applications: [] }, null, 2));
  if (!fs.existsSync(FILES.searches)) fs.writeFileSync(FILES.searches, JSON.stringify({ history: [], scheduled: null }, null, 2));
}

function readFile(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

function writeFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

// ── Jobs ──────────────────────────────────────────────────────────────────────

function getJobs() {
  const data = readFile(FILES.jobs);
  return data ? data.jobs : [];
}

function saveJobs(jobs) {
  writeFile(FILES.jobs, { jobs, lastUpdated: new Date().toISOString() });
}

function getLastUpdated() {
  const data = readFile(FILES.jobs);
  return data ? data.lastUpdated : null;
}

function upsertJobs(newJobs) {
  const existing = getJobs();
  const existingIds = new Set(existing.map(j => j.id));
  const added = [];

  for (const job of newJobs) {
    if (!existingIds.has(job.id)) {
      existing.push(job);
      added.push(job);
    }
  }

  saveJobs(existing);
  return added; // returns only newly added jobs
}

// ── Tracker ───────────────────────────────────────────────────────────────────

function getApplications() {
  const data = readFile(FILES.tracker);
  return data ? data.applications : [];
}

function getApplication(jobId) {
  return getApplications().find(a => a.jobId === jobId) || null;
}

function upsertApplication(jobId, updates) {
  const data = readFile(FILES.tracker);
  const apps = data.applications;
  const idx = apps.findIndex(a => a.jobId === jobId);

  if (idx >= 0) {
    apps[idx] = { ...apps[idx], ...updates, updatedAt: new Date().toISOString() };
  } else {
    apps.push({
      jobId,
      status: 'saved',
      appliedAt: null,
      notes: '',
      ...updates,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  writeFile(FILES.tracker, { applications: apps });
  return apps[idx >= 0 ? idx : apps.length - 1];
}

function deleteApplication(jobId) {
  const data = readFile(FILES.tracker);
  data.applications = data.applications.filter(a => a.jobId !== jobId);
  writeFile(FILES.tracker, data);
}

// ── Search History ────────────────────────────────────────────────────────────

function getSearchHistory() {
  const data = readFile(FILES.searches);
  return data ? data.history : [];
}

function logSearch(query) {
  const data = readFile(FILES.searches);
  data.history.unshift({ query, timestamp: new Date().toISOString() });
  data.history = data.history.slice(0, 50); // keep last 50
  writeFile(FILES.searches, data);
}

function getScheduledSearch() {
  const data = readFile(FILES.searches);
  return data ? data.scheduled : null;
}

function saveScheduledSearch(config) {
  const data = readFile(FILES.searches);
  data.scheduled = { ...config, updatedAt: new Date().toISOString() };
  writeFile(FILES.searches, data);
}

module.exports = {
  init,
  getJobs,
  saveJobs,
  getLastUpdated,
  upsertJobs,
  getApplications,
  getApplication,
  upsertApplication,
  deleteApplication,
  getSearchHistory,
  logSearch,
  getScheduledSearch,
  saveScheduledSearch,
};
