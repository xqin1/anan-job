# 🎯 Anan Job — Personal Job Hunting Assistant

A local job-hunting assistant for Xian Qin. Searches federal, state/local, and private sector jobs, tracks your applications, and provides a clean web UI.

---

## 🚀 Quick Start

### 1. Set up API keys

Copy `.env.example` to `.env` and fill in your keys:

```bash
cp .env.example .env
```

Edit `.env`:
```
USAJOBS_API_KEY=your_key_here
USAJOBS_USER_AGENT=your_email@example.com
RAPIDAPI_KEY=your_rapidapi_key_here
```

**Get your keys:**
- **USAJobs**: Register free at https://developer.usajobs.gov/
- **RapidAPI / JSearch**: Free account at https://rapidapi.com/, subscribe to JSearch free tier

### 2. Install dependencies

```bash
npm install
```

### 3. Start the web UI

```bash
npm start
```

Then open **http://localhost:3000** in your browser.

---

## 🖥️ Web UI

| Page | URL | Description |
|------|-----|-------------|
| Job Board | http://localhost:3000 | Browse all jobs, filter, open details, track status |
| Tracker | http://localhost:3000/tracker | View & manage your application statuses |
| Gov Links | http://localhost:3000/links | Direct links to state/local job boards |

---

## ⌨️ CLI Commands

```bash
# Search all job sources
node src/cli/index.js search

# List all jobs (with optional filters)
node src/cli/index.js list
node src/cli/index.js list --source usajobs
node src/cli/index.js list --location seattle
node src/cli/index.js list --keyword "data analyst"
node src/cli/index.js list --new

# View job details
node src/cli/index.js show 3

# Track an application
node src/cli/index.js track 3 --status applied
node src/cli/index.js track 3 --notes "Applied via USAJobs, referenced John as contact"

# View all tracked applications
node src/cli/index.js tracker

# View statistics
node src/cli/index.js stats

# Show state/local job board links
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

All data is stored locally in `/data/`:

| File | Contents |
|------|----------|
| `data/jobs.json` | All fetched job listings |
| `data/tracker.json` | Your application tracking records |
| `data/searches.json` | Search history and schedule config |

---

## 🔄 Scheduled Searches

Via the web UI (Settings coming in Phase 4), or by calling the API:

```bash
# Daily at 8:00 AM
curl -X POST http://localhost:3000/api/schedule -H "Content-Type: application/json" -d '{"frequency":"daily"}'

# Weekly on Mondays at 8:00 AM
curl -X POST http://localhost:3000/api/schedule -H "Content-Type: application/json" -d '{"frequency":"weekly"}'
```

---

## 🗺️ Roadmap

- [x] Phase 1 — Foundation, USAJobs API, file storage, CLI, basic UI
- [x] Phase 2 — JSearch (private sector), NeoGov (state/local), filters, deduplication
- [ ] Phase 3 — Resume parsing, keyword matching (LLM optional)
- [ ] Phase 4 — Scheduled search UI, enhanced tracker dashboard
