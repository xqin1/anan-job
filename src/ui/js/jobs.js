/**
 * jobs.js — Job Board page logic
 */

let allJobs = [];
let currentJobId = null;

// ── Load & Render ─────────────────────────────────────────────────────────────
async function loadJobs() {
  try {
    const data = await apiFetch('/api/jobs');
    allJobs = data.jobs || [];
    renderJobs(allJobs);
  } catch (err) {
    document.getElementById('resultsInfo').textContent = 'Error loading jobs.';
    console.error(err);
  }
}

async function loadStats() {
  try {
    const data = await apiFetch('/api/stats');
    document.getElementById('statTotal').textContent   = data.totalJobs;
    document.getElementById('statFederal').textContent = data.bySource?.usajobs  || 0;
    document.getElementById('statPrivate').textContent = data.bySource?.jsearch   || 0;
    document.getElementById('statGovt').textContent    = data.bySource?.neogov    || 0;
    document.getElementById('statApps').textContent    = data.byStatus?.applied   || 0;
    document.getElementById('statUpdated').textContent = data.lastUpdated
      ? `Last search: ${formatDate(data.lastUpdated)}`
      : 'Last search: never';
  } catch {}
}

function renderJobs(jobs) {
  const grid = document.getElementById('jobGrid');
  const empty = document.getElementById('emptyState');
  const info = document.getElementById('resultsInfo');

  if (jobs.length === 0) {
    grid.innerHTML = '';
    empty.style.display = 'block';
    info.textContent = 'No jobs match your filters.';
    return;
  }

  empty.style.display = 'none';
  info.textContent = `Showing ${jobs.length} job${jobs.length !== 1 ? 's' : ''}`;

  grid.innerHTML = jobs.map(job => `
    <div class="job-card">
      <div class="job-card-header">
        <div class="job-title" onclick="openJob('${job.id}')" style="cursor:pointer">${escapeHtml(job.title)}</div>
        ${sourceBadge(job.source)}
      </div>
      <div class="job-org">🏢 ${escapeHtml(job.organization)}</div>
      <div class="job-meta">
        <span class="job-meta-item">${locationIcon(job.locationCategory)} ${escapeHtml(job.location)}</span>
        ${job.remote ? '<span class="job-meta-item">🌐 Remote</span>' : ''}
        <span class="job-meta-item">📅 ${formatDate(job.postedDate)}</span>
        ${job.salary ? `<span class="job-meta-item">💰 ${formatSalary(job.salary)}</span>` : ''}
        ${job.closingDate ? `<span class="job-meta-item" style="color:var(--warning)">⏰ Closes ${formatDate(job.closingDate)}</span>` : ''}
      </div>
      <div class="job-card-footer">
        <div style="display:flex;gap:8px;align-items:center">
          ${job.applyUrl
            ? `<a href="${job.applyUrl}" target="_blank" class="btn btn-primary btn-sm" onclick="event.stopPropagation()">🚀 Apply</a>`
            : ''}
          <button class="btn btn-ghost btn-sm" onclick="openJob('${job.id}')">Details</button>
        </div>
        <select class="status-select-inline" onchange="quickUpdateStatus('${job.id}', this.value)" onclick="event.stopPropagation()">
          <option value="">${job.application ? '✓ ' + job.application.status : '— track —'}</option>
          <option value="saved">⭐ Saved</option>
          <option value="applied">📨 Applied</option>
          <option value="interview">🤝 Interview</option>
          <option value="offer">🎉 Offer</option>
          <option value="rejected">❌ Rejected</option>
        </select>
      </div>
    </div>
  `).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Filters ───────────────────────────────────────────────────────────────────
function applyFilters() {
  const keyword  = document.getElementById('filterKeyword').value.toLowerCase();
  const source   = document.getElementById('filterSource').value;
  const location = document.getElementById('filterLocation').value;
  const statusF  = document.getElementById('filterStatus').value;

  let filtered = allJobs;

  if (keyword)  filtered = filtered.filter(j =>
    j.title.toLowerCase().includes(keyword) ||
    j.organization.toLowerCase().includes(keyword)
  );
  if (source)   filtered = filtered.filter(j => j.source === source);
  if (location) filtered = filtered.filter(j => j.locationCategory === location);

  if (statusF === 'untracked') {
    filtered = filtered.filter(j => !j.application);
  } else if (statusF) {
    filtered = filtered.filter(j => j.application?.status === statusF);
  }

  renderJobs(filtered);
}

function clearFilters() {
  document.getElementById('filterKeyword').value  = '';
  document.getElementById('filterSource').value   = '';
  document.getElementById('filterLocation').value = '';
  document.getElementById('filterStatus').value   = '';
  renderJobs(allJobs);
}

// ── Job Detail Modal ──────────────────────────────────────────────────────────
async function openJob(jobId) {
  currentJobId = jobId;
  document.getElementById('modalOverlay').classList.add('open');

  try {
    const job = await apiFetch(`/api/jobs/${encodeURIComponent(jobId)}`);
    renderModal(job);
  } catch (err) {
    document.getElementById('modalContent').innerHTML = `<p style="color:var(--danger)">Failed to load job: ${err.message}</p>`;
  }
}

function renderModal(job) {
  const app = job.application;
  const content = document.getElementById('modalContent');

  content.innerHTML = `
    <div style="margin-bottom:4px">${sourceBadge(job.source)}</div>
    <div class="modal-title">${escapeHtml(job.title)}</div>
    <div class="modal-org">🏢 ${escapeHtml(job.organization)}</div>

    <div class="modal-meta-grid">
      <div class="modal-meta-item">
        <span class="modal-meta-label">Location</span>
        <span class="modal-meta-value">${locationIcon(job.locationCategory)} ${escapeHtml(job.location)}</span>
      </div>
      <div class="modal-meta-item">
        <span class="modal-meta-label">Remote</span>
        <span class="modal-meta-value">${job.remote ? '✅ Yes' : '❌ No'}</span>
      </div>
      <div class="modal-meta-item">
        <span class="modal-meta-label">Salary</span>
        <span class="modal-meta-value">💰 ${formatSalary(job.salary)}</span>
      </div>
      <div class="modal-meta-item">
        <span class="modal-meta-label">Job Type</span>
        <span class="modal-meta-value">${escapeHtml(job.jobType)}</span>
      </div>
      <div class="modal-meta-item">
        <span class="modal-meta-label">Posted</span>
        <span class="modal-meta-value">📅 ${formatDate(job.postedDate)}</span>
      </div>
      <div class="modal-meta-item">
        <span class="modal-meta-label">Closes</span>
        <span class="modal-meta-value" style="${job.closingDate ? 'color:var(--warning)' : ''}">
          ${formatDate(job.closingDate)}
        </span>
      </div>
    </div>

    ${job.description ? `
      <div style="margin-bottom:8px;font-size:12px;color:var(--text2);text-transform:uppercase;letter-spacing:0.5px">Description</div>
      <div class="modal-description">${escapeHtml(job.description)}</div>
    ` : ''}

    <div class="modal-actions">
      ${job.applyUrl ? `<a href="${job.applyUrl}" target="_blank" class="btn btn-primary">🚀 Apply Now ↗</a>` : ''}
      ${job.detailUrl && job.detailUrl !== job.applyUrl
        ? `<a href="${job.detailUrl}" target="_blank" class="btn btn-ghost">📄 View Posting ↗</a>`
        : ''}

      <select class="status-select" id="modalStatusSelect" onchange="updateJobStatus('${job.id}', this.value)">
        <option value="">— Track Status —</option>
        <option value="saved"     ${app?.status==='saved'     ? 'selected':''}>⭐ Saved</option>
        <option value="applied"   ${app?.status==='applied'   ? 'selected':''}>📨 Applied</option>
        <option value="interview" ${app?.status==='interview' ? 'selected':''}>🤝 Interview</option>
        <option value="offer"     ${app?.status==='offer'     ? 'selected':''}>🎉 Offer</option>
        <option value="rejected"  ${app?.status==='rejected'  ? 'selected':''}>❌ Rejected</option>
        <option value="withdrawn" ${app?.status==='withdrawn' ? 'selected':''}>🚪 Withdrawn</option>
      </select>
    </div>

    ${app ? `
      <div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border)">
        <div style="font-size:11px;color:var(--text2);margin-bottom:6px;text-transform:uppercase">Your Notes</div>
        <div style="display:flex;gap:8px;align-items:flex-start">
          <div style="flex:1;font-size:13px;color:var(--text2)">${escapeHtml(app.notes) || 'No notes yet.'}</div>
          <button class="btn btn-ghost btn-sm" onclick="openNotesModal('${job.id}', '${escapeHtml(job.title)}', '${escapeHtml(app.notes || '')}')">
            ✏️ Edit
          </button>
        </div>
      </div>
    ` : ''}
  `;
}

// Quick status update straight from the job card (no modal needed)
async function quickUpdateStatus(jobId, status) {
  if (!status) return;
  try {
    await apiFetch(`/api/tracker/${encodeURIComponent(jobId)}`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    showToast(`✅ Marked as "${status}"`, 'success');
    loadJobs(); // refresh cards
  } catch {
    showToast('❌ Failed to update status', 'error');
  }
}

async function updateJobStatus(jobId, status) {
  if (!status) return;
  try {
    await apiFetch(`/api/tracker/${encodeURIComponent(jobId)}`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    showToast(`✅ Status updated to "${status}"`, 'success');
    // Refresh job list in background
    loadJobs();
  } catch (err) {
    showToast('❌ Failed to update status', 'error');
  }
}

// Notes modal (reused on job detail modal)
let _notesJobId = null;
function openNotesModal(jobId, title, currentNotes) {
  _notesJobId = jobId;
  document.getElementById('notesJobTitle') && (document.getElementById('notesJobTitle').textContent = title);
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
    // Re-open job to refresh notes display
    openJob(_notesJobId);
    loadJobs();
  } catch {
    showToast('❌ Failed to save notes', 'error');
  }
}

function closeModal(e) {
  if (e && e.target !== document.getElementById('modalOverlay')) return;
  document.getElementById('modalOverlay').classList.remove('open');
  currentJobId = null;
}

// ── Notes modal wiring for job detail ────────────────────────────────────────
// Expose notesModalOverlay if it exists on this page
if (!document.getElementById('notesModalOverlay')) {
  // Inject a simple notes modal on the job board page
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="modal-overlay" id="notesModalOverlay" onclick="closeNotesModal(event)">
      <div class="modal modal-sm" id="notesModal">
        <button class="modal-close" onclick="closeNotesModal()">✕</button>
        <h3>Edit Notes</h3>
        <p id="notesJobTitle" class="modal-subtitle"></p>
        <textarea class="notes-textarea" id="notesInput" placeholder="Add notes..."></textarea>
        <div class="modal-actions">
          <button class="btn btn-ghost" onclick="closeNotesModal()">Cancel</button>
          <button class="btn btn-primary" onclick="saveNotes()">Save Notes</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(div.firstElementChild);
}

// ── Init ──────────────────────────────────────────────────────────────────────
loadJobs();
loadStats();
loadUsageBanner();
loadSyncBar();
