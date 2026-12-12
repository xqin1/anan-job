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
const { estimateCalls } = require('../api/jsearch');
const { getStatusInfo, STATUS_OPTIONS } = require('../utils/helpers');
const { getSyncStatus, pullLatest } = require('../utils/gitSync');
const config = require('../../config.json');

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

  // Sort: Seattle → Remote → DC metro → Other, then newest first within each bucket
  const LOCATION_PRIORITY = { seattle: 0, remote: 1, 'dc-metro': 2, other: 3 };
  jobs.sort((a, b) => {
    const pa = LOCATION_PRIORITY[a.locationCategory] ?? 3;
    const pb = LOCATION_PRIORITY[b.locationCategory] ?? 3;
    if (pa !== pb) return pa - pb;
    return new Date(b.postedDate || 0) - new Date(a.postedDate || 0);
  });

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

// POST trigger a search (pull → search → push)
app.post('/api/search', async (req, res) => {
  try {
    const result = await runFullSearch({
      onProgress: (msg) => console.log('[search]', msg),
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET sync status (who last pulled/pushed, current user)
app.get('/api/sync-status', (req, res) => {
  res.json(getSyncStatus());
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

// GET API usage stats
app.get('/api/usage', (req, res) => {
  const data = storage.getApiUsage();
  const js   = data.jsearch;
  const estimated = estimateCalls();
  const remaining = Math.max(0, js.monthlyLimit - js.callsThisMonth);
  const pct = Math.round((js.callsThisMonth / js.monthlyLimit) * 100);

  // Warn levels: green < 60%, yellow 60-85%, red > 85%
  const level = pct >= 85 ? 'danger' : pct >= 60 ? 'warning' : 'ok';

  // Rough projection: how many more full searches can we afford?
  const searchesLeft = estimated > 0 ? Math.floor(remaining / estimated) : '∞';

  res.json({
    jsearch: {
      used:         js.callsThisMonth,
      limit:        js.monthlyLimit,
      remaining,
      pct,
      level,          // 'ok' | 'warning' | 'danger'
      estimated,      // calls per search
      searchesLeft,   // estimated searches remaining this month
      month:          new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
      history:        js.history.slice(0, 10),
    },
  });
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

app.listen(PORT, async () => {
  console.log(`\n🚀 anan-job server running at http://localhost:${PORT}`);
  console.log(`   Job Board:  http://localhost:${PORT}`);
  console.log(`   Tracker:    http://localhost:${PORT}/tracker`);
  console.log(`\n   Searching for: ${config.search.fields.join(', ')}`);
  console.log(`   Locations: Seattle area, DC metro, Remote\n`);

  // ── Auto-search on startup if data is stale ──────────────────────────────
  if (config.search.autoSearchOnStartup) {
    const lastUpdated = storage.getLastUpdated();
    const jobCount = storage.getJobs().length;
    const thresholdHours = config.search.autoSearchIfOlderThanHours || 12;
    const isStale = !lastUpdated ||
      jobCount === 0 ||
      (Date.now() - new Date(lastUpdated).getTime()) > thresholdHours * 60 * 60 * 1000;

    if (isStale) {
      console.log(`   ⏳ Data is stale — pulling latest then searching...\n`);
      runFullSearch({ onProgress: msg => console.log('  ', msg) })
        .then(r => console.log(`\n   ✅ Auto-search done: ${r.added} new jobs added. ${r.push?.message || ''}\n`))
        .catch(err => console.error('   ❌ Auto-search error:', err.message));
    } else {
      // Even when data is fresh, pull so the local data file is up to date
      console.log(`   ✅ Job data is fresh — pulling latest from GitHub anyway...`);
      pullLatest();
      console.log(`      (Last updated: ${new Date(lastUpdated).toLocaleString()})\n`);
    }
  }

  // ── Schedule recurring search ────────────────────────────────────────────
  const schedule = config.search.schedule;
  if (schedule === 'daily') {
    cron.schedule('0 8 * * *', () => {
      console.log('[cron] Running daily search...');
      runFullSearch({ onProgress: msg => console.log('[cron]', msg) });
    });
    console.log('   📅 Daily auto-search scheduled at 8:00 AM\n');
  } else if (schedule === 'weekly') {
    cron.schedule('0 8 * * 1', () => {
      console.log('[cron] Running weekly search...');
      runFullSearch({ onProgress: msg => console.log('[cron]', msg) });
    });
    console.log('   📅 Weekly auto-search scheduled for Mondays at 8:00 AM\n');
  }

  console.log('   Press Ctrl+C to stop\n');
});
