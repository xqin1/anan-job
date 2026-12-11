/**
 * tracker.js — Application Tracker page logic
 */

const STATUS_COLORS = {
  saved:     '#6b7280',
  applied:   '#3b82f6',
  interview: '#f59e0b',
  offer:     '#10b981',
  rejected:  '#ef4444',
  withdrawn: '#8b5cf6',
};

let _notesJobId = null;
let allApps = [];

async function loadTracker() {
  const statusFilter = document.getElementById('filterStatus')?.value || '';

  try {
    const data = await apiFetch('/api/tracker');
    allApps = data.applications || [];

    let apps = allApps;
    if (statusFilter) apps = apps.filter(a => a.status === statusFilter);

    renderSummary(allApps);
    renderTable(apps);
  } catch (err) {
    console.error(err);
    showToast('Error loading tracker', 'error');
  }
}

function renderSummary(apps) {
  const summary = document.getElementById('trackerSummary');
  const counts = {};
  Object.keys(STATUS_COLORS).forEach(s => counts[s] = 0);
  apps.forEach(a => counts[a.status] = (counts[a.status] || 0) + 1);

  const labels = { saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn' };

  summary.innerHTML = `
    <div class="tracker-stat">
      <span class="num" style="color:var(--accent2)">${apps.length}</span>
      <span class="label">Total</span>
    </div>
    ${Object.entries(labels).map(([key, label]) => `
      <div class="tracker-stat">
        <span class="num" style="color:${STATUS_COLORS[key]}">${counts[key]}</span>
        <span class="label">${label}</span>
      </div>
    `).join('')}
  `;
}

function renderTable(apps) {
  const tbody = document.getElementById('trackerBody');
  const empty = document.getElementById('emptyState');

  if (apps.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  tbody.innerHTML = apps.map(app => {
    const job = app.job;
    const color = STATUS_COLORS[app.status] || '#6b7280';

    return `
      <tr>
        <td>
          <div style="font-weight:600">${escapeHtml(job?.title || '(Job removed)')}</div>
          ${job?.applyUrl ? `<a href="${job.applyUrl}" target="_blank" style="font-size:11px;color:var(--accent2)">View Posting ↗</a>` : ''}
        </td>
        <td>${escapeHtml(job?.organization || '—')}</td>
        <td>${job ? sourceBadge(job.source) : '—'}</td>
        <td>${job ? `${locationIcon(job.locationCategory)} ${escapeHtml(job.location)}` : '—'}</td>
        <td>
          <select class="status-select" style="font-size:12px;padding:4px 8px"
            onchange="updateStatus('${app.jobId}', this.value)">
            ${['saved','applied','interview','offer','rejected','withdrawn'].map(s =>
              `<option value="${s}" ${app.status===s?'selected':''}>${s.charAt(0).toUpperCase()+s.slice(1)}</option>`
            ).join('')}
          </select>
        </td>
        <td>${formatDate(app.appliedAt)}</td>
        <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text2)">
          ${escapeHtml(app.notes) || '—'}
        </td>
        <td>
          <div style="display:flex;gap:6px">
            <button class="btn btn-ghost btn-sm"
              onclick="openNotesModal('${app.jobId}', '${escapeHtml(job?.title||'')}', '${escapeHtml(app.notes||'')}')">
              ✏️ Notes
            </button>
            <button class="btn btn-danger btn-sm" onclick="removeApp('${app.jobId}')">
              ✕
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

async function updateStatus(jobId, status) {
  try {
    await apiFetch(`/api/tracker/${encodeURIComponent(jobId)}`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    showToast(`✅ Status updated to "${status}"`, 'success');
    loadTracker();
  } catch {
    showToast('❌ Failed to update status', 'error');
  }
}

async function removeApp(jobId) {
  if (!confirm('Remove this application from tracker?')) return;
  try {
    await apiFetch(`/api/tracker/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
    showToast('Removed from tracker', 'info');
    loadTracker();
  } catch {
    showToast('❌ Failed to remove', 'error');
  }
}

// ── Notes Modal ───────────────────────────────────────────────────────────────
function openNotesModal(jobId, title, currentNotes) {
  _notesJobId = jobId;
  document.getElementById('notesJobTitle').textContent = title;
  document.getElementById('notesInput').value = currentNotes || '';
  document.getElementById('notesModalOverlay').classList.add('open');
}

function closeNotesModal(e) {
  if (e && e.target !== document.getElementById('notesModalOverlay')) return;
  document.getElementById('notesModalOverlay').classList.remove('open');
}

async function saveNotes() {
  const notes = document.getElementById('notesInput').value;
  try {
    await apiFetch(`/api/tracker/${encodeURIComponent(_notesJobId)}`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
    showToast('✅ Notes saved', 'success');
    closeNotesModal();
    loadTracker();
  } catch {
    showToast('❌ Failed to save notes', 'error');
  }
}

// ── Init ──────────────────────────────────────────────────────────────────────
loadTracker();
