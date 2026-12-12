/**
 * gitSync.js — Git pull/push around searches so shared data stays in sync
 */
const { execSync, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '../../');
const SYNC_FILE = path.join(ROOT, 'data', 'sync-log.json');

function run(cmd, opts = {}) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf-8', stdio: 'pipe', ...opts }).trim();
}

function runSafe(cmd) {
  try { return { ok: true, out: run(cmd) }; }
  catch (e) { return { ok: false, out: e.stderr || e.message || '' }; }
}

// ── Identity ──────────────────────────────────────────────────────────────────

function getGitUser() {
  try {
    const name  = run('git config user.name');
    const email = run('git config user.email');
    return { name, email };
  } catch {
    return { name: 'Unknown', email: '' };
  }
}

// ── Sync Log ──────────────────────────────────────────────────────────────────

function readSyncLog() {
  try { return JSON.parse(fs.readFileSync(SYNC_FILE, 'utf-8')); }
  catch { return { pulls: [], pushes: [] }; }
}

function writeSyncLog(log) {
  fs.writeFileSync(SYNC_FILE, JSON.stringify(log, null, 2));
}

function logPull(result) {
  const log = readSyncLog();
  log.pulls.unshift({ ...result, at: new Date().toISOString() });
  log.pulls = log.pulls.slice(0, 20);
  writeSyncLog(log);
}

function logPush(result) {
  const log = readSyncLog();
  log.pushes.unshift({ ...result, at: new Date().toISOString() });
  log.pushes = log.pushes.slice(0, 20);
  writeSyncLog(log);
}

// ── Pull ──────────────────────────────────────────────────────────────────────

/**
 * Pull latest from GitHub before searching.
 * Returns { ok, message, wasUpdated }
 */
function pullLatest() {
  console.log('[git] Pulling latest data from GitHub...');

  // Stash any accidental local changes to data/ first
  runSafe('git stash --include-untracked --quiet');

  const result = runSafe('git pull --ff-only origin main');

  // Pop stash back if we had one
  runSafe('git stash pop --quiet');

  const wasUpdated = result.ok && !result.out.includes('Already up to date');
  const message = result.ok
    ? (wasUpdated ? `✅ Pulled updates: ${result.out.split('\n')[0]}` : '✅ Already up to date')
    : `⚠️  Pull failed (continuing anyway): ${result.out.split('\n')[0]}`;

  console.log('[git]', message);

  const entry = {
    ok: result.ok,
    wasUpdated,
    message,
    user: getGitUser(),
  };
  logPull(entry);
  return entry;
}

// ── Push ──────────────────────────────────────────────────────────────────────

/**
 * Commit data files and push after a search completes.
 * @param {{ added: number, total: number }} searchResult
 * Returns { ok, message, skipped }
 */
function pushResults(searchResult) {
  const user = getGitUser();
  console.log('[git] Pushing updated data to GitHub...');

  // Check if there's anything to commit
  const status = runSafe('git status --porcelain data/');
  if (!status.out.trim()) {
    const msg = 'ℹ️  No data changes to push (no new jobs found)';
    console.log('[git]', msg);
    const entry = { ok: true, skipped: true, message: msg, user };
    logPush(entry);
    return entry;
  }

  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const commitMsg =
    `data: search by ${user.name} on ${timestamp}\n\n` +
    `${searchResult.added} new jobs added (${searchResult.total} found total)\n\n` +
    `Co-Authored-By: Claude Code <noreply@anthropic.com>`;

  const add    = runSafe('git add data/');
  const commit = runSafe(`git commit -m "${commitMsg.replace(/"/g, '\\"')}"`);
  const push   = runSafe('git push origin main');

  const ok = add.ok && commit.ok && push.ok;
  const message = ok
    ? `✅ Pushed: ${searchResult.added} new jobs by ${user.name}`
    : `❌ Push failed: ${(!add.ok ? add.out : !commit.ok ? commit.out : push.out).split('\n')[0]}`;

  console.log('[git]', message);

  const entry = { ok, skipped: false, message, user, searchResult };
  logPush(entry);
  return entry;
}

// ── Status ────────────────────────────────────────────────────────────────────

function getSyncStatus() {
  const log = readSyncLog();
  return {
    lastPull: log.pulls[0] || null,
    lastPush: log.pushes[0] || null,
    currentUser: getGitUser(),
    recentPulls: log.pulls.slice(0, 5),
    recentPushes: log.pushes.slice(0, 5),
  };
}

module.exports = { pullLatest, pushResults, getSyncStatus, getGitUser };
