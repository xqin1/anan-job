/**
 * main.js — Shared UI utilities
 */

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(message, type = 'info', duration = 3000) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  setTimeout(() => {
    toast.className = 'toast';
  }, duration);
}

// ── Date Formatting ───────────────────────────────────────────────────────────
function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric'
    });
  } catch { return dateStr; }
}

// ── Salary Formatting ─────────────────────────────────────────────────────────
function formatSalary(salary) {
  if (!salary) return 'Not listed';
  if (typeof salary === 'string') return salary;
  if (salary.min && salary.max) {
    return `$${Number(salary.min).toLocaleString()} – $${Number(salary.max).toLocaleString()}`;
  }
  if (salary.min) return `From $${Number(salary.min).toLocaleString()}`;
  return 'Not listed';
}

// ── Source Badge ──────────────────────────────────────────────────────────────
function sourceBadge(source) {
  const labels = { usajobs: 'Federal', jsearch: 'Private', neogov: 'State/Local' };
  return `<span class="job-source-badge source-${source}">${labels[source] || source}</span>`;
}

// ── Status Pill ───────────────────────────────────────────────────────────────
function statusPill(status) {
  if (!status) return '';
  return `<span class="status-pill status-${status}">${status}</span>`;
}

// ── Location Icon ─────────────────────────────────────────────────────────────
function locationIcon(cat) {
  const icons = { seattle: '🌲', 'dc-metro': '🏛️', remote: '🌐', other: '📍' };
  return icons[cat] || '📍';
}

// ── API helpers ───────────────────────────────────────────────────────────────
async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

// ── Git Sync Status Bar ───────────────────────────────────────────────────────
async function loadSyncBar() {
  const bar = document.getElementById('syncBar');
  if (!bar) return;

  try {
    const data = await apiFetch('/api/sync-status');

    // Current user
    const userEl = document.getElementById('syncUser');
    if (userEl) {
      userEl.innerHTML = `👤 <span>${data.currentUser.name || 'Unknown'}</span>`;
      userEl.title = `Git user: ${data.currentUser.name} <${data.currentUser.email}>`;
    }

    // Last pull
    const pullEl = document.getElementById('syncLastPull');
    if (pullEl && data.lastPull) {
      const ago = timeAgo(data.lastPull.at);
      const cls = data.lastPull.ok ? 'sync-ok' : 'sync-warn';
      const updated = data.lastPull.wasUpdated ? ' (updated)' : '';
      pullEl.innerHTML = `⬇️ <span class="${cls}">Pulled ${ago}${updated} by ${data.lastPull.user?.name || '?'}</span>`;
      pullEl.title = data.lastPull.message;
    } else if (pullEl) {
      pullEl.innerHTML = `⬇️ <span>Never pulled</span>`;
    }

    // Last push
    const pushEl = document.getElementById('syncLastPush');
    if (pushEl && data.lastPush) {
      const ago = timeAgo(data.lastPush.at);
      const cls = data.lastPush.ok ? 'sync-ok' : 'sync-err';
      const skipped = data.lastPush.skipped ? ' (no changes)' : '';
      pushEl.innerHTML = `⬆️ <span class="${cls}">Pushed ${ago}${skipped} by ${data.lastPush.user?.name || '?'}</span>`;
      pushEl.title = data.lastPush.message;
    } else if (pushEl) {
      pushEl.innerHTML = `⬆️ <span>Never pushed</span>`;
    }

  } catch {
    // Non-critical
  }
}

function timeAgo(isoString) {
  if (!isoString) return '—';
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)   return 'just now';
  if (mins < 60)  return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)   return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ── API Usage Banner ──────────────────────────────────────────────────────────
async function loadUsageBanner() {
  const banner = document.getElementById('usageBanner');
  if (!banner) return;

  try {
    const data = await apiFetch('/api/usage');
    const js = data.jsearch;

    // Always show the banner
    banner.style.display = 'block';
    banner.className = `usage-banner ${js.level === 'ok' ? '' : js.level}`;

    document.getElementById('usageNumbers').textContent =
      `${js.used} / ${js.limit} calls used this month (${js.pct}%)`;

    document.getElementById('usageSearchesLeft').textContent =
      js.searchesLeft === '∞'
        ? '∞ searches left'
        : `~${js.searchesLeft} full search${js.searchesLeft !== 1 ? 'es' : ''} left`;

    const fill = document.getElementById('usageBarFill');
    fill.style.width = `${Math.min(js.pct, 100)}%`;
    fill.className = `usage-bar-fill ${js.level === 'ok' ? '' : js.level}`;

    const warn = document.getElementById('usageWarning');
    if (js.level === 'warning') {
      warn.style.display = 'block';
      warn.textContent = `⚠️ Over 60% of monthly API quota used. Each search costs ~${js.estimated} calls.`;
    } else if (js.level === 'danger') {
      warn.style.display = 'block';
      warn.textContent = `🚨 Over 85% used! Only ~${js.searchesLeft} search${js.searchesLeft !== 1 ? 'es' : ''} left this month. JSearch will auto-skip if budget runs out.`;
    } else {
      warn.style.display = 'none';
    }

  } catch {
    // Non-critical — just hide
    if (banner) banner.style.display = 'none';
  }
}

// ── Trigger Search ────────────────────────────────────────────────────────────
async function triggerSearch() {
  const btn = document.getElementById('searchBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Searching...';
  }
  showToast('🔍 Search started — this may take a minute...', 'info', 8000);

  try {
    const result = await apiFetch('/api/search', { method: 'POST' });
    showToast(`✅ Done! ${result.added} new jobs added.`, 'success', 5000);
    // Reload data
    if (typeof loadJobs === 'function') loadJobs();
    if (typeof loadStats === 'function') loadStats();
    loadUsageBanner();
    loadSyncBar();
  } catch (err) {
    showToast('❌ Search failed: ' + err.message, 'error', 5000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🔍 Search Now';
    }
  }
}
