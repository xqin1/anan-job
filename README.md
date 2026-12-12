# 🎯 Anan Job — Personal Job Hunting Assistant

A local job-hunting assistant for Xian Qin. Automatically searches federal, private sector, and state/local government jobs, tracks applications, and provides a clean web UI with direct apply links.

---

## 🚀 Quick Start

> **API keys are already included** — this is a private repo shared between Xiaoming and Xian. No setup needed beyond the steps below.

```bash
git clone https://github.com/xqin1/anan-job.git
cd anan-job
npm install
npm start
```

Then open **http://localhost:3000** in your browser.

---

## 🔄 How Auto-Search Works

The app manages job data automatically — no manual searching required.

| Situation | What happens on `npm start` |
|---|---|
| Data is **fresh** (< 12 hours old) | Pulls latest from GitHub, opens UI immediately |
| Data is **stale** (> 12 hours old) | Pulls from GitHub → searches all sources → pushes results back |
| Job count is **zero** | Always triggers a fresh search regardless of timestamp |

After every search, results are automatically committed and pushed to GitHub so the other person always gets the latest data on their next `npm start`.

**The golden rule: just run `npm start` — it handles everything.**

---

## 🤝 Two-User Workflow (Xiaoming & Xian)

This app is shared between two users. Here's how to stay in sync:

1. **Always `npm start` before browsing** — it pulls the latest job data from GitHub first
2. **After a search runs**, results are auto-pushed to GitHub
3. **Never run searches back-to-back** — JSearch has a 200 calls/month free limit; the app tracks usage and warns you when it's running low
4. **Application tracking** (Saved / Applied / Interview etc.) is also synced via GitHub

---

## 📡 Job Sources

| Source | Coverage | Limit |
|--------|----------|-------|
| **USAJobs** | All federal government jobs | No hard limit |
| **JSearch** (via RapidAPI) | Private sector — aggregates Indeed, LinkedIn, Glassdoor | 200 calls/month (free tier) |
| **State/Local Gov** | No public API — browse manually via Gov Links page | — |

### JSearch API Usage
The UI shows a usage bar at the top of the Job Board. Each full search costs ~24 calls.

| Colour | Meaning |
|--------|---------|
| 🟢 Green | Under 60% used — all good |
| 🟡 Yellow | 60–85% used — be mindful |
| 🔴 Red | Over 85% used — only a couple searches left this month |

---

## 🖥️ Web UI

| Page | URL | Description |
|------|-----|-------------|
| Job Board | http://localhost:3000 | Browse all jobs, filter by source/location/keyword, apply links |
| Tracker | http://localhost:3000/tracker | Manage application statuses and notes |
| Gov Links | http://localhost:3000/links | Direct links to WA, Seattle, King County, DC, MD, VA job boards |

---

## ⌨️ CLI Commands

```bash
# Search all job sources manually
node src/cli/index.js search

# List all jobs (with optional filters)
node src/cli/index.js list
node src/cli/index.js list --source usajobs
node src/cli/index.js list --source jsearch
node src/cli/index.js list --location seattle
node src/cli/index.js list --location dc-metro
node src/cli/index.js list --location remote
node src/cli/index.js list --keyword "data analyst"
node src/cli/index.js list --new               # only untracked jobs

# View job details
node src/cli/index.js show 3

# Track an application
node src/cli/index.js track 3 --status applied
node src/cli/index.js track 3 --notes "Applied via USAJobs, ref: John Smith"

# View all tracked applications
node src/cli/index.js tracker

# View statistics
node src/cli/index.js stats

# Show state/local government job board links
node src/cli/index.js links
```

---

## 📊 Application Statuses

| Status | Meaning |
|--------|---------|
| `saved` | Bookmarked, not yet applied |
| `applied` | Application submitted |
| `interview` | Interview scheduled or completed |
| `offer` | Offer received |
| `rejected` | Not selected |
| `withdrawn` | You withdrew the application |

---

## 📁 Data Files

All data lives in `/data/` and is synced via GitHub:

| File | Contents |
|------|----------|
| `data/jobs.json` | All fetched job listings |
| `data/tracker.json` | Application tracking records |
| `data/searches.json` | Search history |
| `data/api-usage.json` | JSearch API call tracking (monthly, auto-resets) |
| `data/sync-log.json` | Git pull/push history |

---

## ⚙️ Configuration

Job fields and location preferences are in `config.json`:

```json
{
  "search": {
    "fields": ["data analyst", "software developer", "business analyst", ...],
    "autoSearchOnStartup": true,
    "autoSearchIfOlderThanHours": 12,
    "schedule": "daily"
  },
  "profile": {
    "locations": {
      "primary": ["Seattle, WA", "Bellevue, WA", "Redmond, WA"],
      "secondary": ["Washington, DC", "Arlington, VA", "Bethesda, MD"],
      "remote": true
    }
  }
}
```

Jobs are sorted: **Seattle area → Remote → DC metro → Other**.

---

## 🗺️ Roadmap

- [x] Phase 1 — Foundation, USAJobs API, file storage, CLI, basic UI
- [x] Phase 2 — JSearch (private sector), filters, location sorting, deduplication
- [x] Phase 2 — Git sync workflow (auto pull/push, shared data via GitHub)
- [x] Phase 2 — JSearch API usage tracking and UI warning bar
- [ ] Phase 3 — Resume parsing, keyword matching (LLM optional)
- [ ] Phase 4 — Scheduled search UI, enhanced tracker dashboard
