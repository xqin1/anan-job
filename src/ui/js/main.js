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
  } catch (err) {
    showToast('❌ Search failed: ' + err.message, 'error', 5000);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🔍 Search Now';
    }
  }
}
