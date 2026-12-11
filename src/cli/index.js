#!/usr/bin/env node
/**
 * CLI entry point — anan-job command line interface
 */
require('dotenv').config();
const { Command } = require('commander');
const chalk = require('chalk');
const Table = require('cli-table3');
const ora = require('ora');

const storage = require('../utils/storage');
const { runFullSearch } = require('../api/index');
const { formatDate, formatSalary, getStatusInfo, STATUS_OPTIONS } = require('../utils/helpers');
const { getNeoGovManualLinks } = require('../api/neogov');

// Initialize storage on startup
storage.init();

const program = new Command();

program
  .name('anan-job')
  .description('Job hunting assistant for Xian Qin')
  .version('1.0.0');

// ── SEARCH ────────────────────────────────────────────────────────────────────

program
  .command('search')
  .description('Search all job sources and save results')
  .option('-f, --filter <keyword>', 'Filter results by keyword')
  .action(async (opts) => {
    const spinner = ora('Connecting to job sources...').start();

    try {
      const { added, total } = await runFullSearch({
        onProgress: (msg) => {
          spinner.text = msg;
        },
      });

      spinner.succeed(chalk.green(`Search complete! ${added} new jobs added (${total} total found)`));

      if (added > 0) {
        console.log(chalk.cyan('\nRun `anan-job list` to see all jobs, or start the UI with `npm start`'));
      }
    } catch (err) {
      spinner.fail(chalk.red('Search failed: ' + err.message));
    }
  });

// ── LIST ──────────────────────────────────────────────────────────────────────

program
  .command('list')
  .description('List saved jobs')
  .option('-s, --source <source>', 'Filter by source (usajobs, jsearch, neogov)')
  .option('-l, --location <location>', 'Filter by location category (seattle, dc-metro, remote, other)')
  .option('-k, --keyword <keyword>', 'Filter by keyword in title')
  .option('-n, --new', 'Show only jobs not yet tracked')
  .action((opts) => {
    let jobs = storage.getJobs();
    const applications = storage.getApplications();
    const trackedIds = new Set(applications.map(a => a.jobId));

    // Apply filters
    if (opts.source)   jobs = jobs.filter(j => j.source === opts.source);
    if (opts.location) jobs = jobs.filter(j => j.locationCategory === opts.location);
    if (opts.keyword)  jobs = jobs.filter(j => j.title.toLowerCase().includes(opts.keyword.toLowerCase()));
    if (opts.new)      jobs = jobs.filter(j => !trackedIds.has(j.id));

    if (jobs.length === 0) {
      console.log(chalk.yellow('No jobs found. Run `anan-job search` first.'));
      return;
    }

    const table = new Table({
      head: [
        chalk.bold('#'),
        chalk.bold('Title'),
        chalk.bold('Organization'),
        chalk.bold('Location'),
        chalk.bold('Source'),
        chalk.bold('Posted'),
        chalk.bold('Status'),
      ],
      colWidths: [4, 35, 25, 20, 10, 12, 12],
      wordWrap: true,
    });

    jobs.slice(0, 50).forEach((job, i) => {
      const app = applications.find(a => a.jobId === job.id);
      const status = app ? getStatusInfo(app.status) : null;

      table.push([
        i + 1,
        job.title,
        job.organization,
        job.location,
        job.source,
        formatDate(job.postedDate),
        status ? chalk.hex(status.color)(status.label) : chalk.gray('—'),
      ]);
    });

    console.log(table.toString());
    console.log(chalk.gray(`\nShowing ${Math.min(jobs.length, 50)} of ${jobs.length} jobs`));
    console.log(chalk.gray('Use `anan-job show <number>` to view details'));
  });

// ── SHOW ──────────────────────────────────────────────────────────────────────

program
  .command('show <number>')
  .description('Show details for a job by its list number')
  .action((number) => {
    const jobs = storage.getJobs();
    const idx = parseInt(number) - 1;

    if (isNaN(idx) || idx < 0 || idx >= jobs.length) {
      console.log(chalk.red(`Invalid job number. Use a number between 1 and ${jobs.length}`));
      return;
    }

    const job = jobs[idx];
    const app = storage.getApplication(job.id);

    console.log('\n' + chalk.bold.cyan('═'.repeat(60)));
    console.log(chalk.bold(job.title));
    console.log(chalk.bold.cyan('═'.repeat(60)));
    console.log(`${chalk.bold('Organization:')} ${job.organization}`);
    console.log(`${chalk.bold('Location:')}     ${job.location} (${job.locationCategory})`);
    console.log(`${chalk.bold('Source:')}       ${job.source}`);
    console.log(`${chalk.bold('Posted:')}       ${formatDate(job.postedDate)}`);
    console.log(`${chalk.bold('Closes:')}       ${formatDate(job.closingDate)}`);
    console.log(`${chalk.bold('Salary:')}       ${formatSalary(job.salary)}`);
    console.log(`${chalk.bold('Remote:')}       ${job.remote ? '✅ Yes' : '❌ No'}`);
    console.log(`${chalk.bold('Apply URL:')}    ${chalk.blue(job.applyUrl || 'N/A')}`);

    if (app) {
      const status = getStatusInfo(app.status);
      console.log(`\n${chalk.bold('Your Status:')}  ${chalk.hex(status.color).bold(status.label)}`);
      if (app.appliedAt) console.log(`${chalk.bold('Applied:')}      ${formatDate(app.appliedAt)}`);
      if (app.notes)     console.log(`${chalk.bold('Notes:')}        ${app.notes}`);
    }

    if (job.description) {
      console.log('\n' + chalk.bold('Description:'));
      console.log(job.description.slice(0, 500) + (job.description.length > 500 ? '...' : ''));
    }

    console.log(chalk.bold.cyan('\n' + '═'.repeat(60)));
    console.log(chalk.gray(`Job ID: ${job.id}`));
  });

// ── TRACK ─────────────────────────────────────────────────────────────────────

program
  .command('track <number>')
  .description('Update application status for a job')
  .option('-s, --status <status>', `Status: ${STATUS_OPTIONS.map(s => s.value).join(', ')}`)
  .option('-n, --notes <notes>', 'Add notes for this application')
  .action((number, opts) => {
    const jobs = storage.getJobs();
    const idx = parseInt(number) - 1;

    if (isNaN(idx) || idx < 0 || idx >= jobs.length) {
      console.log(chalk.red(`Invalid job number. Use a number between 1 and ${jobs.length}`));
      return;
    }

    const job = jobs[idx];
    const validStatuses = STATUS_OPTIONS.map(s => s.value);

    if (opts.status && !validStatuses.includes(opts.status)) {
      console.log(chalk.red(`Invalid status. Choose from: ${validStatuses.join(', ')}`));
      return;
    }

    const updates = {};
    if (opts.status) {
      updates.status = opts.status;
      if (opts.status === 'applied') updates.appliedAt = new Date().toISOString();
    }
    if (opts.notes) updates.notes = opts.notes;

    const app = storage.upsertApplication(job.id, updates);
    const status = getStatusInfo(app.status);

    console.log(chalk.green(`✅ Updated: "${job.title}"`));
    console.log(`   Status: ${chalk.hex(status.color).bold(status.label)}`);
    if (app.notes) console.log(`   Notes: ${app.notes}`);
  });

// ── TRACKER ───────────────────────────────────────────────────────────────────

program
  .command('tracker')
  .description('Show all tracked applications and their statuses')
  .action(() => {
    const applications = storage.getApplications();
    const jobs = storage.getJobs();

    if (applications.length === 0) {
      console.log(chalk.yellow('No applications tracked yet. Use `anan-job track <number> --status saved` to start.'));
      return;
    }

    const table = new Table({
      head: [
        chalk.bold('Title'),
        chalk.bold('Organization'),
        chalk.bold('Status'),
        chalk.bold('Applied'),
        chalk.bold('Updated'),
        chalk.bold('Notes'),
      ],
      colWidths: [30, 25, 12, 12, 12, 25],
      wordWrap: true,
    });

    for (const app of applications) {
      const job = jobs.find(j => j.id === app.jobId);
      const status = getStatusInfo(app.status);

      table.push([
        job?.title || chalk.gray('(job removed)'),
        job?.organization || '—',
        chalk.hex(status.color)(status.label),
        app.appliedAt ? formatDate(app.appliedAt) : '—',
        formatDate(app.updatedAt),
        app.notes || '—',
      ]);
    }

    console.log(table.toString());

    // Summary
    const counts = {};
    STATUS_OPTIONS.forEach(s => counts[s.value] = 0);
    applications.forEach(a => counts[a.status] = (counts[a.status] || 0) + 1);

    console.log('\n' + chalk.bold('Summary:'));
    STATUS_OPTIONS.forEach(s => {
      if (counts[s.value] > 0) {
        console.log(`  ${chalk.hex(s.color)(s.label)}: ${counts[s.value]}`);
      }
    });
  });

// ── LINKS ─────────────────────────────────────────────────────────────────────

program
  .command('links')
  .description('Show direct links to browse state/local job boards manually')
  .action(() => {
    const links = getNeoGovManualLinks();
    console.log(chalk.bold('\n📋 State & Local Government Job Boards:\n'));
    links.forEach(l => {
      console.log(`  ${chalk.bold(l.name)}`);
      console.log(`  ${chalk.blue(l.url)}\n`);
    });
  });

// ── STATS ─────────────────────────────────────────────────────────────────────

program
  .command('stats')
  .description('Show overall job search statistics')
  .action(() => {
    const jobs = storage.getJobs();
    const apps = storage.getApplications();
    const lastUpdated = storage.getLastUpdated();

    console.log(chalk.bold('\n📊 Job Search Statistics\n'));
    console.log(`  Total jobs fetched:   ${chalk.cyan(jobs.length)}`);
    console.log(`  Last search:          ${chalk.cyan(formatDate(lastUpdated))}`);

    // By source
    const bySrc = {};
    jobs.forEach(j => bySrc[j.source] = (bySrc[j.source] || 0) + 1);
    console.log('\n  By source:');
    Object.entries(bySrc).forEach(([src, n]) => console.log(`    ${src}: ${n}`));

    // By location
    const byLoc = {};
    jobs.forEach(j => byLoc[j.locationCategory] = (byLoc[j.locationCategory] || 0) + 1);
    console.log('\n  By location:');
    Object.entries(byLoc).forEach(([loc, n]) => console.log(`    ${loc}: ${n}`));

    // Applications
    console.log(`\n  Applications tracked: ${chalk.cyan(apps.length)}`);
    if (apps.length > 0) {
      const counts = {};
      apps.forEach(a => counts[a.status] = (counts[a.status] || 0) + 1);
      STATUS_OPTIONS.forEach(s => {
        if (counts[s.value]) console.log(`    ${chalk.hex(s.color)(s.label)}: ${counts[s.value]}`);
      });
    }

    console.log('');
  });

program.parse(process.argv);
