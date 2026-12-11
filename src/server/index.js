/**
 * server/index.js — Express web server
 */
require('dotenv').config();
const express = require('express');
const path = require('path');
const cron = require('node-cron');

const storage = require('../utils/storage');
const { runFullSearch } = require('../api/index');
const { getNeoGovManualLinks } = require('../api/neogov');
const { getStatusInfo, STATUS_OPTIONS, formatDate, formatSalary } = require('../utils/helpers');

storage.init();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../ui')));

// ── API Routes ────────────────────────────────────────────────────────────────

// GET all jobs with optional filters
app.get('/api/jobs', (req, res) => {
  let jobs = storage.getJobs();
  const apps = storage.getApplications();
  const appMap = {};
  apps.forEach(a => appMap[a.jobId] = a);

  const { source, location, keyword, tracked } = req.query;
  if (source)   jobs = jobs.filter(j => j.source === source);
  if (location) jobs = jobs.filter(j => j.locationCategory === location);
  if (keyword)  jobs = jobs.filter(j =>
    j.title.toLowerCase().includes(keyword.toLowerCase()) ||
    j.organization.toLowerCase().includes(keyword.toLowerCase())
  );
  if (tracked === 'true') jobs = jobs.filter(j => !!appMap[j.id]);

  // Merge application status into job data
  const enriched = jobs.map(j => ({
    ...j,
    application: appMap[j.id] || null,
  }));

  res.json({
    jobs: enriched,
    total: enriched.length,
    lastUpdated: storage.getLastUpdated(),
  });
});

// GET a single job
app.get('/api/jobs/:id', (req, res) => {
  const jobs = storage.getJobs();
  const job = jobs.find(j => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const app = storage.getApplication(job.id);
  res.json({ ...job, application: app || null });
});

// GET all applications / tracker
app.get('/api/tracker', (req, res) => {
  const apps = storage.getApplications();
  const jobs = storage.getJobs();

  const enriched = apps.map(app => {
    const job = jobs.find(j => j.id === app.jobId);
    return { ...app, job: job || null };
  });

  res.json({ applications: enriched });
});

// POST update/create application tracking
app.post('/api/tracker/:jobId', (req, res) => {
  const { jobId } = req.params;
  const { status, notes } = req.body;

  const validStatuses = STATUS_OPTIONS.map(s => s.value);
  if (status && !validStatuses.includes(status)) {
    return res.status(400).json({ error: `Invalid status. Valid: ${validStatuses.join(', ')}` });
  }

  const updates = {};
  if (status) {
    updates.status = status;
    if (status === 'applied') updates.appliedAt = new Date().toISOString();
  }
  if (notes !== undefined) updates.notes = notes;

  const app = storage.upsertApplication(jobId, updates);
  res.json({ success: true, application: app });
});

// DELETE application tracking
app.delete('/api/tracker/:jobId', (req, res) => {
  storage.deleteApplication(req.params.jobId);
  res.json({ success: true });
});

// POST trigger a search
app.post('/api/search', async (req, res) => {
  // Kick off async — stream progress via SSE or just return when done
  try {
    const result = await runFullSearch({
      onProgress: (msg) => console.log('[search]', msg),
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET search status
app.get('/api/stats', (req, res) => {
  const jobs = storage.getJobs();
  const apps = storage.getApplications();

  const bySrc = {};
  const byLoc = {};
  jobs.forEach(j => {
    bySrc[j.source] = (bySrc[j.source] || 0) + 1;
    byLoc[j.locationCategory] = (byLoc[j.locationCategory] || 0) + 1;
  });

  const byStatus = {};
  STATUS_OPTIONS.forEach(s => byStatus[s.value] = 0);
  apps.forEach(a => byStatus[a.status] = (byStatus[a.status] || 0) + 1);

  res.json({
    totalJobs: jobs.length,
    lastUpdated: storage.getLastUpdated(),
    bySource: bySrc,
    byLocation: byLoc,
    totalApplications: apps.length,
    byStatus,
    statusOptions: STATUS_OPTIONS,
  });
});

// GET manual links
app.get('/api/links', (req, res) => {
  res.json({ links: getNeoGovManualLinks() });
});

// GET scheduled search config
app.get('/api/schedule', (req, res) => {
  res.json({ scheduled: storage.getScheduledSearch() });
});

// POST save schedule config
app.post('/api/schedule', (req, res) => {
  const { frequency } = req.body; // 'daily' | 'weekly' | 'off'
  storage.saveScheduledSearch({ frequency });

  // Clear existing cron if any
  if (global._cronJob) {
    global._cronJob.stop();
    global._cronJob = null;
  }

  if (frequency === 'daily') {
    global._cronJob = cron.schedule('0 8 * * *', () => {
      console.log('[cron] Running daily search...');
      runFullSearch({ onProgress: msg => console.log('[cron]', msg) });
    });
    console.log('[cron] Daily search scheduled at 8:00 AM');
  } else if (frequency === 'weekly') {
    global._cronJob = cron.schedule('0 8 * * 1', () => {
      console.log('[cron] Running weekly search...');
      runFullSearch({ onProgress: msg => console.log('[cron]', msg) });
    });
    console.log('[cron] Weekly search scheduled for Mondays at 8:00 AM');
  }

  res.json({ success: true, frequency });
});

// Catch-all: serve UI
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../ui/index.html'));
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🚀 anan-job server running at http://localhost:${PORT}`);
  console.log(`   Job Board:  http://localhost:${PORT}`);
  console.log(`   Tracker:    http://localhost:${PORT}/tracker`);
  console.log(`\n   Press Ctrl+C to stop\n`);
});
