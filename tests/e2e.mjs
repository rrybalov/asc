// End-to-end tests. Runs every feature in a real browser twice: once on the in-browser sample data and once
// against the mock API (tools/mock-api.mjs), so both data sources are held to the same behavior.
//
//   npm test                 build, then run everything
//   node tests/e2e.mjs       run against the current app.js
//   node tests/e2e.mjs local only the sample-data mode (or: api)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8791;
const ORIGIN = `http://localhost:${PORT}`;
const only = process.argv[2];

const results = [];
let section = '';
// v5 hides every CoLab but ASC; their items stay in the data but aren't listed.
let hidden = [];
const shownTag = (x) => hidden.indexOf(x.tag) < 0;
function check(name, ok, detail) {
  results.push({ name: section + ' › ' + name, ok: !!ok, detail });
  if (!ok) console.log('  FAIL ' + section + ' › ' + name + (detail !== undefined ? '  ' + JSON.stringify(detail).slice(0, 300) : ''));
}
async function part(name, fn) {
  section = name;
  try { await fn(); } catch (e) { check('ran without throwing', false, String(e.message || e).split('\n').slice(0, process.env.E2E_VERBOSE ? 12 : 1).join(' | ')); }
}
const int = (s) => Number((String(s).match(/\((\d+)\)/) || [])[1]);
const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

async function startServer() {
  const proc = spawn(process.execPath, ['tools/mock-api.mjs', '--port', String(PORT)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => { if (String(d).includes('Mock CoLab API')) resolve(); });
    proc.on('exit', (c) => reject(new Error('mock server exited ' + c)));
  });
  return proc;
}

async function run(mode) {
  const BASE = ORIGIN + '/index.html' + (mode === 'api' ? '?api=/api' : '');
  const api = mode === 'api';
  console.log(`\n== ${mode === 'api' ? 'Mock API' : 'Sample data in the browser'}`);
  await fetch(ORIGIN + '/api/__reset', { method: 'POST' });

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await ctx.addInitScript(() => { window.__clip = []; navigator.clipboard.writeText = (t) => { window.__clip.push(t); return Promise.resolve(); }; });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(6000);
  const errors = [];
  pg.on('pageerror', (e) => errors.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 50[03]|status of 404/.test(m.text())) errors.push(m.text()); });

  // The data the app is showing, read from its source for comparison.
  const source = async () => (api ? (await fetch(ORIGIN + '/api/__db')).json() : pg.evaluate(() => JSON.parse(localStorage.getItem('asc519.db'))));
  const go = async (hash) => { await pg.goto(BASE + hash); await pg.waitForSelector('#main'); await pg.waitForTimeout(80); };
  const reload = async () => { await pg.reload(); await pg.waitForSelector('#main'); await pg.waitForTimeout(80); };
  const btn = (name, exact) => pg.getByRole('button', { name, exact });
  const count = (sel) => pg.locator(sel).count();
  const text = (sel) => pg.locator(sel).first().innerText();

  await part('Start', async () => {
    await pg.goto(BASE + '#home');
    await pg.evaluate(() => { localStorage.clear(); });
    await reload();
    check('Home renders, greeting by time of day', /^Good (morning|afternoon|evening), Logan$/.test(await text('h1')));
    check('address defaults to #home', pg.url().endsWith('#home'));
    check('page title', (await pg.title()) === 'Home · ASC');
    check('the brand is ASC, with no CoLab picker', (await text('.sidebar .brand')) === 'ASC' && (await count('#choose-colab')) === 0);
    check('one start button on Home: New Contact (v5.11, no separate in-person start)', (await count('.page-tools button:has-text("New Contact")')) === 1 && (await count('button:has-text("New In-Person")')) === 0);
    const db = await source();
    check('65 clients in the data (64 plus Jayden Ruiz for ASC)', db.clients.length === 65, db.clients.length);
    check('notes and action items in the data', db.notes.length > 100 && db.actions.length > 80);
    check('Reset sample data only on sample data', (await count('text=Reset sample data')) === (api ? 0 : 1));
  });

  await part('Home', async () => {
    const db = await source();
    hidden = db.colabs.filter((c) => c.id !== 'ASC').map((c) => c.tag);
    // v5.5: Next steps is made of action items (plus referrals waiting and updates); Recent Action Items is gone
    await pg.waitForSelector('.asc-next-steps');
    const myAsc = db.actions.filter((a) => a.assignee === db.userId && a.tag === 'ASC' && !a.done).length;
    check('next steps are built from your action items', int(await text('#asc-next-h')) >= myAsc && myAsc > 0, [myAsc, await text('#asc-next-h')]);
    check('Recent Action Items left Home; View All Action Items opens the full list', (await count('#recent-a-h')) === 0 && (await count('.asc-next-steps a[href="#my-action-items"]')) === 1);
    check('no explaining line under Next steps', (await count('.asc-next-how')) === 0);
    // v5.7: next steps fold to the two most pressing, with one toggle that opens them all (and is remembered)
    const total = int(await text('#asc-next-h'));
    const toggle = pg.locator('.asc-next-toggle');
    check('next steps show the two most pressing', (await count('.asc-next-steps .asc-next')) === Math.min(2, total) && total > 2, total);
    check('the toggle says how many there are and that it’s closed', (await toggle.innerText()).includes('Show All ' + total) && (await toggle.getAttribute('aria-expanded')) === 'false' && (await toggle.getAttribute('aria-controls')) === 'asc-next-body');
    const firstTwo = await pg.locator('.asc-next-steps .asc-next').allInnerTexts();
    await toggle.click();
    check('Show All opens every next step, the same two first', (await count('.asc-next-steps .asc-next')) === total && (await toggle.getAttribute('aria-expanded')) === 'true'
      && JSON.stringify((await pg.locator('.asc-next-steps .asc-next').allInnerTexts()).slice(0, 2)) === JSON.stringify(firstTwo) && (await toggle.innerText()).includes('Show Fewer'));
    check('no second fold inside Coming up', (await count('.asc-next-more')) === 0);
    await pg.reload(); await pg.waitForSelector('.asc-next-steps .asc-next');
    check('opening them is remembered', (await count('.asc-next-steps .asc-next')) === total);
    await toggle.click();
    check('Show Fewer folds them back to two', (await count('.asc-next-steps .asc-next')) === 2 && (await toggle.getAttribute('aria-expanded')) === 'false');
    const starred = db.clients.filter((c) => c.starred).length;
    check('starred count matches data', (await text('#starred-h')).includes(`(${starred})`), [starred, await text('#starred-h')]);
    // v5: starred clients as a table, with ASC status, last contact, last event and flags
    const rows = pg.locator('[aria-label="Starred clients"] .tr.is-row');
    check('starred clients in a compact table, 4 to a page', (await rows.count()) === Math.min(4, starred));
    // v5.4: Home leads with the day: today's counts, then next steps, above starred clients
    check('Home leads with today’s counts and next steps', (await count('.today-tiles .tile')) === 4 && (await count('.asc-next-steps')) === 1
      && await pg.evaluate(() => document.querySelector('.today-tiles').getBoundingClientRect().top < document.querySelector('#asc-next-h').getBoundingClientRect().top && document.querySelector('#asc-next-h').getBoundingClientRect().top < document.querySelector('[aria-label="Starred clients"]').getBoundingClientRect().top));
    check('the greeting says what’s due', /^[A-Z][a-z]+day, [A-Z][a-z]+ \d+ · /.test(await text('.page-lead')));
    const head = await text('[aria-label="Starred clients"] .tr.is-head');
    check('columns: client, status, last contacted, last event, flags', ['Client', 'Status', 'Last contacted', 'Last event', 'Flags'].every((h) => head.includes(h)), head);
    const zoe = rows.filter({ hasText: 'Tran, Zoe' });
    // walk every page and read each starred client's status
    const statusOf = {};
    const nextBtn = pg.locator('button[aria-label="Next starred clients"]');
    const prevBtn = pg.locator('button[aria-label="Previous starred clients"]');
    const firstRow = await rows.first().innerText();
    for (let i = 0; i < 10; i++) {
      for (const r of await rows.all()) statusOf[(await r.innerText()).replace(/\s+/g, ' ').trim()] = await r.locator('.status').first().innerText().catch(() => '');
      if (await nextBtn.isDisabled()) break;
      await nextBtn.click();
    }
    check('the table pages', starred <= 4 || Object.keys(statusOf).length === starred, JSON.stringify(Object.keys(statusOf)));
    while (!(await prevBtn.isDisabled())) await prevBtn.click();
    check('back on the first page', (await rows.first().innerText()) === firstRow);
    check('an ASC client shows status, last event and flags', (await zoe.locator('.status').first().innerText()) === 'Enrolled (Active)' && (await zoe.locator('.link-btn.mono').count()) === 1 && (await zoe.locator('.asc-flag-chips li').count()) > 0);
    const st = (name) => Object.entries(statusOf).find(([k]) => k.includes(name))?.[1];
    check('Kevin Coleman hasn’t opted in: Unconfirmed', st('Coleman, Kevin') === 'Unconfirmed', st('Coleman, Kevin'));
    check('Amara Hayes: no contact in 90 days and nothing open, Inactive', st('Hayes, Amara') === 'Enrolled (Inactive)', st('Hayes, Amara'));
    const ev = zoe.locator('.link-btn.mono');
    const evText = await ev.innerText();
    await ev.click();
    await pg.waitForSelector('.asc-tabs');
    check('the last event ID opens the event', (await text('.crumb[aria-current="page"]')) === evText);
    await go('#home');
    check('the sidebar: Home, Contacts, Action Items, Case Notes, Starred Clients (next steps are on Home)', (await pg.locator('.sidebar .side-link').allInnerTexts()).slice(0, 5).map((t) => t.replace(/\d+/g, '').trim()).join('|') === 'Home|Contacts|Action Items|Case Notes|Starred Clients');
    check('no Referrals for the MVP', !(await text('.sidebar')).includes('Referrals'));
    await go('#colab/ACGO');
    check('other CoLabs’ pages go Home', pg.url().endsWith('#colab/ACGO') && (await count('h1.is-welcome')) === 1);
    await go('#ipv/intake');
    check('IPV goes Home too', (await count('h1.is-welcome')) === 1);
    await go('#home');
    check('items under hidden CoLabs aren’t listed', (await pg.locator('.feed .chip-tag').allInnerTexts()).every((t) => hidden.indexOf(t) < 0));
    check('Show more only on cut-off notes', await pg.evaluate(() => [...document.querySelectorAll('.note-clamp')].every((c) => { const s = c.querySelector('span'); return !!c.querySelector('.more-btn') === (s.scrollWidth > s.clientWidth + 1); })));
  });

  await part('My Action Items', async () => {
    await pg.locator('.sidebar').getByRole('link', { name: 'Action Items' }).click();
    await pg.waitForSelector('h1:has-text("Action Items")');
    const n0 = int(await btn(/^Open \(/).innerText());
    const label = await text('.feed-item .feed-text');
    await pg.locator('.feed-item input[type=checkbox]').first().click();
    check('confirmation offers Undo', (await count('.toast button:has-text("Undo")')) === 1);
    await pg.waitForTimeout(150);
    let db = await source();
    check('completion saved to the data source', db.actions.some((a) => a.text === label && a.done));
    await reload();
    check('completed item stays completed after reload', int(await btn(/^Open \(/).innerText()) === n0 - 1);
    await btn(/^Completed/).click();
    check('completed item listed under Completed', (await pg.locator('.feed-item .feed-text', { hasText: label.slice(0, 40) }).count()) >= 1);
    await pg.locator('.feed-item input[type=checkbox]').first().click();
    await pg.locator('.toast button:has-text("Undo")').click();
    await pg.waitForTimeout(150);
    check('Undo reverses the change', int(await btn(/^Open \(/).innerText()) === n0 - 1);
    await pg.selectOption('[id="size-myActions"]', '25');
    await reload();
    check('rows per page stays after reload', (await pg.inputValue('[id="size-myActions"]')) === '25');
    check('only Logan\'s items', (await pg.locator('.feed-item .meta > span:first-child').allInnerTexts()).every((t) => t.includes('Logan Bialik')));
    db = await source();
    check('every action item of Logan\'s outside hidden CoLabs is counted', int(await pg.locator('.filter-card').first().innerText().then((t) => '(' + t.split('\n')[0] + ')')) === db.actions.filter((a) => a.assignee === db.userId && shownTag(a)).length);
    await pg.locator('.filter-card', { hasText: 'Personal' }).click();
    check('Personal filter shows only PERSONAL', (await pg.locator('.feed .chip-tag').allTextContents()).every((t) => t === 'Personal'));
    check('filters: all, personal and ASC (other CoLabs hidden)', (await count('.filter-card')) === 3);
    await pg.locator('.filter-card', { hasText: 'ASC' }).click();
    check('the ASC filter shows only its items', (await pg.locator('.feed .chip-tag').allInnerTexts()).every((t) => t === 'ASC'));
    await pg.locator('.filter-card').first().click();
  });

  await part('My Case Notes', async () => {
    await pg.locator('.sidebar').getByRole('link', { name: 'Case Notes' }).click();
    await pg.waitForSelector('h1:has-text("Case Notes")');
    const db = await source();
    check('count matches data', (await pg.locator('.filter-card').first().innerText()).startsWith(String(db.notes.filter((n) => n.author === db.userId && shownTag(n)).length)));
    await pg.locator('.filter-card', { hasText: 'Personal' }).click();
    await btn(/Reverse order/).click();
    await reload();
    check('filter stays after reload', (await pg.locator('.filter-card', { hasText: 'Personal' }).getAttribute('aria-pressed')) === 'true');
    check('sort stays after reload', (await text('.list-head')).includes('Oldest first'));
    check('Personal shows only PERSONAL', (await pg.locator('.feed .chip-tag').allTextContents()).every((t) => t === 'Personal'));
    const dates = (await pg.locator('.feed-item .meta > span:first-child').allInnerTexts()).map((d) => d.slice(6) + d.slice(0, 2) + d.slice(3, 5));
    check('oldest first is in date order', dates.every((d, i) => i === 0 || dates[i - 1] <= d));
  });

  await part('Starred Clients', async () => {
    await pg.locator('.sidebar').getByRole('link', { name: 'Starred Clients' }).click();
    await pg.waitForSelector('h1:has-text("My Starred Clients")');
    await btn('Client Name').click();
    const names = await pg.locator('.tr.is-row .link-btn').allInnerTexts();
    check('sorts by name', names.join('|') === [...names].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())).join('|'));
    const victim = names[0];
    await pg.locator('.tr.is-row').first().locator('.fav').click();
    await pg.waitForTimeout(150);
    await reload();
    check('unstar is saved', !(await pg.locator('.tr.is-row .link-btn').allInnerTexts()).includes(victim));
    const q = names[1].split(',')[0];
    await pg.fill('#starred-search', q);
    check('search narrows the table', (await count('.tr.is-row')) >= 1 && (await pg.locator('.tr.is-row .link-btn').allInnerTexts()).every((n) => n.toLowerCase().includes(q.toLowerCase())));
    await reload();
    check('search stays after reload', (await pg.inputValue('#starred-search')) === q);
    await pg.fill('#starred-search', '');
    await pg.locator('.filter-card', { hasText: 'Privately starred' }).click();
    const db = await source();
    check('Privately starred count matches data', (await count('.tr.is-row')) === Math.min(10, db.clients.filter((c) => c.starred === 'private').length));
    await pg.locator('.filter-card').first().click();
  });

  await part('Search for Clients', async () => {
    await btn('Search for Client').click();
    await pg.waitForSelector('#search-title');
    check('focus starts in First Name', (await pg.evaluate(() => document.activeElement.id)) === 's-first');
    await btn('Search', true).click();
    check('empty search explains itself', (await text('.field-error')).includes('at least one field'));
    await pg.fill('#s-last', 'a'); await btn('Search', true).click();
    await pg.waitForSelector('text=Too many search results');
    check('too many results state', true);
    await pg.fill('#s-last', 'Jones'); await pg.fill('#s-first', 'Jim'); await btn('Search', true).click();
    await pg.waitForSelector('.modal .tr.is-row');
    check('finds Jimothy', (await count('.modal .tr.is-row')) === 1);
    await reload();
    await pg.waitForSelector('.modal .tr.is-row');
    check('dialog, form and results come back after reload', (await pg.inputValue('#s-first')) === 'Jim');
    const db = await source();
    const c = db.clients.find((x) => x.id === 'c12');
    await btn('Clear').click();
    await pg.fill('#s-ssn', c.ssn4); await pg.fill('#s-dhs', c.dhs); await btn('Search', true).click();
    await pg.waitForSelector('.modal .tr.is-row');
    check('finds a client by SSN last 4 and DHS ID', (await text('.modal .tr.is-row')).includes(c.mci));
    const house = db.clients.find((x) => x.household);
    await btn('Clear').click();
    await pg.fill('#s-first', house.members[0].split(' ')[0]); await pg.fill('#s-last', house.first); await btn('Search', true).click();
    await pg.waitForTimeout(200);
    check('finds a household by a member\'s name', (await pg.locator('.modal .link-btn').allInnerTexts()).includes(house.first + ' ' + house.last));
    await pg.keyboard.press('Tab');
    await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Shift+Tab');
    check('Tab stays inside the dialog', await pg.evaluate(() => !!document.activeElement.closest('.modal')));
    await pg.keyboard.press('Escape');
    check('Escape closes the dialog', (await count('.modal')) === 0);
  });

  await part('Report Missing Client', async () => {
    await btn('Search for Client').click();
    await btn('Report Missing Client').click();
    await pg.fill('#m-first', 'Test'); await pg.fill('#m-last', 'Person');
    await reload();
    check('draft stays after reload', (await pg.inputValue('#m-first')) === 'Test');
    check('Submit waits for required fields', await btn('Submit Issue').isDisabled());
    await pg.fill('#m-dob', '1990-01-02');
    await btn('Submit Issue').click();
    await pg.waitForSelector('text=Thanks. We got your request');
    const db = await source();
    check('report saved to the data source', db.reports.some((r) => r.kind === 'missing' && r.first === 'Test'));
    await btn('Done').click();
  });

  await part('Report an Issue', async () => {
    await btn('Report an Issue').click();
    await btn('Improvement').click();
    await pg.fill('#i-details', 'Please add a print view');
    await btn('Submit Issue').click();
    await pg.waitForSelector('text=Thanks for telling us');
    const db = await source();
    check('issue saved to the data source', db.reports.some((r) => r.kind === 'issue' && r.type === 'Improvement' && r.details === 'Please add a print view'));
    await btn('Done').click();
  });

  await part('Client profile', async () => {
    await btn('Search for Client').click();
    await pg.fill('#s-last', 'Jones'); await pg.fill('#s-first', 'Jim'); await btn('Search', true).click();
    await pg.locator('.modal .link-btn').first().click();
    await pg.waitForSelector('.client-head');
    check('opens Jimothy on Client Overview', pg.url().includes('#client/c1/overview') && (await text('.client-head h1')) === 'Jimothy Jones');
    check('page title names the client', (await pg.title()) === 'Jimothy Jones · Client Overview · ASC');
    check('notes panel open on Overview', (await count('aside.panel')) === 1);
    check('contact source from the data', (await text('.kv-grid')).includes('As of 10/14/2026'));
    await btn('Demographic Information').click();
    check('demographics', (await text('.demo-grid')).includes('Never Married/Single'));
    await btn('Program Enrollment').click();
    check('six enrollments', (await count('.enroll')) === 6);
  });

  await part('SSN', async () => {
    check('hidden by default', (await text('.ids')).includes('••• •• 1234'));
    await btn('Show SSN').click();
    await pg.waitForTimeout(150);
    const db = await source();
    check('shows the full SSN from the data source', (await text('.ids')).includes(db.clients[0].ssnFull));
    await btn('Copy SSN').click();
    await pg.waitForTimeout(100);
    check('copies the full SSN', (await pg.evaluate(() => window.__clip)).includes(db.clients[0].ssnFull));
    await reload();
    check('hides again after reload', (await text('.ids')).includes('••• •• 1234'));
  });

  await part('Notes panel', async () => {
    await pg.locator('aside.panel').getByRole('button', { name: 'Add New Case Note' }).click();
    await pg.fill('#note-draft', 'Draft survives reload');
    await reload();
    check('half-written note stays after reload', (await pg.inputValue('#note-draft')) === 'Draft survives reload');
    check('Overview section stays after reload', (await btn('Program Enrollment').getAttribute('aria-pressed')) === 'true');
    await pg.locator('aside.panel').getByRole('button', { name: 'Save', exact: true }).click();
    await pg.waitForTimeout(150);
    check('note saved and shown open', (await pg.locator('aside.panel .note', { hasText: 'Draft survives reload' }).count()) === 1);
    let db = await source();
    check('note saved to the data source as Logan\'s', db.notes.some((n) => n.text === 'Draft survives reload' && n.author === 'u1' && n.clientId === 'c1'));
    await pg.locator('aside.panel').getByRole('button', { name: 'Add New Case Note' }).click();
    await pg.locator('aside.panel').getByRole('button', { name: 'Save', exact: true }).click();
    check('empty note is not saved', (await text('.error')).includes('Write the note'));
    await pg.locator('aside.panel').getByRole('button', { name: 'Cancel' }).click();
    await pg.locator('aside.panel').getByRole('button', { name: 'Add New Action Item' }).click();
    await pg.fill('#action-draft', 'Call the housing navigator');
    await pg.selectOption('#action-assignee', 'u4');
    await pg.fill('#action-due', '2026-12-01');
    await pg.locator('aside.panel').getByRole('button', { name: 'Save', exact: true }).click();
    await pg.waitForTimeout(150);
    await reload();
    const row = pg.locator('aside.panel .task', { hasText: 'Call the housing navigator' });
    check('action item saved and listed first', (await row.count()) === 1 && (await text('aside.panel .task')).includes('Call the housing navigator'));
    check('assignee shown by name', (await row.innerText()).includes('Priya Natarajan'));
    db = await source();
    check('action item saved to the data source', db.actions.some((a) => a.text === 'Call the housing navigator' && a.assignee === 'u4' && a.due === '2026-12-01'));
    await btn('Collapse case notes and action items').click();
    await reload();
    check('collapsed panel stays collapsed', (await count('aside.panel-rail')) === 1);
    await btn('Expand case notes and action items').click();
    await pg.waitForSelector('.panel .seg');
    check('panel filters fit on one line', await pg.evaluate(() => new Set([...document.querySelectorAll('.panel .seg')].map((e) => Math.round(e.getBoundingClientRect().top))).size === 1));
  });

  await part('Services tab', async () => {
    await pg.getByRole('link', { name: 'Services', exact: true }).click();
    await pg.waitForSelector('#svc-search');
    check('seven services', (await count('.table[aria-label=Services] .tr.is-row')) === 7);
    await pg.fill('#svc-search', 'crisis');
    check('search', (await count('.table[aria-label=Services] .tr.is-row')) === 2);
    await reload();
    check('search stays after reload', (await pg.inputValue('#svc-search')) === 'crisis');
    await pg.fill('#svc-search', '');
    await btn('Service', true).click();
    const svc = await pg.locator('.table[aria-label=Services] .tr.is-row .td:nth-child(5)').allInnerTexts();
    check('sorts by service', svc.join('|') === [...svc].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())).join('|'));
    await btn('Grouped Services').click();
    check('Grouped Services counts unique services', (await text('.chips')).includes('Unique Services'));
    await btn('All Services').click();
    await btn('More filters').click();
    await pg.selectOption('#svc-category', 'Housing');
    check('More filters narrows the table', (await count('.table[aria-label=Services] .tr.is-row')) === 1);
    await pg.keyboard.press('Escape');
    check('Escape closes the popover', (await count('.popover')) === 0);
    await btn('More filters').click(); await btn('Clear all filters').click(); await pg.keyboard.press('Escape');
    await btn(/^More actions for/).first().click();
    check('row menu opens', (await count('.menu')) === 1);
    await pg.mouse.click(5, 500);
    check('row menu closes on outside click', (await count('.menu')) === 0);
    await pg.locator('.table[aria-label=Services] .tr.is-row .td:nth-child(5) a').first().click();
    await pg.waitForSelector('h2:has-text("Service:")');
    check('service details address', pg.url().includes('/service/'));
    check('service instances listed', (await count('.table[aria-label="Service instances"] .tr.is-row')) >= 1);
    await pg.locator('.table[aria-label="Service instances"] .tr.is-row a').first().click();
    await pg.waitForSelector('h2:has-text("Provider:")');
    const db = await source();
    const prov = db.providers.find((p) => p.name === decodeURIComponent(pg.url().split('/provider/')[1]));
    await pg.waitForSelector('text=Main Phone Number');
    check('provider contact from the data source', (await text('.chips')).includes(prov.phone) && (await text('.chips')).includes(prov.email));
    await pg.goBack(); await pg.waitForSelector('h2:has-text("Service:")');
    check('Back returns to the service', true);
    await pg.getByRole('link', { name: 'Client Details' }).click();
    check('breadcrumb returns to the last tab', pg.url().endsWith('/services'));
  });

  await part('Program Info tab', async () => {
    await pg.getByRole('link', { name: 'Program Info' }).click();
    await pg.waitForSelector('#program-select');
    check('four cases', (await count('.table[aria-label="Case history"] .tr.is-row')) === 4);
    await btn(/Domestic Violence/).click();
    check('DV filter', (await count('.table[aria-label="Case history"] .tr.is-row')) === 3);
    await pg.locator('.event-toggle').first().click();
    await reload();
    check('filter and opened event stay after reload', (await count('.table[aria-label="Case history"] .tr.is-row')) === 3 && (await count('.event-details')) === 1);
    check('custody details from the data', (await text('.event-details')).includes('[Admission reason]'));
    await pg.selectOption('#program-select', 'housing');
    check('undesigned programs say so', (await text('.empty-box')).includes('not been designed'));
    await pg.selectOption('#program-select', 'justice');
  });

  await part('Providers and Benefits tabs', async () => {
    await pg.getByRole('link', { name: 'Providers', exact: true }).click();
    await pg.waitForSelector('#prov-search');
    check('four providers', (await count('.table[aria-label=Providers] .tr.is-row')) === 4);
    await pg.selectOption('#prov-program', 'Housing');
    check('program filter', (await count('.table[aria-label=Providers] .tr.is-row')) === 1);
    await pg.selectOption('#prov-program', '');
    await pg.getByRole('link', { name: 'Benefits' }).click();
    check('Benefits placeholder', (await text('.empty-box')).includes('not designed yet'));
  });

  await part('All Case Notes and All Action Items', async () => {
    await pg.getByRole('link', { name: 'Client Overview' }).click();
    await pg.getByRole('link', { name: 'View All Case Notes' }).click();
    await pg.waitForSelector('#all-notes-h');
    check('full page lists every note', pg.url().includes('#client/c1/case-notes') && (await count('.feed-item')) === 10 && (await text('#all-notes-h')).includes('13 notes'));
    check('new note first', (await text('.feed-item')).includes('Draft survives reload'));
    await pg.locator('.feed-item').first().getByRole('button', { name: /^Edit note/ }).click();
    await pg.fill('#note-draft', 'Edited note text');
    await pg.getByRole('checkbox', { name: 'Restricted note' }).check();
    await btn('Save', true).click();
    await pg.waitForTimeout(150);
    await reload();
    const first = await text('.feed-item');
    check('edit saved, marked Edited and Restricted', first.includes('Edited note text') && first.includes('Edited') && first.includes('Restricted'));
    await pg.locator('.feed-item').first().getByRole('button', { name: /^Delete note/ }).click();
    await pg.locator('.toast button:has-text("Undo")').click();
    await pg.waitForTimeout(200);
    check('Undo brings a deleted note back', (await text('.feed')).includes('Edited note text'));
    await pg.locator('.feed-item').first().getByRole('button', { name: /^Delete note/ }).click();
    await pg.waitForTimeout(150);
    await reload();
    check('delete is saved', !(await text('.feed')).includes('Edited note text'));
    await pg.getByRole('link', { name: 'Client Details' }).click();
    await pg.getByRole('link', { name: 'View All Action Items' }).click();
    await pg.waitForSelector('#all-actions-h');
    check('action items page lists the new item', (await text('.feed')).includes('Call the housing navigator'));
    await pg.locator('.feed-item', { hasText: 'Call the housing navigator' }).getByRole('button', { name: 'Edit action item' }).click();
    await pg.fill('#action-draft', 'Call the housing navigator today');
    await btn('Save', true).click();
    await pg.waitForTimeout(150);
    const db = await source();
    check('action item edit saved', db.actions.some((a) => a.text === 'Call the housing navigator today' && a.edited));
  });

  // Address History. Jimothy's 47 records are the prototype's own data, so his screens are checked against the
  // values the Replit prototype shows (with correct calendar dates: the prototype shifts date-only values back a day).
  const periodsChip = async () => ((await count('.addr-periods')) ? (await pg.locator('.addr-periods').textContent()).replace(/\s+/g, ' ').trim() : '');
  // Address screens remember their view, filter, sort and open row; each part starts from the defaults.
  const freshAddressPrefs = () => pg.evaluate(() => { const p = JSON.parse(localStorage.getItem('asc519.prefs') || '{}'); Object.keys(p).filter((k) => k.startsWith('address.') || k === 'sort.addresses').forEach((k) => delete p[k]); localStorage.setItem('asc519.prefs', JSON.stringify(p)); });
  await part('Address: overview', async () => {
    await go('#client/c1/overview');
    if ((await btn('Contact Information').getAttribute('aria-pressed')) !== 'true') await btn('Contact Information').click();
    const kv = await text('.kv-grid');
    check('most recent address shows', kv.includes('999 Murray Avenue, Apt 502') && kv.includes('Pittsburgh, PA 15217'), kv.slice(0, 120));
    check('"4 Concurrent" badge', (await text('.concurrent-pill')) === '4 Concurrent');
    check('badge tooltip text', (await pg.locator('#conc-tip-c1').textContent()) === '4 other addresses reported for the same period');
    await pg.locator('.concurrent-pill').hover();
    check('badge tooltip shows on hover', await pg.locator('#conc-tip-c1').isVisible());
    check('both links show', (await btn('View Address Details').count()) === 1 && (await pg.getByRole('link', { name: 'View Full Address History' }).count()) === 1);
    await pg.locator('.concurrent-pill').click();
    check('badge opens Address Details', await pg.getByRole('dialog', { name: 'Address Details' }).isVisible());
    await pg.keyboard.press('Escape');
    check('Escape closes it', (await count('.modal')) === 0);
  });

  await part('Address: details dialog', async () => {
    await btn('View Address Details').click();
    const dlg = pg.getByRole('dialog', { name: 'Address Details' });
    check('opens', await dlg.isVisible());
    check('focus starts on the main action', (await pg.evaluate(() => document.activeElement.textContent)) === 'View Full Address History');
    check('most recent verified heading', (await text('.modal #mrv-h')).toLowerCase() === 'most recent verified');
    check('most recent address', (await text('.modal .addr-title')) === '999 Murray Avenue, Apt 502, Pittsburgh, PA 15217');
    check('dates', (await text('.modal .addr-modal-body > section .addr-sub')).startsWith('Jun 1, 2025 – Present'));
    const src = await text('.modal .addr-source-line');
    check('source tags and as-of date', /SNAP/.test(src) && /DHS/.test(src) && src.includes('As of Jun 1, 2025'), src);
    check('school, ward and facility lines', (await text('.modal .addr-facts')).includes('Pittsburgh City School District'));
    check('concurrent heading with count', (await text('.modal #conc-h')).toLowerCase() === 'concurrent addresses (4)');
    check('helper text', (await text('.modal .addr-help')) === 'Other addresses are open for this client during the same period. Sources may disagree; review before relying on a single address.');
    const streets = await pg.locator('.modal .addr-street').allInnerTexts();
    check('concurrent rows in prototype order', JSON.stringify(streets) === JSON.stringify(['No Fixed Address — Downtown Outreach Zone', '999 Murray Ave, Unit 500', 'PO Box 8841', '88 Pleasant View Dr']), streets);
    const ranges = await pg.locator('.modal .addr-range').allInnerTexts();
    check('row date ranges', JSON.stringify(ranges) === JSON.stringify(['May 2025 – Present', 'Apr 2025 – Present', 'Feb 2025 – Present', 'Jan 2025 – Present']), ranges);
    check('every row is marked current', (await count('.modal .addr-current')) === 4);
    check('row cities', (await pg.locator('.modal .addr-city').allInnerTexts())[3] === 'Weirton, WV 26062');
    const tags = await pg.locator('.modal .addr-card').evaluateAll((cs) => cs.map((c) => [...c.querySelectorAll('.addr-tags .src-tag')].map((t) => t.textContent).join('/')));
    check('row program tags', JSON.stringify(tags) === JSON.stringify(['OBH/Shelter', 'OBH/Provider', 'DHS', 'Medicare']), tags);
    check('shelter row has the shelter icon', (await pg.locator('.modal .addr-card').first().locator('.addr-kind.is-shelter').count()) === 1);
    const toggles = pg.locator('.modal .addr-toggle');
    await toggles.nth(1).click();
    check('a row expands', (await toggles.nth(1).getAttribute('aria-expanded')) === 'true');
    const body = await text('.modal .addr-body');
    for (const want of ['Last reported May 15, 2025', 'Pittsburgh', 'Allegheny', 'Pittsburgh City School District', 'Apr 1, 2025', 'Present', 'dmwilliams84@gmail.com', '(412) 555-0183 (Mobile)', 'Valid since Apr 1, 2025', '(412) 555-0297 (Work)', 'Mercy Behavioral Health', 'PA-OBH-MBH-00017', 'Yes']) check('details show ' + want, body.includes(want));
    check('duration in days', /\d+ yr \d+ mo \(\d+ days\)|\d+ yr \(\d+ days\)/.test(body));
    await toggles.nth(0).click();
    check('only one row open at a time', (await count('.modal .addr-body')) === 1 && (await toggles.nth(1).getAttribute('aria-expanded')) === 'false');
    await pg.locator('.modal .addr-card').first().locator('.addr-head').click({ position: { x: 5, y: 20 } });
    check('clicking the row edge closes it too', (await count('.modal .addr-body')) === 0);
    const snap = await pg.locator('.modal .addr-source-line .src-tip').first().locator('.tip-box').textContent();
    check('tag tooltip names the program and its systems', snap.startsWith('SNAP — Food Assistance') && snap.includes('BNFREN'), snap);
    await pg.locator('.modal-foot .btn-text', { hasText: 'Close' }).click();
    check('Close closes', (await count('.modal')) === 0);
    await btn('View Address Details').click();
    await pg.locator('.modal .btn-primary').click();
    await pg.waitForSelector('.addr-history');
    check('"View Full Address History" goes to the history', pg.url().endsWith('#client/c1/address-history') && (await count('.modal')) === 0);
  });

  await part('Address: history page', async () => {
    await go('#client/c1/overview');
    await freshAddressPrefs();
    await reload();
    await pg.getByRole('link', { name: 'View Full Address History' }).click();
    await pg.waitForSelector('.addr-history');
    check('the link opens the history', pg.url().endsWith('#client/c1/address-history'));
    check('page title', (await pg.title()) === 'Jimothy Jones · Address History · ASC', await pg.title());
    const crumbs = await text('nav[aria-label=Breadcrumb]');
    check('breadcrumb', crumbs.includes('Home') && crumbs.includes('Client Details') && crumbs.includes('Address History'), crumbs);
    check('heading', (await text('.addr-history h2')) === 'Address History');
    check('summary line', (await text('.addr-history .view-head .addr-sub')) === '47 addresses on record · 5 counties/states');
    check('concurrent periods chip', (await periodsChip()) === '⇉ 4 concurrent periods');
    check('Timeline is the default view', (await btn('Timeline').getAttribute('aria-pressed')) === 'true');
    check('47 address cards', (await count('.addr-card')) === 47);
    const years = await pg.locator('.addr-year').allInnerTexts();
    check('year headings', years.join(',') === '2023,2019,2018,2017,2015,2011,2010,2009,2008,2007,2006,2005,2004,2003,1998', years);
    const heads = await pg.locator('.addr-period-head').allInnerTexts();
    const wantHeads = ['Concurrent reports (6 addresses reported between Dec 2023 and Present)', 'Concurrent reports (10 addresses reported between Jun 2019 and Nov 2023)', 'Concurrent reports (6 addresses reported between Nov 2015 and Mar 2017)', 'Concurrent reports (12 addresses reported between Feb 2011 and Oct 2015)'];
    check('concurrent groups and their spans', JSON.stringify(heads) === JSON.stringify(wantHeads), heads);
    check('five current addresses', (await count('.addr-current')) === 5);
    check('current streets are bold', (await count('.addr-street.is-current')) === 5);
    check('first card is the most recent', (await text('.addr-card .addr-street')) === '999 Murray Avenue, Apt 502');
    check('Present is green', (await pg.locator('.addr-present').first().evaluate((e) => getComputedStyle(e).color)) === 'rgb(0, 86, 57)');
    check('at most three tags per card', await pg.locator('.addr-card').evaluateAll((cs) => cs.every((c) => c.querySelectorAll('.addr-tags .src-tag').length <= 3)));
    check('tag colors per program', (await pg.locator('.src-tag.is-Shelter').first().evaluate((e) => getComputedStyle(e).color)) === 'rgb(155, 44, 33)');
    const tips = await pg.locator('.addr-history .src-tip .tip-box').evaluateAll((ts) => ts.filter((t) => !(t.querySelector('.tip-title').textContent && (t.querySelector('.src-systems') || /^No specific system data available\.(• Reported \w{3} \d+, \d{4})*$/.test(t.textContent.replace(t.querySelector('.tip-title').textContent, ''))))).length);
    check('every tag tooltip has a program name and its systems or report dates', tips === 0, tips);
    const kinds = await pg.locator('.addr-kind').evaluateAll((ks) => [...new Set(ks.map((k) => k.className))].sort());
    check('residence, shelter, transitional and custody icons', kinds.length === 4, kinds);
    const first = pg.locator('.addr-card .addr-toggle').first();
    await first.click();
    check('a card expands', (await first.getAttribute('aria-expanded')) === 'true' && (await count('.addr-card .addr-body')) === 1);
    check('details have both sections', (await text('.addr-card .addr-body')).includes('ADDRESS INFORMATION') || (await text('.addr-card .addr-body')).toLowerCase().includes('address information'));
    await reload();
    check('open card stays open after reload', (await pg.locator('.addr-card .addr-toggle').first().getAttribute('aria-expanded')) === 'true');
    await pg.locator('.addr-card .addr-toggle').nth(2).click();
    check('opening another closes the first', (await count('.addr-card .addr-body')) === 1 && (await pg.locator('.addr-card .addr-toggle').first().getAttribute('aria-expanded')) === 'false');
    await pg.locator('.addr-card .addr-tags .src-tag').nth(2).click();
    check('clicking a tag toggles its card, as in the prototype', (await count('.addr-card .addr-body')) <= 1);
  });

  await part('Address: source filter', async () => {
    await go('#home'); await freshAddressPrefs(); await reload();
    await go('#client/c1/address-history');
    const pick = async (name) => { await pg.locator('.select-btn').click(); await pg.locator('.check-row', { hasText: new RegExp('^' + name + '$') }).locator('input').check(); await pg.keyboard.press('Escape'); };
    check('all sources by default', (await text('.select-btn')) === 'All sources');
    await pg.locator('.select-btn').click();
    const rows = await pg.locator('.check-row').allInnerTexts();
    check('nine programs to choose from', rows.join(',') === 'OBH,DHS,Medicare,SNAP,CYF,ACHD,Shelter,Provider,Self', rows);
    check('no Clear all until something is chosen', (await btn('Clear all').count()) === 0);
    await pg.keyboard.press('Escape');
    check('Escape closes the menu', (await count('.check-row')) === 0);
    await pick('Shelter');
    check('label names the one program', (await text('.select-btn')) === 'Shelter');
    check('Shelter: 7 addresses', (await count('.addr-card')) === 7);
    check('Shelter: 1 concurrent period', (await periodsChip()) === '⇉ 1 concurrent period');
    check('every card shown carries the program', await pg.locator('.addr-card').evaluateAll((cs) => cs.every((c) => !!c.querySelector('.src-tag.is-Shelter') || c.querySelectorAll('.addr-tags .src-tag').length === 3)));
    check('summary still counts everything', (await text('.addr-history .view-head .addr-sub')).startsWith('47 addresses'));
    await reload();
    check('filter stays after reload', (await text('.select-btn')) === 'Shelter' && (await count('.addr-card')) === 7);
    await pick('OBH');
    check('two programs', (await text('.select-btn')) === '2 sources');
    const db = await source();
    const c1 = db.clients.find((c) => c.id === 'c1');
    check('either program counts', (await count('.addr-card')) === c1.addresses.filter((a) => a.sources.includes('Shelter') || a.sources.includes('OBH')).length);
    await pg.locator('.select-btn').click();
    await btn('Clear all').click();
    check('Clear all', (await text('.select-btn')) === 'All sources' && (await count('.addr-card')) === 47);
    await pg.keyboard.press('Escape');
    await pick('CYF');
    const cyf = c1.addresses.filter((a) => a.sources.includes('CYF')).length;
    check('CYF count matches the data', (await count('.addr-card')) === cyf, cyf);
    if (cyf === 0) check('empty state', (await text('.addr-history .empty')) === 'No addresses match the current filters.');
    await pg.locator('.select-btn').click(); await btn('Clear all').click(); await pg.keyboard.press('Escape');
  });

  await part('Address: table', async () => {
    await go('#home'); await freshAddressPrefs(); await reload();
    await go('#client/c1/address-history');
    await btn('Table').click();
    check('47 rows', (await count('.addr-row')) === 47);
    check('"47 of 47 shown"', (await text('.addr-count')) === '47 of 47 shown');
    check('search placeholder', (await pg.getAttribute('#addr-search', 'placeholder')) === 'Search address or city…');
    const headers = await pg.locator('.table[aria-label="Address history"] .th').allInnerTexts();
    check('columns', headers.map((h) => h.trim()).join(',') === 'Details,Address,Date Range,Sources,Reports', headers);
    check('sorted newest first', (await text('.addr-row .addr-street')) === '999 Murray Avenue, Apt 502');
    check('Date Range shows it is sorted', (await pg.locator('.th', { hasText: 'Date Range' }).getAttribute('aria-sort')) === 'descending');
    const db = await source();
    const c1 = db.clients.find((c) => c.id === 'c1');
    const oldest = c1.addresses.slice().sort((a, b) => (a.start < b.start ? -1 : 1))[0];
    await btn('Date Range', true).click();
    check('second click sorts oldest first', (await text('.addr-row .addr-street')) === oldest.street, [await text('.addr-row .addr-street'), oldest.street]);
    await btn('Address', true).click();
    const byStreet = c1.addresses.map((a) => a.street).sort().reverse()[0];
    check('a new column starts descending', (await pg.locator('.th', { hasText: 'Address' }).getAttribute('aria-sort')) === 'descending' && (await text('.addr-row .addr-street')) === byStreet, [await text('.addr-row .addr-street'), byStreet]);
    await reload();
    check('view and sort stay after reload', (await count('.addr-row')) === 47 && (await pg.locator('.th', { hasText: 'Address' }).getAttribute('aria-sort')) === 'descending');
    await btn('Date Range', true).click();
    const concurrentRows = await count('.addr-row .addr-concurrent-chip');
    check('concurrent chip on records with a conflict note', concurrentRows === c1.addresses.filter((a) => a.conflict).length, concurrentRows);
    check('Active chip on open records', (await count('.addr-row .addr-current')) === 5 && (await text('.addr-row .addr-current')) === 'ACTIVE');
    const reports = await pg.locator('.addr-row .td:last-child').allInnerTexts();
    check('report counts', reports[0].replace(/\s+/g, ' ') === '2 reports' && reports.some((r) => /^1 report$/.test(r.replace(/\s+/g, ' '))), reports.slice(0, 4));
    await pg.fill('#addr-search', 'weirton');
    const weirton = c1.addresses.filter((a) => /weirton/i.test(a.street + ' ' + a.city)).length;
    check('search by city', (await count('.addr-row')) === weirton && (await text('.addr-count')) === `${weirton} of 47 shown`, weirton);
    await pg.fill('#addr-search', 'Murray');
    check('search by street', (await count('.addr-row')) === c1.addresses.filter((a) => /murray/i.test(a.street + a.city)).length);
    await pg.fill('#addr-search', 'zzzz');
    check('no-match message', (await text('.table[aria-label="Address history"]')).includes('No addresses match the current filters.') && (await text('.addr-count')) === '0 of 47 shown');
    await pg.fill('#addr-search', '');
    await pg.locator('.addr-row').first().click();
    check('a row expands', (await count('.addr-detail-row')) === 1 && (await text('.addr-detail-row')).includes('Last reported'));
    await pg.locator('.addr-row').nth(3).locator('.icon-btn').click();
    check('only one row open', (await count('.addr-detail-row')) === 1 && (await pg.locator('.addr-row').nth(3).locator('.icon-btn').getAttribute('aria-expanded')) === 'true');
    await btn('Timeline').click();
    check('switching view closes the open row', (await count('.addr-body')) === 0);
    await btn('Table').click();
    await pg.locator('.select-btn').click();
    await pg.locator('.check-row', { hasText: /^Shelter$/ }).locator('input').check();
    await pg.keyboard.press('Escape');
    check('the filter applies to the table', (await text('.addr-count')) === '7 of 47 shown');
    await pg.locator('.select-btn').click(); await btn('Clear all').click(); await pg.keyboard.press('Escape');
    await btn('Timeline').click();
  });

  await part('Address: navigation', async () => {
    await go('#client/c1/address-history');
    await pg.getByRole('link', { name: 'Back to Client Overview' }).click();
    check('back link returns to the overview', pg.url().endsWith('#client/c1/overview'));
    await pg.goBack();
    await pg.waitForSelector('.addr-history');
    check('browser Back returns to the history', pg.url().endsWith('#client/c1/address-history'));
    await pg.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Client Details' }).click();
    check('breadcrumb returns to the client', pg.url().includes('#client/c1/'));
    await go('#client/c1/address-history');
    await pg.getByRole('link', { name: 'Back to Client Overview' }).click();
    await btn('View Address Details').click();
    await pg.goBack();
    await pg.waitForSelector('.addr-history');
    check('Back with the dialog open dismisses it', (await count('.modal')) === 0);
    await go('#client/c1/overview');
    await btn('View Address Details').click();
    await reload();
    check('a reload keeps the dialog open', (await count('.modal .addr-title')) === 1);
    await pg.keyboard.press('Escape');
    await go('#client/c7/address-history');
    check('a direct link opens any client', (await count('.addr-history')) === 1);
  });

  // Every client's address screens, checked against its records.
  const A = await import('../src/data/addresses.js');
  await part('Address: every client', async () => {
    await go('#home'); await freshAddressPrefs(); await reload();
    const db = await source();
    const wrong = [];
    for (const c of db.clients) {
      const list = c.addresses;
      if (!list || list.length < 3) { wrong.push(c.id + ' has ' + (list ? list.length : 0) + ' records'); continue; }
      const cur = A.currentAddresses(list);
      if (cur[0].street !== c.address.street) wrong.push(c.id + ' most recent ≠ profile address');
      await go(`#client/${c.id}/overview`);
      await pg.waitForSelector('.client-head');
      if ((await btn('Contact Information').getAttribute('aria-pressed')) !== 'true') await btn('Contact Information').click();
      const pill = (await count('.concurrent-pill')) ? await text('.concurrent-pill') : '';
      if (pill !== (cur.length > 1 ? `${cur.length - 1} Concurrent` : '')) wrong.push(c.id + ' badge ' + pill);
      if (!(await text('.kv-grid')).includes(`${cur[0].city}, ${A.stateOf(cur[0].county)} ${cur[0].zip}`)) wrong.push(c.id + ' city line');
      await btn('View Address Details').click();
      await pg.waitForSelector('.modal .addr-title');
      if ((await count('.modal .addr-card')) !== cur.length - 1) wrong.push(c.id + ' dialog rows');
      if (!(await text('.modal .addr-title')).startsWith(cur[0].street)) wrong.push(c.id + ' dialog address');
      await pg.locator('.modal .btn-primary').click();
      await pg.waitForSelector('.addr-history');
      const n = list.length, k = A.countyCount(list);
      if ((await text('.addr-history .view-head .addr-sub')) !== `${n} address${n !== 1 ? 'es' : ''} on record · ${k} counties/states`) wrong.push(c.id + ' summary');
      if ((await count('.addr-card')) !== n) wrong.push(c.id + ' cards');
      const p = A.concurrentPeriods(list);
      const chip = await periodsChip();
      if (chip !== (p ? `⇉ ${p} concurrent period${p > 1 ? 's' : ''}` : '')) wrong.push(c.id + ' periods ' + chip);
      const years = (await pg.locator('.addr-year').allInnerTexts()).join(',');
      if (years !== A.timelineYears(list).map((y) => y.year).join(',')) wrong.push(c.id + ' years');
      if ((await count('.addr-period')) !== p) wrong.push(c.id + ' period groups');
      if ((await count('.addr-current')) !== cur.length) wrong.push(c.id + ' current chips');
      const ranges = await pg.locator('.addr-card .addr-range').allInnerTexts();
      const want = A.timelineYears(list).flatMap((y) => y.groups.flatMap((g) => (g.type === 'single' ? [g.addr] : g.addrs))).map((a) => `${A.monthYear(a.start)} – ${a.end ? A.monthYear(a.end) : 'Present'}`);
      if (ranges.join('|') !== want.join('|')) wrong.push(c.id + ' card dates');
      for (const a of list) {
        if (a.end && a.end < a.start) wrong.push(c.id + ' ' + a.id + ' ends before it starts');
        if (!a.sources.length || !a.reports.length) wrong.push(c.id + ' ' + a.id + ' has no source');
        if (a.sources.some((s) => !A.SOURCE_BUCKETS.includes(s))) wrong.push(c.id + ' ' + a.id + ' unknown source');
      }
    }
    check('badges, dialogs, timelines and dates for all 65 clients', wrong.length === 0, wrong.slice(0, 6));
  });

  await part('Every client renders every view', async () => {
    const bad = [];
    for (let i = 1; i <= 65; i++) {
      for (const t of ['overview', 'services', 'program-info', 'providers', 'case-notes', 'action-items']) {
        await pg.goto(BASE + `#client/c${i}/${t}`);
        await pg.waitForSelector('.client-head', { timeout: 4000 }).catch(() => bad.push(`c${i}/${t}`));
      }
    }
    check('65 clients × 6 views', bad.length === 0, bad.slice(0, 5));
    await go('#client/c999/overview');
    await pg.waitForSelector('text=Client not found');
    check('unknown client says so', true);
  });

  if (!api) {
    await part('Every data point matches the data', async () => {
      const db = await source();
      const wrong = [];
      for (const c of db.clients) {
        await go(`#client/${c.id}/overview`);
        await pg.waitForSelector('.client-head');
        if ((await btn('Contact Information').getAttribute('aria-pressed')) !== 'true') await btn('Contact Information').click();
        const head = await text('.client-head'), kv = await text('.kv-grid');
        const want = [c.first + ' ' + c.last, c.mci, c.dhs, c.dpw, '••• •• ' + c.ssn4].filter((x) => !head.includes(x));
        const kvWant = [c.address.street, c.address.zip, c.address.ward, c.address.school, c.phone || 'Not on file', c.email || 'Not on file', c.sources.address.source, 'As of ' + c.sources.address.asOf, 'As of ' + c.sources.phone.asOf].filter((x) => !kv.includes(x));
        const notes = db.notes.filter((n) => n.clientId === c.id).length, acts = db.actions.filter((a) => a.clientId === c.id).length;
        const panel = await text('aside.panel');
        if (!panel.includes(`of ${notes} note`)) wrong.push(c.id + ' notes ' + notes);
        if (!panel.includes(`of ${acts} item`)) wrong.push(c.id + ' actions ' + acts);
        if (want.length || kvWant.length) wrong.push(c.id + ' ' + want.concat(kvWant).join(', '));
        await btn('Program Enrollment').click();
        const enr = await count('.enroll');
        if (enr !== c.enrollments.length) wrong.push(c.id + ' enrollments ' + enr + '≠' + c.enrollments.length);
        await btn('Contact Information').click();
        await go(`#client/${c.id}/services`);
        const pager = await text('.pager');
        if (!pager.includes('of ' + c.services.length)) wrong.push(c.id + ' services ' + pager);
        await go(`#client/${c.id}/providers`);
        const provs = new Set(c.instances.map((i) => i.provider)).size;
        if ((await count('.table[aria-label=Providers] .tr.is-row')) !== provs) wrong.push(c.id + ' providers');
        await go(`#client/${c.id}/program-info`);
        if (c.justice) {
          await pg.locator('.filter-pill').first().click();
          if ((await count('.table[aria-label="Case history"] .tr.is-row')) !== c.justice.cases.length) wrong.push(c.id + ' cases');
        } else if (!(await text('.empty-box')).includes('No court')) wrong.push(c.id + ' justice empty state');
      }
      check('names, IDs, contact, sources, counts for all 65 clients', wrong.length === 0, wrong.slice(0, 6));
    });

    await part('Sync between tabs', async () => {
      const pg2 = await ctx.newPage();
      await pg2.goto(BASE + '#my-action-items'); await pg2.waitForSelector('h1:has-text("Action Items")');
      await go('#my-action-items');
      await btn(/^Open \(/).click();
      const before = await pg2.getByRole('button', { name: /^Open \(/ }).innerText();
      await pg.locator('.feed-item input[type=checkbox]').first().click();
      await pg2.waitForTimeout(400);
      check('a change in one tab shows in the other', (await pg2.getByRole('button', { name: /^Open \(/ }).innerText()) !== before);
      await pg2.close();
    });

    await part('Upgrade from v2.x saved data', async () => {
      const db = await source();
      await pg.evaluate((old) => {
        old.version = 3;
        ['userId', 'staff', 'colabs', 'providers', 'canReset'].forEach((k) => delete old[k]);
        old.clients.forEach((c) => { delete c.sources; delete c.ssnFull; });
        const d = new Date(); const p = (n) => String(n).padStart(2, '0');
        old.notes.unshift({ id: 'kept', clientId: 'c1', date: p(d.getMonth() + 1) + '/' + p(d.getDate()) + '/' + d.getFullYear(), edited: false, restricted: false, tag: 'PERSONAL', author: 'u1', text: 'Written in v2.1' });
        localStorage.setItem('asc519.db', JSON.stringify(old));
      }, db);
      await go('#client/c1/case-notes');
      await reload();
      await pg.waitForSelector('#all-notes-h');
      check('notes written in v2.1 are kept', (await count('text=Written in v2.1')) === 1);
      const after = await source();
      check('upgraded data gains the new fields', after.version === 6 && after.contacts.length > 0 && !!after.staff && !!after.clients[0].sources && !!after.clients[0].ssnFull && after.clients.every((c) => c.addresses && c.addresses.length >= 3));
    });

    await part('Upgrade from v3.0 saved data', async () => {
      const db = await source();
      await pg.evaluate((old) => {
        old.version = 4;
        old.clients.forEach((c) => { delete c.addresses; });
        const d = new Date(); const p = (n) => String(n).padStart(2, '0');
        old.notes.unshift({ id: 'kept3', clientId: 'c2', date: p(d.getMonth() + 1) + '/' + p(d.getDate()) + '/' + d.getFullYear(), edited: false, restricted: false, tag: 'PERSONAL', author: 'u1', text: 'Written in v3.0' });
        old.actions.find((a) => a.clientId === 'c2').text = 'Changed in v3.0';
        localStorage.setItem('asc519.db', JSON.stringify(old));
      }, db);
      await go('#client/c2/case-notes');
      await reload();
      await pg.waitForSelector('#all-notes-h');
      check('notes written in v3.0 are kept', (await count('text=Written in v3.0')) === 1);
      const after = await source();
      check('action item edits are kept', after.actions.some((a) => a.text === 'Changed in v3.0'));
      check('every client gains an address history', after.version === 6 && after.clients.every((c) => c.addresses && c.addresses.length >= 3));
      check('the same history as a fresh start', JSON.stringify(after.clients.find((c) => c.id === 'c9').addresses) === JSON.stringify(db.clients.find((c) => c.id === 'c9').addresses));
      await go('#client/c2/address-history'); await freshAddressPrefs(); await reload();
      check('and it shows', (await count('.addr-card')) === after.clients.find((c) => c.id === 'c2').addresses.length);
    });

    await part('Upgrade from v3.1 saved data', async () => {
      await go('#home'); await pg.waitForSelector('.asc-next-steps'); // Home's reads are done before the old data goes in
      const db = await source();
      await pg.evaluate((old) => {
        old.version = 5;
        delete old.contacts; delete old.contactSeq;
        old.colabs = old.colabs.filter((c) => c.id !== 'ASC');
        old.clients = old.clients.filter((c) => c.id !== 'c65');
        old.clients.forEach((c) => { c.colabs = c.colabs.filter((x) => x !== 'ASC'); });
        old.actions.find((a) => a.clientId === 'c4').text = 'Changed in v3.1';
        localStorage.setItem('asc519.db', JSON.stringify(old));
      }, db);
      await reload();
      const after = await source();
      check('gains ASC: the CoLab, Jayden Ruiz and past contacts', after.version === 6 && after.colabs.some((c) => c.id === 'ASC') && after.clients.some((c) => c.id === 'c65') && after.contacts.length === db.contacts.length);
      check('earlier edits are kept', after.actions.some((a) => a.text === 'Changed in v3.1'));
      check('other records are untouched', JSON.stringify(after.clients.find((c) => c.id === 'c9').addresses) === JSON.stringify(db.clients.find((c) => c.id === 'c9').addresses));
    });

    await part('Reset sample data', async () => {
      await go('#home');
      const kept = await source();
      await btn('Reset sample data').click();
      await pg.waitForSelector('.toast:has-text("Sample data reset")');
      await pg.waitForSelector('h1.is-welcome');
      const db = await source();
      check('restores the sample data at once, no confirm step', !db.notes.some((n) => n.text === 'Written in v2.1') && db.reports.length === 0);
      check('clears saved choices', (await pg.evaluate(() => localStorage.getItem('asc519.prefs'))) === '{}');
      await pg.locator('.toast').getByRole('button', { name: 'Undo' }).click();
      await pg.waitForSelector('.toast:has-text("Your changes are back")');
      check('Undo puts your data back', (await source()).notes.some((n) => n.text === 'Written in v2.1') && (await source()).notes.length === kept.notes.length);
      await btn('Reset sample data').click();
      await pg.waitForSelector('.toast:has-text("Sample data reset")');
    });
  }

  if (api) {
    await part('Loading and error states', async () => {
      await ctx.route('**/api/clients/c9', (r) => setTimeout(() => r.continue(), 900));
      await pg.goto(BASE + '#client/c9/overview');
      await pg.reload();
      await pg.waitForSelector('.skeleton:has-text("Loading client")', { state: 'attached', timeout: 2000 });
      check('slow loads show a loading state', true);
      await pg.waitForSelector('.client-head');
      await ctx.unroute('**/api/clients/c9');
      let fail = true;
      await ctx.route('**/api/clients/c10', (r) => (fail ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Database unavailable"}' }) : r.continue()));
      await go('#client/c10/overview');
      await pg.reload();
      await pg.waitForSelector('.load-error');
      check('a failed load explains itself', (await text('.load-error')).includes('Database unavailable'));
      fail = false;
      await btn('Try again').click();
      await pg.waitForSelector('.client-head');
      check('Try again recovers', true);
      await ctx.route('**/api/action-items/*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Write failed."}' }));
      const box = pg.locator('aside.panel .task input[type=checkbox]').first();
      if (await box.count()) {
        const was = await box.isChecked();
        await box.click();
        await pg.waitForSelector('.toast.is-error');
        check('a failed save is rolled back', (await box.isChecked()) === was);
        check('and says it was not saved', (await text('.toast')).includes('not saved'));
      }
      await ctx.unroute('**/api/action-items/*');
      await ctx.route('**/api/session', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Service down"}' }));
      await pg.goto(BASE + '#home');
      await pg.reload();
      await pg.waitForSelector('.load-error');
      check('app-level error when the session fails', (await text('.load-error')).includes('Service down'));
      await ctx.unroute('**/api/session');
      await btn('Try again').click();
      await pg.waitForSelector('h1.is-welcome');
      check('Try again recovers the whole app', true);
    });
  }

  // ---------------------------------------------------------------- ASC (v4)
  const ASC = await import('../src/data/asc.js');
  await part('ASC: rules', async () => {
    check('7 business days skip the weekend', ASC.addBusinessDays('2026-11-13', 7) === '2026-11-24' && ASC.addBusinessDays('2026-11-04', 7) === '2026-11-13');
    check('90 days lands on a weekday', ASC.addDaysOnWeekday('2026-11-04', 90) === '2027-02-02' && ASC.addDaysOnWeekday('2026-11-04', 3) === '2026-11-09');
    check('units: 15-minute increments, rounded up', ASC.unitsFor(0) === 0 && ASC.unitsFor(7) === 1 && ASC.unitsFor(15) === 1 && ASC.unitsFor(16) === 2 && ASC.unitsFor(30) === 2 && ASC.unitsFor(31) === 3 && ASC.unitsFor(60) === 4);
    check('minute ranges are whole units', Object.values(ASC.MIN_RANGES).map((r) => ASC.unitsFor(r.min) === r.units).every(Boolean) && Object.values(ASC.MIN_RANGES).map((r) => r.units).join() === '1,2,3');
    check('service codes', ASC.serviceCode('Benefit Assistance · T1016BA') === 'T1016BA' && ASC.serviceCode('Casefinding [code TBD]') === '[TBD]');
    check('placeholders are hidden on screen', ASC.shown('Telephone [code TBD]') === 'Telephone' && ASC.shown('Allegheny Link') === 'Allegheny Link');
    // v5.15: the service strings come from data/service-strings.json
    const SVC = JSON.parse(fs.readFileSync(new URL('../data/service-strings.json', import.meta.url), 'utf8'));
    check('the service strings are read from the JSON file', ASC.SERVICE_TYPES.join('|') === SVC.services.map((g) => g.type).join('|') && ASC.SERVICE_LIST.length === SVC.services.reduce((n, g) => n + ((g.subtypes || []).length || 1), 0) && ASC.PLACES.join('|') === SVC.places.join('|'));
    check('codes and record ids come from it too', ASC.SERVICE_CODES['Benefit Assistance'] === 'T1016BA' && ASC.serviceRecord('Benefit Assistance', 'MA').id === SVC.services.find((g) => g.type === 'Benefit Assistance').subtypes.find((x) => x.name === 'MA').id);
    // v4.0 data upgrades: old outcome names, safety answers and screening answers
    const B = await import('../src/data/backend-asc.js');
    const old = await source();
    old.ascModel = 1;
    const k0 = old.contacts.find((k) => k.status === 'closed');
    k0.needs[0].outcome = 'Keep open with a follow-up'; k0.intake.safety = 'Asked: no danger now'; k0.screening.mh = 'Prefers not to say';
    old.staff.forEach((x) => { delete x.role; });
    B.listContacts(old);
    check('v4.0 answers upgrade to the new names', k0.needs[0].outcome === 'Still open' && k0.intake.safety === 'No' && k0.screening.mh === 'Unknown' && Array.isArray(k0.corrections));
    check('staff gain roles', old.staff.find((x) => x.id === 'u4').role === 'ASC Supervisor' && old.staff.find((x) => x.id === 'u1').role === 'ASC Coordinator');
  });

  const until = async (fn, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await pg.waitForTimeout(150); } return fn(); };
  const contactId = () => (pg.url().match(/#asc\/contact\/([^/]+)/) || [])[1];
  const contactOf = async (id) => (await source()).contacts.find((k) => k.id === id);
  const opt = (group, name) => pg.locator(`[aria-labelledby="${group}"]`).getByRole('button', { name, exact: true });
  // Time spent: a range, or Custom with exact minutes.
  // v5.11: time is logged in Wrap Up for each service string. setTime sets it there for one service (on Wrap Up);
  // setMin sets it for the service a piece of help uses, going to Wrap Up and back to the step it started on.
  // v5.13: rows are added by hand. timeRow finds the first row for a service string; addTime adds one.
  const rowIndex = async (service) => pg.evaluate((sv) => [...document.querySelectorAll('li.asc-time select[id$="-svc"]')].findIndex((e) => e.value === sv), service);
  const rowOf = async (service) => { const i = await rowIndex(service); return i < 0 ? null : pg.locator('li.asc-time').nth(i); };
  const addTime = async (service, subtype) => {
    await pg.click('#asc-time-add'); await pg.waitForTimeout(300);
    const row = pg.locator('li.asc-time').last();
    if (service && service !== ASC.SERVICES[0]) { await row.locator('select[id$="-svc"]').selectOption(service); await pg.waitForTimeout(300); }
    if (ASC.subtypesOf(service || ASC.SERVICES[0]).length) { await row.locator('select[id$="-sub"]').selectOption(subtype || ASC.subtypesOf(service)[0]); await pg.waitForTimeout(300); }
    return row;
  };
  const setTime = async (service, min) => {
    let row = await rowOf(service);
    if (!row) row = await addTime(service);
    const range = { 15: 'Under 15 min', 30: '15–30 min', 45: '30–45 min' }[min];
    const group = row.locator('.asc-min-row [role="group"]').first();
    if (range) { await group.getByRole('button', { name: range }).click(); await pg.waitForTimeout(250); return row; }
    if ((await group.getByRole('button', { name: 'Custom' }).getAttribute('aria-pressed')) !== 'true') { await group.getByRole('button', { name: 'Custom' }).click(); await pg.waitForTimeout(150); }
    await row.locator('input[type="number"]').fill(String(min)); await pg.waitForTimeout(250);
    return row;
  };
  // setMin: logs time for the service a piece of help names (Intake when it names none), from Wrap Up, then goes back.
  const setMin = async (ixId, min) => {
    const back = pg.url();
    const k = await contactOf(contactId());
    const x = k.interactions.find((y) => y.id === ixId) || {};
    const service = ASC.SERVICES.indexOf(x.type) >= 0 ? x.type : 'Intake';
    if (!back.endsWith('/wrap-up')) { await pg.locator('.asc-step[href$="/wrap-up"]').click(); await pg.waitForSelector('#h-time'); }
    await setTime(service, min);
    await pg.waitForTimeout(500);
    if (!back.endsWith('/wrap-up')) { await pg.locator('.asc-step[href$="/intake"]').click(); await pg.waitForSelector('#h-needs'); }
  };
  // v5.3: a finished need folds once you move on; Edit opens it again.
  const openNeed = async (needId) => {
    const sel = pg.locator('#out-' + needId);
    if (!(await sel.isVisible())) { await pg.locator('.asc-need-card', { has: sel }).getByRole('button', { name: /^Edit/ }).click(); await pg.waitForTimeout(150); }
    return sel;
  };
  // Help given goes under a need on Intake (v5); typing a resource saves it. Returns its id.
  const addIx = async (what, needIndex = 0) => {
    await pg.click('#help-add-' + needIndex); await pg.waitForTimeout(100);
    const id = await pg.locator('.asc-help.is-draft input[id$="-what"]').last().getAttribute('id');
    await pg.fill('#' + id, what); await pg.waitForTimeout(300);
    return id.replace(/^ix-|-what$/g, '');
  };
  let logSeq = 70000;
  const fillIntake = async () => {
    if (await count('#asc-logid')) await pg.fill('#asc-logid', 'CL-' + (logSeq++));
    await opt('q-safety', 'No').click(); await btn('Parent or guardian', true).click(); await btn('Child, 0–17', true).click();
    await pg.fill('#asc-story', 'Calling about her son, 6. Sent home from school twice this week.');
    for (const [q, a] of [['mh', 'Yes'], ['ph', 'No'], ['house', 'Yes, stable'], ['food', 'Sometimes'], ['su', 'No']]) await opt('q-' + q, a).click();
    await btn('Medical Assistance or HealthChoices', true).click(); await btn('School', true).click();
  };
  // v5.13: Type is a two-way switch in the header
  const setType = async (kind) => { await pg.locator('.client-head #asc-type').getByRole('button', { name: kind === 'person' ? 'In-person' : 'Phone' }).click(); await pg.waitForTimeout(400); };
  const typeIs = async () => ((await pg.locator('.client-head #asc-type [aria-pressed="true"]').innerText()).trim() === 'In-person' ? 'person' : 'phone');
  // v5.11: one way in; in person is the Type in the header.
  const newCall = async (kind = 'phone') => {
    await pg.locator('.page-tools').getByRole('button', { name: 'New Contact' }).click();
    await pg.waitForSelector('#asc-logid');
    if (kind === 'person') { await setType('person'); await pg.waitForSelector('#asc-site'); }
    return contactId();
  };

  await part('ASC: Contacts', async () => {
    await go('#asc');
    check('Contacts is its own page in the sidebar', (await text('h1')).includes('Contacts') && (await pg.title()) === 'Contacts · ASC' && (await text('.side-link[aria-current="page"]')) === 'Contacts');
    const db = await source();
    await pg.locator('.view-bar').getByRole('link', { name: /All Contacts/ }).click();
    await pg.waitForTimeout(150);
    check('each view is its own address, and the sidebar agrees', pg.url().endsWith('#asc/all') && (await text('.side-sublink[aria-current="page"]')) === 'All Contacts');
    check('lists every contact', (await count('.table[aria-label="ASC contacts"] .tr.is-row')) === Math.min(10, db.contacts.length));
    check('contact type and coordinator have their own sortable columns', (await count('.table[aria-label="ASC contacts"] .th button:has-text("Contact type")')) === 1 && (await count('.table[aria-label="ASC contacts"] .th button:has-text("Coordinator")')) === 1);
    const statuses = await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row .td:nth-child(6)').allInnerTexts();
    check('events show In progress, Open tasks, Complete or Abandoned', statuses.length > 0 && statuses.every((t) => ['In progress', 'Open tasks', 'Complete', 'Abandoned'].some((s) => t.startsWith(s))) && statuses.some((t) => t.startsWith('Open tasks')) && statuses.some((t) => t.startsWith('Complete')));
    const maria = pg.locator('.table[aria-label="ASC contacts"] .tr.is-row', { hasText: 'EV-26-000142' });
    check('a closed event with a need left open has Open tasks', (await maria.locator('.status').innerText()).startsWith('Open tasks'));
    check('phone events show their Call Log ID', (await maria.innerText()).includes('Call Log CL-4417-2342'));
    await pg.selectOption('#asc-type', 'person');
    const types = await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row .td:nth-child(4)').allInnerTexts();
    check('filter by contact type', types.length === db.contacts.filter((k) => k.channel === 'person').length && types.every((t) => t.includes('In person')));
    await pg.selectOption('#asc-type', '');
    await pg.selectOption('#asc-worker', 'u2');
    const workers = await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row .td:nth-child(5)').allInnerTexts();
    check('filter by coordinator', workers.length > 0 && workers.every((t) => t === 'Dana Whitfield'));
    await pg.selectOption('#asc-worker', '');
    await btn('Coordinator').click();
    const sorted = await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row .td:nth-child(5)').allInnerTexts();
    check('sort by coordinator', sorted.join('|') === [...sorted].sort().join('|'));
    await btn('Started').click();
    for (const page of ['#home', '#asc/next', '#my-action-items', '#my-case-notes', '#starred-clients', '#asc/closeouts']) {
      await go(page);
      check('start buttons on ' + page, (await count('.page-tools button:has-text("New Contact")')) === 1);
    }
    await go('#client/c4/overview');
    check('and on a client’s profile, starting with them', (await count('.topbar button:has-text("New Contact")')) === 1);
    await go('#home');
  });

  let kid = '';
  await part('ASC: intake', async () => {
    await go('#asc');
    kid = await newCall();
    check('a new contact opens on Intake', !!kid && pg.url().endsWith('/intake'));
    const k = await contactOf(kid);
    check('it has an event ID; the Call Log ID is typed in the header, and starts blank', /^EV-26-\d{6}$/.test(k.ref) && (await text('.client-head')).includes(k.ref) && k.logId === '' && (await count('.client-head #asc-logid')) === 1 && (await pg.inputValue('#asc-logid')) === '');
    check('two tabs: Contact Content and Wrap Up (v5.13)', (await pg.locator('.asc-step').allInnerTexts()).map((t) => t.replace(/\d/g, '').trim()).join('|') === 'Contact Content|Wrap Up');
    check('no call chip or clock in the top bar; the type is with the IDs, as a select (v5.11)', (await count('.asc-live')) === 0 && (await typeIs()) === 'phone' && (await count('.client-head #asc-type select')) === 0 && (await count('.asc-channel .asc-live-change')) === 0);
    check('a pinned progress bar: what’s done and what’s left', (await pg.locator('.asc-progress .asc-prog').allInnerTexts()).map((t) => t.split('\n')[0].trim()).join('|') === 'Call Log ID|Safety|Caller|Client|Needs|Consent' && (await count('.asc-prog-next')) === 0 && (await count('.x3-bar .asc-progress')) === 1);
    check('the header: IDs, who, and the event status', (await count('.client-head .tag')) === 1 && (await text('.client-head .status')) === 'In progress' && !(await text('.client-head')).includes('saved'));
    check('History is hidden until there is history', (await count('.topbar button:has-text("History")')) === 0);
    check('no Returning Caller button: one search finds them', (await count('#asc-btn-look')) === 0 && (await count('#i-other')) === 1 && (await text('label[for="i-other"]')) === 'Phone or event ID');
    check('Call Dropped is one step away', (await count('.topbar button:has-text("Call Dropped")')) === 1);
    check('ages: transition-age youth is its own group, no overlap', (await pg.locator('[aria-labelledby="h-age"] button').allInnerTexts()).map((x) => x.trim()).join('|') === 'Child, 0–17|Transition-age youth, 18–25|Adult, 26–59|Older adult, 60+|Not sure');
    check('age groups by date of birth', ASC.ageGroupFor('03/14/2020', new Date(2026, 10, 24)) === 'Child, 0–17' && ASC.ageGroupFor('2008-11-24', new Date(2026, 10, 24)) === 'Transition-age youth, 18–25' && ASC.ageGroupFor('2000-11-25', new Date(2026, 10, 24)) === 'Transition-age youth, 18–25' && ASC.ageGroupFor('2000-11-24', new Date(2026, 10, 24)) === 'Adult, 26–59' && ASC.ageGroupFor('1966-11-24', new Date(2026, 10, 24)) === 'Older adult, 60+');
    for (const who of ['The client', 'Provider for their client', 'Other']) {
      await opt('h-caller', who).click();
      check('caller details under “' + who + '”', who === 'The client' ? (await count('#asc-caller-first')) === 0
        : (await count('#asc-caller-first')) === 1 && (await count('#asc-caller-last')) === 1 && (await count('#asc-caller-phone')) === 1 && (await text('label[for="asc-caller-rel"]')) === ASC.CALLER_RELATION[who]);
      check('“don’t share client information” ' + (who === 'The client' ? 'isn’t shown when the client calls' : 'when someone else calls'), (await count('.asc-privacy')) === (who === 'The client' ? 0 : 1));
    }
    await opt('h-caller', 'Other').click();
    check('and none when nothing is chosen', (await count('#asc-caller-first')) === 0 && (await count('.asc-privacy')) === 0);
    check('no notes-about-the-caller field (v5.15)', (await count('#asc-caller-detail')) === 0);
    await pg.click('#i-search');
    check('the search needs something to go on', (await count('text=Enter a name, date of birth, phone number or event ID.')) === 1);
    await pg.fill('#i-other', '(412) 555-0142'); await pg.click('#i-search');
    await pg.waitForSelector('.asc-result-group');
    check('a callback number finds them in MCI', (await text('.asc-results')).includes('Jayden Ruiz') && (await text('.asc-results')).includes('In MCI'));
    check('and the earlier calls that never got a record', (await text('.asc-results')).includes('Earlier calls with no record') && (await text('.asc-results')).includes('EV-26-000142') && (await text('.asc-results')).includes('EV-26-000097'));
    await pg.fill('#i-other', 'EV-26-000142'); await pg.click('#i-search');
    await pg.waitForSelector('.asc-result-group');
    check('an event ID finds that event', (await text('.asc-results')).includes('Event EV-26-000142'));
    await pg.locator('.asc-result-group', { hasText: 'Event EV-26-000142' }).getByRole('button', { name: 'Tie to This Call' }).click();
    await pg.waitForTimeout(400);
    check('tying doesn’t pop anything open', (await count('.modal')) === 0);
    await btn('History', true).click();
    await pg.waitForSelector('.modal .asc-open', { timeout: 15000 });
    check('History shows what’s still open first', (await text('.modal .asc-open')).includes('Mental health services for a child'));
    check('and both earlier contacts', (await count('.modal .asc-event')) === 2 && (await text('.modal')).includes('Dana Whitfield'));
    await btn('Done', true).click();
    check('History shows once there is some', (await count('.topbar button:has-text("History")')) === 1);
    check('the tie shows on Intake', (await text('.asc-view .notice.is-info')).includes('EV-26-000142'));
    await fillIntake();
    await pg.fill('#asc-caller-first', 'Maria'); await pg.fill('#asc-caller-last', 'Ruiz'); await pg.fill('#asc-caller-rel', 'Mother'); await pg.fill('#asc-caller-phone', '412-555-0100');
    check('consent starts not captured, with a reminder', !(await pg.isChecked('#asc-consent')) && (await pg.locator('section[aria-labelledby="h-consent"] .infotip-pop').textContent()).includes('don’t share their details'));
    check('opting in waits for a client', (await count('#asc-optin')) === 0 && (await text('section[aria-labelledby="h-consent"]')).includes('find the client first') && (await pg.locator('section[aria-labelledby="h-consent"] .infotip-pop').textContent()).includes('Unconfirmed'));
    // Three-column trial: the explanations sit behind the info button
    await pg.click('section[aria-labelledby="h-consent"] .infotip-btn');
    check('the info button shows the explanation', await pg.locator('section[aria-labelledby="h-consent"] .infotip-pop').isVisible() && (await pg.getAttribute('section[aria-labelledby="h-consent"] .infotip-btn', 'aria-expanded')) === 'true');
    await pg.keyboard.press('Escape');
    check('Escape hides it and returns focus to the button', await pg.locator('section[aria-labelledby="h-consent"] .infotip-pop').isHidden() && (await pg.evaluate(() => document.activeElement.className)) === 'infotip-btn');
    await pg.check('#asc-consent'); await pg.waitForTimeout(300);
    check('consent: who gave it, the caller by default when someone else is calling', (await opt('h-consent-by', 'The caller, Maria Ruiz').getAttribute('aria-pressed')) === 'true');
    await pg.fill('#asc-found-detail', 'Counselor at his school');
    check('a detail box under how they found us', (await text('label[for="asc-found-detail"]')).startsWith('Which school'));
    check('contact info, with preferred language and interpreter always shown', (await count('#asc-reach-phone')) === 1 && (await count('#asc-demo-language')) === 1 && (await count('[aria-labelledby="asc-interp-l"]')) === 1 && (await count('#asc-demo-gender')) === 0);
    await pg.fill('#asc-reach-zip', '15210');
    await pg.selectOption('#asc-demo-language', 'Spanish');
    await pg.locator('[aria-labelledby="asc-interp-l"]').getByRole('button', { name: 'Yes', exact: true }).click();
    await btn('Show Demographics', true).click();
    check('the rest of the demographics are behind a toggle', (await count('#asc-demo-gender')) === 1 && (await count('#asc-demo-race')) === 1);
    await btn('Hide Demographics', true).click();
    check('screening answers are Yes, No and Unknown', (await pg.locator('[aria-labelledby="q-mh"] button').allInnerTexts()).map((x) => x.trim()).join() === 'Yes,No,Unknown');
    check('healthcare coverage is a Quality of Life question, with the same answers', (await text('#q-cov')) === 'Do they have healthcare coverage?' && (await pg.locator('#h-screen').locator('xpath=ancestor::section[1]').locator('[aria-labelledby="q-cov"] button').allInnerTexts()).map((x) => x.trim()).join('|') === ASC.COVERAGE.join('|'));
    check('a concern adds its need straight away', (await count('.asc-need-card')) === 2 && (await text('.asc-needs')).includes('Food or other benefits'));
    check('each need can take the help given for it', (await count('#help-add-0')) === 1 && (await count('#help-add-1')) === 1 && (await text('#help-add-0')) === 'Add What You Did');
    await pg.waitForTimeout(900);
    check('Intake isn’t done until each need has its help, time and outcome', (await count('.asc-step-num.is-done')) === 0 && (await text('.asc-progress')).includes('Outcomes: 2 to go'));
    await reload(); await pg.waitForSelector('.asc-safety');
    check('answers are saved', (await pg.inputValue('#asc-story')).startsWith('Calling about her son') && (await btn('School', true).getAttribute('aria-pressed')) === 'true' && (await pg.inputValue('#asc-logid')).startsWith('CL-'));
    const saved = await contactOf(kid);
    check('in the data', saved.screening.food === 'Sometimes' && saved.needs.length === 2 && saved.priorRefs.length === 2 && /^CL-\d+$/.test(saved.logId));
    check('details, contact info and demographics are saved on the contact', saved.intake.callerFirst === 'Maria' && saved.intake.callerLast === 'Ruiz' && saved.intake.callerRelation === 'Mother' && saved.intake.callerPhone === '412-555-0100' && saved.intake.consent === 'Yes' && saved.intake.consentBy === 'Caller' && !!saved.intake.consentAt && saved.intake.foundDetail === 'Counselor at his school' && saved.reach.zip === '15210' && saved.demo.language === 'Spanish' && saved.demo.interpreter === 'Yes' && saved.reach.phone === null);
  });

  await part('ASC: find the client, their summary, opting in', async () => {
    await pg.fill('#i-first', 'Jayden'); await pg.fill('#i-last', 'Ruiz'); await pg.fill('#i-other', '');
    await pg.click('#i-search');
    await pg.waitForSelector('.asc-result-group');
    check('MCI results show where each person stands with ASC', (await pg.locator('.asc-result-group', { hasText: 'In MCI' }).innerText()).includes('Not in ASC'));
    await btn('Select Jayden Ruiz', true).click();
    await pg.waitForSelector('#h-confirm');
    check('someone new to ASC: a look at their details first', (await text('.asc-card')).includes('Maria Ruiz') && (await text('.asc-card')).includes('HealthChoices (CCBH)') && (await text('.asc-card')).includes('Unconfirmed until they opt in'));
    await btn('Yes, It’s Them', true).click();
    await pg.waitForSelector('#h-summary');
    let db = await source();
    const k = db.contacts.find((x) => x.id === kid);
    const c = db.clients.find((x) => x.id === 'c65');
    check('the contact is on Jayden’s record', k.clientId === 'c65' && k.identity === 'matched' && k.identifiedIn === 'intake');
    check('he’s in ASC, but Unconfirmed until he opts in', c.colabs.includes('ASC') && !c.ascOptIn && (await text('.asc-client-line .status')) === 'Unconfirmed');
    check('earlier contacts tied by the call are his too', db.contacts.filter((x) => x.group === k.group).every((x) => x.clientId === 'c65'));
    check('their notes moved to his record', db.notes.filter((n) => n.clientId === 'c65' && n.tag === 'ASC').length >= 2);
    const link = pg.locator('#h-summary a');
    check('his name opens his profile in a new tab', (await link.getAttribute('target')) === '_blank' && (await link.getAttribute('href')) === '#client/c65/asc');
    // Three-column trial: no client summary in the notes column; what it said is in the form already
    check('no client summary in the notes column', (await count('.x3-side .asc-panel-summary')) === 0 && (await count('.x3-side #asc-story')) === 1);
    check('a need already on this call isn’t offered again', (await count('.asc-continue')) === 0);
    check('“don’t share” is pinned with the progress bar, so it stays in view', (await count('.x3-bar .asc-privacy')) === 1 && (await count('.asc-privacy')) === 1);
    await opt('h-cconf', 'Yes, Maria Ruiz').click(); await pg.waitForTimeout(300);
    check('confirming the guardian on file lifts it', (await count('.asc-privacy')) === 0);
    check('the header shows him', (await text('.client-head h1')) === 'Jayden Ruiz' && (await text('.topbar')).includes('Jayden Ruiz'));
    check('the client panel takes over', (await count('aside.panel .private-pill')) === 0 && (await text('aside.panel')).includes('Case Notes'));
    check('still two tabs', (await count('.asc-step')) === 2);
    check('a ZIP that matches what’s on file isn’t a new address', !c.addresses.some((a) => /^asc-/.test(a.id)));
    await pg.check('#asc-optin'); await pg.waitForTimeout(500);
    db = await source();
    check('opting in enrolls him: Active', !!db.clients.find((x) => x.id === 'c65').ascOptIn && (await text('.asc-client-line .status')) === 'Enrolled (Active)');
    await pg.uncheck('#asc-optin'); await pg.waitForTimeout(500);
    check('and unchecking it during the call takes it back', !(await source()).clients.find((x) => x.id === 'c65').ascOptIn);
    await pg.check('#asc-optin'); await pg.waitForTimeout(500);
  });

  await part('ASC: help given, and logging it for the state', async () => {
    check('no blank help until you add it', (await count('.asc-help')) === 0 && (await contactOf(kid)).interactions.length === 0);
    const a = await addIx('IBHS evaluation info', 0);
    check('a common resource fills in what was given', (await pg.inputValue('#ix-' + a + '-what')).includes('IBHS'));
    check('under the need it was for', (await contactOf(kid)).interactions[0].need === 'Mental health services for a child');
    const b = await addIx('211', 1);
    check('one piece of help per resource, each under its need', (await count('.asc-help')) === 2 && (await contactOf(kid)).interactions.length === 2 && (await contactOf(kid)).interactions[1].need === 'Food or other benefits');
    check('no state fields on Intake', (await count('#ix-' + a + '-type')) === 0 && (await count('#ix-' + a + '-place')) === 0);
    // The first need has an outcome from its help, so it folded when work moved to the second; open it again.
    check('the first need, finished, folded when work moved to the next', (await count('.asc-need-card.is-folded')) === 1);
    await openNeed((await contactOf(kid)).needs[0].id);
    const first = pg.locator('.asc-help').first();
    await first.getByRole('button', { name: 'Add Reminder' }).click();
    await first.locator('input.is-block').fill('Call Maria to confirm the IBHS appointment');
    await btn('Save Reminder', true).click();
    check('a reminder needs a due date', (await first.locator('[role=alert]').count()) === 1);
    await first.locator('input[type=date]').fill('2026-12-21');
    await btn('Save Reminder', true).click();
    await pg.waitForTimeout(600);
    check('the reminder shows on the help', (await first.locator('.asc-rem-list').innerText()).includes('Call Maria to confirm'));
    check('and in Action Items', (await text('aside.panel')).includes('Call Maria to confirm'));
    // v5.13: no service line on the help; services, their subtypes and time are added by hand in Wrap Up.
    check('no service, time or place on the help', (await count('#help-' + a + ' .asc-codes')) === 0 && (await count('#ix-' + a + '-type')) === 0 && (await count('[aria-labelledby="ix-' + a + '-time"]')) === 0 && (await count('#ix-' + a + '-place')) === 0);
    check('time isn’t tracked on Contact Content', !(await text('.asc-progress')).includes('Time'));
    await pg.locator('.asc-step[href$="/wrap-up"]').click(); await pg.waitForSelector('#h-time');
    check('Wrap Up starts with no services: they’re added by hand', (await count('li.asc-time')) === 0 && (await count('#asc-time-add')) === 1);
    const r1 = await addTime('Referral to BH Services', 'Children Psychosocial Rehabilitation');
    check('a row: service, its subtype, time and place of service (Telephone to start)', (await r1.locator('select[id$="-svc"]').inputValue()) === 'Referral to BH Services' && (await r1.locator('select[id$="-sub"]').inputValue()) === 'Children Psychosocial Rehabilitation' && (await r1.locator('select[id$="-place"]').inputValue()) === 'Telephone [code TBD]');
    check('placeholders aren’t shown in dropdowns', !(await r1.innerText()).includes('[code TBD]'));
    await setTime('Referral to BH Services', 20);
    const r2 = await addTime('Referral to BH Services', 'Concrete Goods');
    await r2.locator('.asc-min-row [role="group"]').getByRole('button', { name: 'Custom' }).click(); await pg.waitForTimeout(150);
    await r2.locator('input[type="number"]').fill('20'); await pg.waitForTimeout(700);
    check('each row shows its own units', (await r1.locator('.asc-units').innerText()) === '2 units' && (await r2.locator('.asc-units').innerText()) === '2 units');
    check('rows under one service string are combined: 40 minutes is 3 units, not 4', (await text('.asc-total')).includes('1 service · 3 units') && (await contactOf(kid)).time.length === 2);
    await addTime('Casefinding');
    const r3 = pg.locator('li.asc-time').last();
    await r3.getByRole('button', { name: /^Remove/ }).click(); await pg.waitForTimeout(500);
    check('a row can be removed, with Undo', (await count('li.asc-time')) === 2 && (await text('.toast')).includes('removed') && (await count('.toast [data-shortcut="undo"]')) === 1);
    await pg.locator('.asc-step[href$="/intake"]').click(); await pg.waitForSelector('#h-needs');
    check('back on Contact Content, both finished needs are folded to one line, with no time on them', (await count('.asc-need-card.is-folded')) === 2 && (await text('.asc-need-fold')).includes('Still open') && !/\d+ min/.test(await text('.asc-need-fold')));
    check('each need is finished on its card, with an outcome filled in from the help', (await pg.inputValue('#out-' + (await contactOf(kid)).needs[0].id)) === 'Still open' && (await pg.inputValue('#out-' + (await contactOf(kid)).needs[1].id)) === 'Connected');
    check('Intake is done once every need is', (await count('.asc-step-num.is-done')) === 1 && (await count('.asc-prog-next')) === 0);
    await pg.click('.asc-step[href$="/wrap-up"]');
    await pg.waitForSelector('#h-follow');
    // v5.13: a follow-up is scheduled or not, with a date and an optional note
    check('follow-up is a switch, off to start, with no permission question', !(await pg.locator('#asc-fsched').isChecked()) && (await pg.getAttribute('#asc-fsched', 'role')) === 'switch' && (await count('#asc-fdate')) === 0 && !(await text('section[aria-labelledby="h-follow"]')).includes('OK if we follow up'));
    await pg.click('#asc-fsched'); await pg.waitForTimeout(500);
    const d0 = await pg.inputValue('#asc-fdate');
    check('turning it on picks a weekday about a week out', /^\d{4}-\d{2}-\d{2}$/.test(d0) && !['Sat', 'Sun'].includes(ASC.weekday(d0)) && d0 > ASC.dayOf(new Date().toISOString()));
    await pg.fill('#asc-fnote', 'check the IBHS appointment'); await pg.waitForTimeout(900);
    let db = await source();
    let k = db.contacts.find((x) => x.id === kid);
    const link = k.links.find((l) => l.auto === 'scheduled');
    let fu = link && db.actions.find((x) => x.id === link.actionId);
    check('it makes one action item for you on that date, with the note', !!fu && fu.due === d0 && fu.tag === 'ASC' && fu.clientId === 'c65' && /^Follow up with \w+: check the IBHS appointment$/.test(fu.text) && fu.assignee === k.staff);
    await pg.fill('#asc-fdate', '2027-01-06'); await pg.waitForTimeout(700);
    db = await source(); fu = db.actions.find((x) => x.id === link.actionId);
    check('changing the date moves it', fu.due === '2027-01-06' && (await text('section[aria-labelledby="h-follow"]')).includes('01/06/2027'));
    check('the reminder is linked to its help', k.links.some((l) => l.ixId === k.interactions[0].id));
    await pg.click('#asc-fsched'); await pg.waitForTimeout(600);
    check('turning it off removes it', !(await source()).actions.some((x) => x.id === link.actionId) && (await count('#asc-fdate')) === 0);
    await pg.click('#asc-fsched'); await pg.waitForTimeout(600);
  });

  await part('ASC: wrap up and close', async () => {
    check('Wrap Up is a review: each need with its outcome and help', (await text('#h-wneeds')).includes('Review') && (await pg.locator('.asc-review-out').allInnerTexts()).join('|') === 'Still open|Connected' && (await count('.asc-review-help li')) === 2 && (await count('.asc-review select')) === 0);
    check('the state table is behind Show What’s Sent', (await count('.table[aria-label="What goes to the state"]')) === 0);
    await btn('Show What’s Sent', true).click();
    check('the state table has one row per service string, not per piece of help', (await count('.table[aria-label="What goes to the state"] .tr.is-row')) === 1 && (await text('.table[aria-label="What goes to the state"]')).includes('3'));
    check('no summary note preview in Wrap Up (v5.15)', (await count('.asc-note-preview')) === 0 && (await btn('Preview the Summary Note', true).count()) === 0);
    check('one list of what to check, each with a way to it', (await count('.asc-checks li')) >= 1 && (await count('.asc-checks li.is-error button, .asc-checks li.is-warn button')) === (await count('.asc-checks li.is-error, .asc-checks li.is-warn')));
    let kk = await contactOf(kid);
    await pg.locator('.asc-review > li').nth(1).getByRole('button', { name: /^Change/ }).click();
    await pg.waitForTimeout(300);
    check('Change goes back to that need on Intake', pg.url().endsWith('/intake'));
    const sel1 = pg.locator('#out-' + kk.needs[1].id);
    check('outcomes say why', (await pg.locator('.asc-suggested').allInnerTexts()).join('|').includes('Warm transfer to 211'));
    check('short outcome names', (await sel1.locator('option').allInnerTexts()).join() === 'Choose an outcome,Still open,Info given,Connected,Handed off,Sent to crisis,Couldn’t help,Declined');
    await sel1.selectOption(''); await pg.waitForTimeout(400);
    check('clearing one keeps it clear', (await sel1.inputValue()) === '');
    await pg.click('.asc-step[href$="/wrap-up"]'); await pg.waitForSelector('#h-wneeds');
    check('a need with no outcome is listed as missing, but closing isn’t blocked', (await text('.asc-foot')).includes('You can still close') && (await text('.asc-review')).includes('No outcome yet')
      && (await text('.asc-checks')).includes('No outcome for') && !(await pg.locator('.asc-foot .btn-primary').isDisabled()));
    await pg.locator('.asc-review > li', { hasText: 'No outcome yet' }).getByRole('button', { name: /^Change/ }).click();
    await pg.waitForTimeout(300);
    check('and Change lands on that outcome', (await pg.evaluate(() => document.activeElement.id)) === 'out-' + kk.needs[1].id);
    await sel1.selectOption('Connected');
    await pg.click('.asc-step[href$="/wrap-up"]'); await pg.waitForSelector('#h-wneeds');
    await btn('Close Contact', true).click();
    await pg.waitForSelector('.asc-closed');
    const k = await contactOf(kid);
    check('the contact is closed', k.status === 'closed' && k.closedKind === 'client' && !!k.endedAt);
    {
      const db5 = await source();
      const open5 = k.needs.filter((n) => n.outcome === 'Still open');
      const items5 = db5.actions.filter((a) => a.need && a.need.contactId === k.id);
      check('each need left open became an action item for the coordinator (v5.5)', open5.length > 0 && items5.length === open5.length && items5.every((a) => a.assignee === k.staff && a.tag === 'ASC' && /^Follow up on open need: /.test(a.text) && !a.done));
      check('the summary note has no call length', !/\(\d+ min\)/.test(db5.notes.find((n) => n.clientId === 'c65' && n.text.includes(k.ref)).text));
    }
    check('with a reminder still open, the event has Open tasks', (await text('.client-head .status')) === 'Open tasks');
    check('the summary says it is ready to report', (await text('.asc-summary')).includes('Ready for state reporting'));
    const auto = (await source()).notes.find((n) => n.clientId === 'c65' && n.tag === 'ASC' && n.text.includes(k.ref));
    check('closing saves an automatic summary on the client’s record', !!auto && /^ASC phone call summary, /.test(auto.text) && auto.text.includes('Outcome: still open') && auto.text.includes('Follow-up:') && auto.text.includes('Call Log ID ' + k.logId));
    check('the panel shows it straight away', (await text('aside.panel')).includes('ASC phone call summary') && (await text('.asc-summary')).includes('Summary saved as a case note'));
    check('the next contact starts from here', (await count('.asc-view [aria-label="Start the next contact"] button')) === 1);
    check('a coordinator can’t edit a closed contact', (await count('text=Edit Closed Contact')) === 0);
    await go('#client/c65/asc');
    await pg.waitForSelector('.asc-history');
    check('Jayden’s ASC tab shows his contacts and status', (await count('.asc-event')) === 3 && (await text('.asc-tab-cards')).includes('Enrolled (Active)') && (await text('.asc-tab-cards')).includes('Opted in'));
    check('flags sit left of enrollment, from what he reported', (await count('.asc-tab-cards .info-card')) === 2 && (await pg.locator('.asc-tab-cards .info-card').first().innerText()).includes('Food access'));
    await btn('Show Full Record', true).first().click();
    check('the full record opens on request, with the screening', (await text('.asc-record')).includes('Sometimes') && (await text('.asc-record')).includes('Mental health'));
    // v5.15: the overview shows no step-by-step log; it's still kept with the contact
    check('no step-by-step log in the overview', (await count('.asc-record .asc-log')) === 0 && !(await text('.asc-record')).includes('step by step'));
    const log = ((await source()).contacts.find((x) => x.ref === k.ref).log || []).map((l) => l.text);
    check('the log is still kept with the contact', log[0].includes('Started a phone call') && log.some((l) => l.includes('Call Log ID: CL-')) && log.some((l) => l.includes('Matched Jayden Ruiz in MCI')) && log.some((l) => l.includes('Interaction added') && l.includes('IBHS')) && log.some((l) => l.includes('Closed the contact')));
    check('typing is one line, not one per keystroke', log.filter((l) => l.includes('Call notes')).length === 1);
    await go('#client/c65/services');
    check('ASC shows on the Services tab', (await text('.table[aria-label="Services"]')).includes('Administrative Service Coordination'));
    await go('#client/c2/overview');
    check('the ASC tab only shows for clients in ASC', (await count('.tabs a[href$="/asc"]')) === ((await source()).clients.find((c) => c.id === 'c2').colabs.includes('ASC') ? 1 : 0));
  });

  await part('ASC: anonymous, in person', async () => {
    await go('#asc');
    const id = await newCall('person');
    // v5.11: in person is the Type; no Call Log ID or Visit ID, and the provider where it happened is typed in.
    check('Type is a switch: Phone or In-person', JSON.stringify((await pg.locator('.client-head #asc-type button').allInnerTexts()).map((t) => t.trim())) === '["Phone","In-person"]' && (await typeIs()) === 'person');
    check('in person has no Call Log ID or Visit ID, and asks for the provider', (await count('#asc-logid')) === 0 && !(await text('.client-head')).includes('Visit ID') && (await pg.inputValue('#asc-site')) === '' && (await pg.locator('label[for="asc-site"]').innerText()) === 'Provider');
    check('the provider is in the progress list', (await text('.asc-prog')).includes('Provider'));
    check('no desk steps on Intake (hidden for the MVP)', (await count('#h-onsite')) === 0 && (await count('#h-where')) === 0 && (await count('#h-privacy')) === 0);
    check('the provider field offers names from the directory', (await count('#asc-site-list option')) > 5);
    await pg.fill('#asc-site', 'Mercy Behavioral Health');
    check('the provider is saved', await until(async () => (await contactOf(id)).site === 'Mercy Behavioral Health'));
    await fillIntake();
    await btn('Stay Anonymous', true).click();
    await pg.fill('#a-name', 'Rae');
    await addIx('MATP', 0);
    await btn('Add New Case Note', true).click();
    await pg.fill('#k-note-draft', 'Met at the front desk. Will come back Tuesday.');
    await pg.locator('aside.panel').getByRole('button', { name: 'Save' }).click();
    await pg.waitForTimeout(500);
    let k = await contactOf(id);
    check('anonymous notes stay on the contact', k.notes.length === 1 && k.anon.name === 'Rae' && !k.clientId);
    const hid = k.interactions[0].id;
    check('a piece of help has no service line, time or place', (await count('#help-' + hid + ' .asc-codes')) === 0 && !(await text('#help-' + hid)).includes('Under 15 min') && (await count('#ix-' + hid + '-place')) === 0);
    await pg.locator('.asc-step[href$="/wrap-up"]').click(); await pg.waitForSelector('#h-time');
    await addTime('Benefit Assistance', 'MA');
    check('in person, place of service defaults to Office', (await pg.locator('li.asc-time select[id$="-place"]').first().inputValue()) === 'Office [code TBD]');
    await setTime('Benefit Assistance', 15);
    await pg.locator('.asc-step[href$="/intake"]').click(); await pg.waitForSelector('#h-needs');
    await setType('phone'); await pg.waitForTimeout(200);
    k = await contactOf(id);
    check('switching to Phone: the Call Log ID comes back, the provider goes, and time logged as Office becomes Telephone', (await pg.inputValue('#asc-logid')) === '' && (await count('#asc-site')) === 0 && k.site === '' && k.time[0].place === 'Telephone [code TBD]');
    await setType('person'); await pg.waitForTimeout(200);
    k = await contactOf(id);
    check('and back: Office again, and the provider asked for again', k.time[0].place === 'Office [code TBD]' && (await pg.inputValue('#asc-site')) === '');
    await pg.fill('#asc-site', 'Mercy Behavioral Health'); await pg.waitForTimeout(500);
    await (await openNeed(k.needs[0].id)).selectOption('Info given'); await (await openNeed(k.needs[1].id)).selectOption('Handed off');
    await pg.waitForTimeout(400);
    await pg.click('.asc-step[href$="/wrap-up"]'); await pg.waitForSelector('#h-wneeds');
    await btn('Close Contact', true).click();
    await pg.waitForSelector('.asc-closed');
    const closed = await contactOf(id);
    check('closes as anonymous', closed.closedKind === 'anon' && (await text('.asc-summary')).includes('Anonymous'));
    check('the automatic summary stays on the anonymous contact, with where it happened and the time', closed.notes.length === 2 && /^ASC in person summary, /.test(closed.notes[0].text) && closed.notes[0].text.includes('In person at Mercy Behavioral Health.') && /Time: Benefit Assistance \(MA\), T1016BA, 15 min, 1 unit, office\./.test(closed.notes[0].text) && closed.notes[0].text.includes('Reference number'));
    check('the closed header shows the provider as text', (await text('.client-head')).includes('Mercy Behavioral Health') && (await count('#asc-site')) === 0 && (await count('.client-head #asc-type button')) === 0);
  });

  await part('ASC: in person without a provider', async () => {
    await go('#asc');
    const id = await newCall('person');
    await pg.locator('.asc-step[href$="/wrap-up"]').click(); await pg.waitForSelector('#h-check');
    check('Wrap Up lists the missing provider', (await text('#h-check')).includes('No provider for this in-person contact.') || (await text('section[aria-labelledby="h-check"]')).includes('No provider for this in-person contact.'));
    await btn('Close Contact', true).click(); await pg.waitForSelector('.asc-closed');
    check('closing without one marks it incomplete, and the provider can still be added', (await text('.asc-summary')).includes('Provider where it took place') && (await count('#asc-site')) === 1);
    await pg.fill('#asc-site', 'Steel Valley Recovery Center');
    check('added after closing', await until(async () => (await contactOf(id)).site === 'Steel Valley Recovery Center'));
  });

  await part('ASC: Call Log ID and dropped calls', async () => {
    await go('#asc');
    let id = await newCall();
    await opt('q-safety', 'No').click();
    await pg.locator('.asc-need-card').count();
    await pg.getByRole('link', { name: /Wrap Up/ }).click();
    await pg.waitForSelector('#h-check');
    check('without a Call Log ID, it’s listed as missing', (await pg.locator('.asc-checks li.is-error').first().innerText()).includes('No Call Log ID'));
    check('and the foot says it can still close, marked Closed incomplete', (await text('.asc-foot')).includes('Closed incomplete') && (await pg.getAttribute('.asc-foot .btn-primary', 'aria-describedby')) === 'asc-gaps');
    await pg.locator('.asc-checks li', { hasText: 'No Call Log ID' }).getByRole('button', { name: 'Show Me' }).click();
    await pg.waitForTimeout(300);
    check('Show Me lands on the field, in the header', (await pg.evaluate(() => document.activeElement.id)) === 'asc-logid');
    await pg.getByRole('link', { name: /Contact Content/ }).first().click(); await pg.waitForSelector('.asc-safety');
    await pg.getByRole('button', { name: 'Call Dropped' }).click();
    await pg.waitForSelector('#asc-dropped-title');
    check('Call Dropped: how it ended, and the Call Log ID it still needs', (await pg.locator('[aria-labelledby="d-reason"] button').allInnerTexts()).map((t) => t.trim()).join('|') === 'The call dropped|They hung up|Ended early for another reason' && (await count('#d-logid')) === 1);
    check('no number to call back, so no callback', (await count('#d-callback')) === 0 && (await text('.modal')).includes('reference number'));
    await btn('Close as Abandoned', true).click();
    check('the Call Log ID is required, even for a dropped call', (await text('#d-err')).includes('Call Log ID') && (await pg.evaluate(() => document.activeElement.id)) === 'd-logid');
    await opt('d-reason', 'They hung up').click();
    await pg.fill('#d-logid', 'CL-80001');
    await btn('Close as Abandoned', true).click();
    await pg.waitForSelector('.asc-closed');
    let k = await contactOf(id);
    check('it closes as Abandoned', k.status === 'closed' && k.closedKind === 'abandoned' && k.abandoned.reason === 'They hung up' && k.logId === 'CL-80001' && pg.url().endsWith('/wrap-up'));
    check('and says how it ended', (await text('.asc-closed')).includes('Ended early: they hung up') && (await text('.client-head .status')) === 'Abandoned');
    await go('#asc');
    id = await newCall();
    await pg.fill('#asc-logid', 'CL-80002');
    await btn('Parent or guardian', true).click();
    await pg.fill('#asc-caller-phone', '412-555-0177');
    await pg.waitForTimeout(700);
    await pg.getByRole('button', { name: 'Call Dropped' }).click();
    await pg.waitForSelector('#asc-dropped-title');
    check('with a number, a callback reminder is offered and checked', (await count('#d-logid')) === 0 && (await pg.isChecked('#d-callback')) && (await text('label:has(#d-callback)')).includes('412-555-0177'));
    await btn('Close as Abandoned', true).click();
    await pg.waitForSelector('.asc-closed');
    k = await contactOf(id);
    check('the callback is due today', k.closedKind === 'abandoned' && k.actions.some((a) => /^Call back /.test(a.text) && a.due === today()) && (await text('.asc-summary')).includes('Callback reminder'));
    const sum = k.notes.find((n) => /^ASC phone call summary/.test(n.text));
    check('the summary note says it ended early', !!sum && sum.text.includes('Ended early: the call dropped') && sum.text.includes('Call Log ID CL-80002'));
    await go('#asc/all');
    check('Abandoned in the Contacts list', (await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row', { hasText: k.ref }).locator('.status').innerText()) === 'Abandoned');
    // v5.2: Close Contact is never blocked. What's missing is shown, recorded, and taken off as it's added.
    await go('#asc');
    id = await newCall();
    await opt('q-safety', 'No').click();
    await pg.locator('.asc-add-needs .opt.is-add').first().click(); await pg.waitForTimeout(400);
    await pg.getByRole('link', { name: /Wrap Up/ }).click(); await pg.waitForSelector('#h-check');
    check('missing: the Call Log ID and an outcome', (await text('.asc-checks')).includes('No Call Log ID') && (await text('.asc-checks')).includes('No outcome for'));
    await btn('Close Contact', true).click();
    await pg.waitForSelector('.asc-closed');
    k = await contactOf(id);
    check('it closes anyway, with what’s missing recorded', k.status === 'closed' && k.incomplete && k.incomplete.logId === true && k.incomplete.outcomes.length === 1 && k.needs[0].outcome === 'Still open');
    check('the closed screen says Closed incomplete and what’s missing', (await text('.asc-summary')).includes('Closed incomplete') && (await text('.asc-summary')).includes('Call Log ID') && (await text('.asc-summary')).includes('kept open'));
    check('the log says what it closed without', k.log.some((l) => l.key === 'close' && l.text.includes('Closed without: Call Log ID')));
    await pg.fill('#asc-logid', 'CL-80009'); await pg.waitForTimeout(900);
    check('adding the Call Log ID later takes it off the list', !(await text('.asc-summary')).includes('Call Log ID;') && (await text('.asc-summary')).includes('kept open'));
    await go('#asc/all');
    const row = pg.locator('.table[aria-label="ASC contacts"] .tr.is-row', { hasText: k.ref });
    check('Contacts marks it Closed incomplete', (await row.innerText()).includes('Closed incomplete'));
    await pg.selectOption('#asc-status', 'incomplete'); await pg.waitForTimeout(200);
    check('and the Status filter finds closed-incomplete contacts', (await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row').count()) >= 1 && (await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row').allInnerTexts()).every((t) => t.includes('Closed incomplete')));
    await pg.selectOption('#asc-status', '');
  });

  await part('ASC: urgent routing', async () => {
    await go('#asc');
    const id = await newCall();
    await pg.locator('.asc-safety').getByRole('button', { name: 'Yes', exact: true }).click();
    await pg.waitForSelector('.modal .asc-dest');
    await btn(/988 Lifeline/).click();
    check('no Which need question; the Call Log ID is asked instead (v5.16)', (await count('#u-need')) === 0 && (await count('.modal #u-logid')) === 1);
    // v5.17: nothing closes from the dialog. It records the transfer and goes to Wrap Up.
    check('the dialog continues to Wrap Up, not Close as Transfer', (await btn('Continue to Wrap Up', true).count()) === 1 && (await btn('Close as Transfer', true).count()) === 0);
    await pg.fill('#u-note', 'Said she was not safe tonight.');
    await btn('Continue to Wrap Up', true).click();
    await pg.waitForSelector('#h-transfer');
    let k = await contactOf(id);
    check('it records the transfer on the open contact and opens Wrap Up', k.status === 'open' && k.urgent && k.urgent.dest === '988 Lifeline' && pg.url().endsWith('/wrap-up'));
    check('Wrap Up shows it, ready to change', (await pg.locator('[aria-labelledby="t-dest"] [aria-pressed="true"]').innerText()).includes('988 Lifeline') && (await pg.inputValue('#t-note')) === 'Said she was not safe tonight.');
    await pg.locator('[aria-labelledby="t-dest"]').getByRole('button', { name: 'resolve Crisis Services' }).click(); await pg.waitForTimeout(500);
    check('changing where they went is saved', (await contactOf(id)).urgent.dest === 'resolve Crisis Services');
    check('a missing Call Log ID is listed before closing', (await text('.asc-checks')).includes('Call Log ID'));
    await pg.fill('#asc-logid', 'CL-80003'); await pg.waitForTimeout(700);
    await btn('Close as Transfer', true).click();
    await pg.waitForSelector('.asc-closed');
    k = await contactOf(id);
    check('Close as Transfer closes it as a transfer', k.closedKind === 'urgent' && k.urgent.dest === 'resolve Crisis Services' && k.intake.safety === 'Yes' && k.logId === 'CL-80003' && (await text('.asc-closed')).includes('sent to crisis'));
    // Not a Transfer takes it off
    await go('#asc');
    const id2 = await newCall();
    await pg.locator('.topbar').getByRole('button', { name: 'Urgent Routing' }).click(); await pg.waitForSelector('.modal .asc-dest');
    await btn('Continue to Wrap Up', true).click(); await pg.waitForSelector('#h-transfer');
    await btn('Not a Transfer', true).click(); await pg.waitForTimeout(500);
    check('Not a Transfer takes it off, and the button is Close Contact again', !(await contactOf(id2)).urgent && (await count('#h-transfer')) === 0 && (await btn('Close Contact', true).count()) === 1);
  });

  await part('ASC: register a new client', async () => {
    await go('#asc');
    const id = await newCall();
    await pg.fill('#asc-logid', 'CL-80004');
    await pg.fill('#i-first', 'Quinlan'); await pg.fill('#i-last', 'Abernathy'); await pg.click('#i-search');
    await pg.waitForSelector('.asc-nomatch');
    check('no match: last name only, save name only, or register', (await count('.asc-nomatch button')) === 3 && (await text('.asc-nomatch')).includes('Search Last Name Only'));
    await btn('Register New Client', true).click();
    await btn('Register', true).click();
    check('required fields are checked', (await text('#n-err')).includes('gender') && (await pg.evaluate(() => document.activeElement.id)) === 'n-gender');
    await pg.selectOption('#n-gender', 'Female'); await pg.fill('#n-dob', '1991-05-02'); await pg.fill('#n-street', '12 Federal St'); await pg.fill('#n-zip', '15212');
    await btn('Register', true).click();
    await pg.waitForSelector('#h-summary');
    const db = await source();
    const k = db.contacts.find((x) => x.id === id);
    const c = db.clients.find((x) => x.id === k.clientId);
    check('registered in MCI, on the contact, Unconfirmed', k.identity === 'new' && c && c.first === 'Quinlan' && c.colabs.includes('ASC') && /^R\d{10}$/.test(c.mci) && !c.ascOptIn && (await text('.asc-client-line .status')) === 'Unconfirmed');
    check('no client summary in the notes column', (await count('.asc-panel-summary')) === 0);
    await go(`#client/${c.id}/overview`);
    await pg.waitForSelector('.client-head');
    check('their profile opens, with their ASC status', (await text('.client-head h1')) === 'Quinlan Abernathy' && (await text('.client-head .status')) === 'Unconfirmed');
  });

  await part('ASC: v5.1 asks only what’s missing', async () => {
    await go('#client/c3/asc');
    await pg.locator('.topbar').getByRole('button', { name: 'New Contact' }).click();
    await pg.waitForSelector('#h-summary');
    const id = contactId();
    check('consent on her record goes on the call: nothing to ask', (await text('section[aria-labelledby="h-consent"] .asc-onfile')).includes('On file') && (await count('#asc-consent')) === 0 && (await contactOf(id)).intake.consent === 'Yes');
    check('screened in the last 90 days: one line, the questions a click away', (await text('section[aria-labelledby="h-screen"] .asc-onfile')).includes('Screened') && (await count('[aria-labelledby="q-mh"]')) === 0);
    check('a returning client isn’t asked how they found us', (await count('section[aria-labelledby="h-found"]')) === 0);
    check('contact info on file is one line', (await count('#asc-reach-update')) === 1);
    check('the progress bar doesn’t ask for any of it', !(await text('.asc-progress')).includes('Screening'));
    await btn('Screen Again', true).click();
    check('Screen Again brings the questions back', (await count('[aria-labelledby="q-mh"]')) === 1);
    await go('#asc/all'); await pg.waitForTimeout(600);
    check('a contact left untouched is removed, not left In progress', !(await source()).contacts.some((k) => k.id === id));
    const B = await import('../src/data/backend-asc.js');
    const copy = JSON.parse(JSON.stringify(await source()));
    copy.userId = 'u1';
    const k1 = B.createContact(copy, { channel: 'phone', clientId: 'c14' });
    B.updateContact(copy, k1.id, { logId: 'CL-9', intake: { consent: 'Yes', consentBy: 'Client' } });
    check('consent given once is kept on the client’s record', !!copy.clients.find((c) => c.id === 'c14').ascConsent);
    const r = B.closeContact(copy, k1.id, { abandoned: { reason: 'The call dropped', callback: true } });
    const cb = r.actions.find((a) => /^Call back/.test(a.text));
    const k2 = B.createContact(copy, { channel: 'phone', actionId: cb.id });
    check('calling back after a dropped call ties to it', k2.priorRefs.includes(k1.ref) && k2.intake.consent === 'Yes' && !!k2.intake.consentOnFile);
    check('an edited contact isn’t thrown away', !B.discardContact(copy, k1.id).discarded);
  });

  await part('ASC: supervisor corrections', async () => {
    const B = await import('../src/data/backend-asc.js');
    const copy = await source();
    let refused = null;
    try { B.startCorrection(copy, kid, { reason: 'x' }); } catch (e) { refused = e; }
    check('a coordinator can’t start a correction (403)', refused && refused.status === 403);
    copy.userId = 'u4';
    try { B.startCorrection(copy, kid, {}); refused = null; } catch (e) { refused = e; }
    check('a correction needs a reason', refused && refused.status === 400);
    B.startCorrection(copy, kid, { reason: 'Test' });
    try { B.updateContact(copy, kid, { candidateId: 'c3' }); refused = null; } catch (e) { refused = e; }
    check('who the contact is can’t change in a correction', refused && /can’t change/.test(refused.message));

    await go('#home');
    check('a demo switch signs in as a supervisor', (await count('#switch-user')) === 1);
    await pg.selectOption('#switch-user', 'u4');
    await pg.waitForSelector('.side-user:has-text("Priya")');
    check('the sidebar shows the role', (await text('.side-user')).includes('ASC Supervisor'));
    await go(`#asc/contact/${kid}/interactions`);
    await pg.waitForSelector('.asc-locked');
    check('an old link to Interactions opens Intake', pg.url().endsWith('/intake'));
    await btn('Edit Closed Contact', true).click();
    await btn('Start Editing', true).click();
    check('the reason is required', (await text('#corr-err')).includes('Give a reason') && (await pg.evaluate(() => document.activeElement.id)) === 'corr-reason');
    await pg.fill('#corr-reason', 'Wrong minutes on interaction 1');
    await btn('Start Editing', true).click();
    await pg.waitForSelector('.asc-correcting');
    check('the steps unlock, with a bar saying so', (await count('fieldset.asc-locked')) === 0 && (await text('.asc-correcting')).includes('Wrong minutes on interaction 1'));
    await setMin((await pg.locator('.asc-help').first().getAttribute('id')).replace(/^help-/, ''), 25);
    await pg.waitForTimeout(900);
    await btn('Save Corrections', true).click();
    await pg.waitForSelector('.asc-corrections');
    const db = await source();
    const k = db.contacts.find((x) => x.id === kid);
    check('the change is saved and logged', (k.time[0] || {}).min === '25' && !k.correction && k.corrections.length === 1 && k.corrections[0].by === 'u4' && k.corrections[0].changed.some((c) => /^time/.test(c)));
    check('and noted on the record', db.notes.some((n) => n.clientId === 'c65' && n.text.startsWith('ASC correction to ' + k.ref) && n.text.includes('Reason: Wrong minutes')));
    check('the closed screen lists it', (await text('.asc-corrections')).includes('Priya Natarajan'));
    await go('#home');
    await pg.selectOption('#switch-user', 'u1');
    await pg.waitForSelector('.side-user:has-text("Logan")');
  });

  await part('ASC: v4.2 open items, reminders, flags', async () => {
    const B = await import('../src/data/backend-asc.js');
    const BB = await import('../src/data/backend.js');
    // A conversation that ends with an open action item gets a reminder for the coordinator, 3 business days out.
    const copy = await source();
    const k0 = B.createContact(copy, { channel: 'phone', clientId: 'c3' });
    BB.createAction(copy, 'c3', { tag: 'ASC', text: 'Call the landlord' });
    B.updateContact(copy, k0.id, { needs: [{ id: 'nx', name: 'Housing', urg: 'Routine', outcome: 'Still open' }] });
    const closed = B.closeContact(copy, k0.id, { logId: 'CL-1' });
    const rem = closed.actions[0];
    check('open action items at close add a 3-business-day reminder', !!rem && rem.assignee === k0.staff && rem.due === ASC.addBusinessDays(ASC.dayOf(closed.contact.endedAt), 3) && /^Check on 1 open action item from EV-/.test(rem.text));
    await new Promise((r) => setTimeout(r, 5)); // so k1 starts after "Call the landlord" was made, not in the same millisecond
    const k1 = B.createContact(copy, { channel: 'phone', clientId: 'c3' });
    B.updateContact(copy, k1.id, { needs: [{ id: 'ny', name: 'Food', urg: 'Routine', outcome: 'Info given' }] });
    check('no open items, no reminder', B.closeContact(copy, k1.id, { logId: 'CL-2' }).actions.length === 0);
    // Flags use each area's most recent answer
    const f = ASC.clientFlags([
      { startedAt: '2026-11-10T15:00:00Z', ref: 'B', screening: { house: 'Yes, stable', food: 'No' }, intake: {} },
      { startedAt: '2026-10-01T15:00:00Z', ref: 'A', screening: { house: 'No housing', su: 'Skip' }, intake: { safety: 'Yes' } }
    ]);
    check('flags: latest answer wins; earlier concerns kept apart; Skip ignored', f.current.map((x) => x.key).join() === 'safety,food' && f.earlier.map((x) => x.key).join() === 'house');

    // Open items from earlier contacts can be acted on
    await go('#client/c3/asc');
    await pg.waitForSelector('.asc-open');
    check('flags card on an enrolled client', (await text('.asc-flags')).includes('Housing insecurity'));
    const before = (await source()).actions.filter((a) => a.clientId === 'c3' && !a.done).length;
    await pg.locator('.asc-open .asc-status-pick select').first().selectOption('done');
    await pg.waitForTimeout(300);
    check('setting Done completes the action item', (await source()).actions.filter((a) => a.clientId === 'c3' && !a.done).length === before - 1);
    check('no View EV-… button on open items (v5.15)', (await pg.locator('.asc-open').getByRole('button', { name: /^View EV-/ }).count()) === 0);
    // From inside a new contact, carry an open need over
    await go('#client/c3/asc');
    await pg.locator('.topbar').getByRole('button', { name: 'New Contact' }).click();
    await pg.waitForSelector('.asc-safety');
    const id = contactId();
    check('started from her profile: she’s on it, and her summary shows', (await contactOf(id)).clientId === 'c3' && (await count('#h-summary')) === 1);
    check('her open need is offered where needs are added', (await text('#h-needs ~ * .asc-continue, .asc-continue')).includes('Housing'));
    await btn('Add to This Call', true).click(); await pg.waitForTimeout(500);
    check('and brings it into this call', (await contactOf(id)).needs.some((n) => n.name === 'Housing' && n.urg === 'Urgent') && (await count('.asc-continue')) === 0);
    await pg.locator('.asc-need-card', { hasText: 'Housing' }).getByRole('button', { name: 'Remove Housing' }).click(); await pg.waitForTimeout(400);
    await btn('History', true).click();
    await pg.waitForSelector('.modal .asc-open');
    await pg.locator('.modal').getByRole('button', { name: 'Add to This Contact' }).first().click();
    await pg.waitForSelector('.modal .asc-open-done');
    check('Add to This Contact carries the need over', (await contactOf(id)).needs.some((n) => n.name === 'Housing') && (await text('.modal .asc-open')).includes('On this contact'));
    await pg.keyboard.press('Escape');
  });

  await part('ASC: v4.3 close-outs, discharge, reassignment, state report', async () => {
    const B = await import('../src/data/backend-asc.js');
    const SEED = await import('../src/data/asc-seed.js');
    // Rules, on a copy of the data
    const copy = await source();
    copy.userId = 'u1';
    const req = B.requestCloseout(copy, 'c3', { reason: 'Needs met', note: 'Housed' });
    check('a coordinator can ask for a close-out', req.status === 'pending' && req.byName === 'Logan Bialik');
    let err = '';
    try { B.requestCloseout(copy, 'c3', { reason: 'Needs met' }); } catch (e) { err = e.message; }
    check('only one request waits at a time', /already waiting/.test(err));
    err = ''; try { B.requestCloseout(copy, 'c14', { reason: 'Because' }); } catch (e) { err = e.message; }
    check('a close-out needs a listed reason', /reason/.test(err));
    err = ''; try { B.decideCloseout(copy, req.id, { decision: 'discharge' }); } catch (e) { err = e.message; }
    check('only a supervisor decides', /supervisor/.test(err));
    err = ''; try { B.teamWork(copy); } catch (e) { err = e.message; }
    check('only a supervisor sees the team’s work', /supervisor/.test(err));
    copy.userId = 'u4';
    err = ''; try { B.decideCloseout(copy, req.id, { decision: 'decline' }); } catch (e) { err = e.message; }
    check('declining needs a reason for the coordinator', /why/i.test(err));
    check('a decline keeps them enrolled', B.decideCloseout(copy, req.id, { decision: 'decline', note: 'Lease not signed yet' }).closeout.status === 'declined' && copy.clients.find((c) => c.id === 'c3').colabs.includes('ASC'));
    const open = B.createContact(copy, { channel: 'phone', clientId: 'c3' });
    err = ''; try { B.dischargeClient(copy, 'c3', { reason: 'Needs met' }); } catch (e) { err = e.message; }
    check('can’t discharge with a contact in progress', /in progress/.test(err));
    const moved = B.reassign(copy, { to: 'u6', contactIds: [open.id] });
    check('reassigning a contact moves it and logs it', moved.moved === 1 && copy.contacts.find((k) => k.id === open.id).staff === 'u6' && /Reassigned from Priya Natarajan to Tom Rinaldi/.test(copy.contacts.find((k) => k.id === open.id).log.slice(-1)[0].text));
    const periods = ASC.reportPeriods(new Date(), 6);
    const reps = periods.map((p) => B.stateReport(copy, p));
    const withProblem = reps.find((r) => r.totals.problems);
    check('the report flags a service with no state code', !!withProblem && withProblem.rows.some((r) => r.problems.some((x) => /Service code not set/.test(x))));
    err = ''; try { B.submitReport(copy, withProblem.period); } catch (e) { err = e.message; }
    check('a report with problems can’t be marked submitted', /Fix/.test(err));
    check('anonymous contacts are counted, not sent', reps.some((r) => r.notSent.anonymous > 0) && reps.every((r) => r.rows.every((x) => x.clientId)));

    // A coordinator asks to close out a client
    await go('#asc');
    check('coordinators don’t see Team, State Reporting or the Provider Directory', (await pg.locator('.sidebar .side-nav > .side-link').allInnerTexts()).map((t) => t.replace(/\d+/g, '').trim()).join('|') === 'Home|Contacts|Action Items|Case Notes|Starred Clients');
    await go('#asc/team');
    check('the Team page is for supervisors', (await text('#main')).includes('Only ASC supervisors'));
    await go('#asc/directory');
    check('and so is editing the provider directory', (await text('#main')).includes('Only ASC supervisors can edit the provider directory'));
    await go('#client/c14/asc');
    await btn('Request Close-Out', true).click();
    await pg.waitForSelector('.modal');
    check('the dialog lists what’s still open', (await text('.asc-closeout-open')).includes('Food or other benefits'));
    await btn('Send to Supervisor', true).click();
    check('a reason is required', (await count('#co-reason-err')) === 1);
    await pg.selectOption('#co-reason', 'Connected to ongoing services');
    await pg.fill('#co-note', 'Pantry and SNAP sorted.');
    await btn('Send to Supervisor', true).click();
    await pg.waitForSelector('.asc-closeout-box');
    let db = await source();
    const mine = db.closeouts.find((r) => r.clientId === 'c14');
    check('the request waits for a supervisor', mine && mine.status === 'pending' && mine.by === 'u1' && db.clients.find((c) => c.id === 'c14').colabs.includes('ASC'));
    check('the tab says who asked for the close-out, and why', (await text('.asc-enroll-card')).includes('asked to close out'));
    check('their status is Pending Close-Out until a supervisor decides', (await text('.asc-tab-cards')).includes('Pending Close-Out'));
    await go('#asc/closeouts');
    check('Contacts views: In Progress, My Clients, Pending Close-Out, Closed, All Contacts', (await pg.locator('.view-seg').allInnerTexts()).map((t) => t.replace(/\d+/g, '').trim()).join('|') === 'In Progress|My Clients|Pending Close-Out|Closed|All Contacts'
      && (await text('.view-seg[aria-current="page"]')).startsWith('Pending Close-Out') && (await text('h1')) === 'Contacts');
    const coRows = pg.locator('.table[aria-label="Pending close-outs"] .tr.is-row');
    check('Pending Close-Out is a grid like the other views, with no status column', (await text('.table[aria-label="Pending close-outs"] .tr.is-head')).includes('Asked by') && !(await text('.table[aria-label="Pending close-outs"]')).includes('Waiting'));
    check('coordinators see only their own pending requests, with Withdraw', (await coRows.allInnerTexts()).every((t) => t.includes('Logan Bialik')) && (await coRows.filter({ hasText: 'Rosa Graham' }).getByRole('button', { name: /^Withdraw/ }).count()) === 1);

    // A supervisor discharges one and declines another
    await go('#home');
    await pg.selectOption('#switch-user', 'u4');
    await pg.waitForSelector('.side-user:has-text("Priya")');
    await go('#asc/closeouts');
    await pg.waitForSelector('.table[aria-label="Pending close-outs"] .tr.is-row');
    check('supervisors see every pending request, counted on the tab', (await coRows.count()) === 2 && (await text('.sidebar .side-count')) === '2');
    check('supervisors don’t see State Reporting while it’s hidden', (await pg.locator('.sidebar .side-nav > .side-link').allInnerTexts()).map((t) => t.replace(/\d+/g, '').trim()).join('|') === 'Home|Contacts|Action Items|Case Notes|Starred Clients|Team|Provider Directory');
    // v5.2: the same requests are tasks in the supervisor's Next Up
    await go('#asc/next');
    await pg.waitForSelector('.asc-next-group');
    const coGroup = pg.locator('.asc-next-group', { hasText: 'Close-outs to review' });
    check('Next Up lists close-outs to review', (await coGroup.locator('.asc-next').count()) === 2 && (await coGroup.innerText()).includes('Rosa Graham'));
    await coGroup.locator('.asc-next', { hasText: 'Rosa Graham' }).getByRole('button', { name: /^Review/ }).click();
    await pg.waitForSelector('.modal .opt[aria-pressed="true"]');
    check('Review opens the decision', (await text('.modal')).includes('Review Close-Out') && (await pg.locator('.modal .opt[aria-pressed="true"]').innerText()) === 'Discharge');
    await pg.keyboard.press('Escape'); await pg.waitForSelector('.modal', { state: 'detached' });
    await go('#asc/closeouts');
    await pg.waitForSelector('.table[aria-label="Pending close-outs"] .tr.is-row');
    const before = (await source()).actions.filter((a) => a.clientId === 'c14' && !a.done && /^k[ab]/.test(a.id)).length;
    await coRows.filter({ hasText: 'Rosa Graham' }).getByRole('button', { name: /^Discharge/ }).click();
    await pg.waitForSelector('.modal');
    await pg.locator('.modal').getByRole('button', { name: 'Discharge from ASC' }).click();
    await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.waitForTimeout(300);
    db = await source();
    const rosa = db.clients.find((c) => c.id === 'c14');
    const e = rosa.enrollments.find((x) => x.name === SEED.ASC_ENROLLMENT);
    check('discharge ends the enrollment', e.kind === 'inactive' && e.status === 'Discharged' && !rosa.colabs.includes('ASC') && rosa.ascDischarge.reason === 'Connected to ongoing services');
    check('removes the scheduled follow-ups', before > 0 && db.actions.filter((a) => a.clientId === 'c14' && !a.done && /^k[ab]/.test(a.id)).length === 0);
    check('marks the request and writes a case note', db.closeouts.find((r) => r.id === mine.id).status === 'discharged' && db.notes.some((n) => n.clientId === 'c14' && n.text.startsWith('Discharged from ASC')));
    check('the Services row runs to the discharge date', rosa.services.find((s) => s.id === 'asc').last === e.end);
    await coRows.filter({ hasText: 'Destiny Dixon' }).getByRole('button', { name: /^Decline/ }).click();
    await pg.waitForSelector('.modal');
    await pg.locator('.modal').getByRole('button', { name: 'Decline Request' }).click();
    check('declining asks why', (await text('.modal')).includes('Say why'));
    await pg.fill('#co-note', 'Wait for the 90-day check-in first.');
    await pg.locator('.modal').getByRole('button', { name: 'Decline Request' }).click();
    await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.waitForTimeout(300);
    check('decided requests leave Pending Close-Out', (await coRows.count()) === 0);
    db = await source();
    const destiny = db.clients.find((c) => c.last === 'Dixon' && c.first === 'Destiny');
    const told = db.actions.find((a) => a.clientId === destiny.id && /^Close-out for Destiny Dixon declined by Priya Natarajan: Wait for the 90-day check-in first\./.test(a.text));
    check('a decline becomes an action item for the coordinator who asked, due today', !!told && told.assignee === db.closeouts.find((r) => r.clientId === destiny.id).by && told.due === today() && !told.done);
    await go('#asc/closed');
    check('Closed lists closed contacts, the discharged client’s among them', (await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row').count()) > 0 && (await pg.locator('.table[aria-label="ASC contacts"] .tr.is-row').allInnerTexts()).every((t) => !t.includes('In progress')) && (await text('.table[aria-label="ASC contacts"]')).includes('Rosa Graham'));

    // The discharged client's tab, and coming back
    await go('#client/c14/asc');
    await pg.waitForSelector('.asc-enroll-card');
    check('the ASC tab stays, showing the discharge', (await count('.tabs .tab >> text=ASC')) === 1 && (await text('.asc-view')).includes('Discharged from ASC') && (await text('.asc-enroll-card')).includes('Connected to ongoing services'));
    await pg.locator('.topbar').getByRole('button', { name: 'New Contact' }).click();
    await pg.waitForSelector('.asc-safety');
    db = await source();
    check('a new contact re-enrolls them', db.clients.find((c) => c.id === 'c14').colabs.includes('ASC') && db.clients.find((c) => c.id === 'c14').enrollments.filter((x) => x.name === SEED.ASC_ENROLLMENT && x.kind === 'active').length === 1 && !db.clients.find((c) => c.id === 'c14').ascDischarge);
    await go('#client/c14/overview');
    await btn('Program Enrollment').click();
    check('both ASC enrollments show on the overview', (await pg.locator('.enroll-name', { hasText: 'Administrative Service' }).count()) === 2);
    await btn('Contact Information').click();

    // Reassignment
    await go('#asc/team');
    await pg.waitForSelector('.filter-card');
    await pg.locator('.filter-card', { hasText: 'Dana Whitfield' }).click();
    await pg.waitForSelector('.asc-pick-list');
    const dana = (await source()).actions.filter((a) => a.assignee === 'u2' && a.tag === 'ASC' && !a.done).map((a) => a.id);
    await pg.locator('.asc-reassign .check-row input').check();
    await pg.selectOption('#asc-reassign-to', 'u6');
    await pg.locator('.asc-reassign').getByRole('button', { name: /^Reassign/ }).click();
    await pg.waitForTimeout(400);
    db = await source();
    check('reassign moves the selected work', dana.length > 0 && dana.every((id) => db.actions.find((a) => a.id === id).assignee === 'u6') && db.contacts.flatMap((k) => k.actions).filter((a) => a.assignee === 'u2' && !a.done).length === 0);
    check('the person’s list is empty after', (await text('.asc-team-work, .panel-card .empty')).includes('no contacts in progress'));

    // State report: hidden in v5.2 (router.jsx STATE_REPORTING). Its UI checks run again when it comes back.
    await go('#asc/reporting');
    if (!process.env.STATE_REPORTING) {
      check('State Reporting’s address opens next steps on Home while it’s hidden', /#asc\/reporting$/.test(pg.url()) && (await count('.asc-next-steps')) === 1);
    } else {
    await pg.waitForSelector('.asc-rep-stats');
    const ok = reps.find((r) => r.rows.length && !r.totals.problems);
    await pg.selectOption('#asc-period', withProblem.period);
    await pg.waitForTimeout(200);
    check('problems block submitting', await btn('Mark as Submitted', true).isDisabled() && (await text('#rep-why')).includes('Fix'));
    await btn(/^Problems/).click();
    check('the problems filter shows only flagged lines', (await count('.tr.is-row')) === withProblem.totals.problems);
    const [dl] = await Promise.all([pg.waitForEvent('download'), btn('Download CSV', true).click()]);
    const csv = await (await import('node:fs')).promises.readFile(await dl.path(), 'utf8');
    check('Download CSV gives the month’s lines', dl.suggestedFilename() === 'asc-state-report-' + withProblem.period + '.csv' && csv.startsWith('MCI ID,Client,Service date,Procedure code,Units') && csv.trim().split('\n').length === withProblem.rows.length + 1);
    if (ok) {
      await pg.selectOption('#asc-period', ok.period);
      await pg.waitForTimeout(200);
      await btn('Mark as Submitted', true).click();
      await pg.waitForSelector('.notice.is-good');
      check('a clean month can be marked submitted', !!(await source()).ascReports[ok.period] && await btn('Mark Resubmitted', true).isDisabled());
    } else check('a clean month exists in the sample data', false);
    }
    await go('#home');
    await pg.selectOption('#switch-user', 'u1');
    await pg.waitForSelector('.side-user:has-text("Logan")');
  });

  // v5 hides IPV (router.jsx OTHER_COLABS). Its test runs again when it comes back.
  if (process.env.OTHER_COLABS) await part('IPV: High Risk Team Review', async () => {
    const B = await import('../src/data/backend.js');
    const copy = await source();
    let err = ''; try { B.setReferralStatus(copy, B.listReferrals(copy)[0].id, { status: 'done' }); } catch (e) { err = e.message; }
    check('a referral only takes Intake, For Review or Reviewed', /Intake, For Review or Reviewed/.test(err));
    await go('#home');
    await pg.selectOption('#choose-colab', 'IPV');
    await pg.waitForSelector('.ipv-list .tr.is-row');
    let db = await source();
    const all = db.ipv.referrals;
    const by = (s) => all.filter((r) => r.status === s);
    check('choosing IPV opens its review, on Intake', /#ipv(\/intake)?$/.test(pg.url()) && (await text('h1')) === 'IPV High Risk Team Review' && (await text('.view-seg[aria-current="page"]')).startsWith('Intake'));
    check('the sidebar switches to Referrals and Reports', (await pg.locator('.sidebar .side-nav > .side-link').allInnerTexts()).map((t) => t.trim()).join('|') === 'Referrals|Reports' && (await text('.side-sublink[aria-current="page"]')) === 'Intake' && (await count('.sidebar a[href="#my-action-items"]')) === 0);
    check('one referral per IPV client, in three statuses', all.length > 10 && by('intake').length && by('review').length && by('reviewed').length && all.every((r) => db.clients.find((c) => c.id === r.clientId).colabs.includes('IPV')));
    check('Intake lists its referrals with a count', (await count('.ipv-list .tr.is-row')) === by('intake').length && (await text('#ipv-h')).includes('(' + by('intake').length + ' clients)'));
    check('Intake shows filing and effective dates', (await text('.ipv-list .tr.is-head')).includes('Filing Date') && (await text('.ipv-list .tr.is-head')).includes('Effective Date'));
    await pg.locator('.side-sublink', { hasText: 'For Review' }).click();
    await pg.waitForTimeout(150);
    check('For Review from the sidebar, with its own address', pg.url().endsWith('#ipv/review') && (await count('.ipv-list .tr.is-row')) === by('review').length && (await text('.view-seg[aria-current="page"]')).startsWith('For Review'));
    await pg.locator('.view-bar').getByRole('link', { name: /All Referrals/ }).click();
    await pg.waitForTimeout(150);
    check('All Referrals shows last activity instead', (await count('.ipv-list .tr.is-row')) === Math.min(25, all.length) && (await text('.ipv-list .tr.is-head')).includes('Last Activity') && (await pg.title()) === 'IPV · All Referrals · CoLab');
    await pg.locator('.ipv-chip', { hasText: 'Pittsburgh Police' }).click();
    const pgh = all.filter((r) => r.arrest && /Pittsburgh Police/.test(r.arrest.agency)).length;
    check('filter by arresting agency', (await count('.ipv-list .tr.is-row')) === pgh);
    await pg.locator('.ipv-chip', { hasText: /^All$/ }).click();
    const target = all.find((r) => r.status === 'intake');
    await pg.fill('#ipv-search', target.sid);
    check('search by SID', (await count('.ipv-list .tr.is-row')) === 1);
    await pg.fill('#ipv-search', '');

    // Moving a referral, and undoing it
    await go('#ipv/intake');
    await pg.waitForSelector('.ipv-list .tr.is-row');
    const first = pg.locator('.ipv-list .tr.is-row').first();
    const firstName = await first.locator('.link-btn').innerText();
    await first.locator('select').selectOption('review');
    await pg.waitForSelector('.toast');
    db = await source();
    const moved = db.ipv.referrals.filter((r) => r.status === 'review').length;
    check('the status menu moves a referral', moved === by('review').length + 1 && (await text('.toast')).includes('moved to For Review') && (await count('.ipv-list .tr.is-row')) === by('intake').length - 1);
    check('and logs it', db.ipv.referrals.some((r) => r.status === 'review' && r.activity.some((a) => a.text === 'Moved to For Review' && a.by === db.userId)));
    await pg.locator('.toast').getByRole('button', { name: 'Undo' }).click();
    await pg.waitForTimeout(400);
    check('Undo puts it back', (await source()).ipv.referrals.filter((r) => r.status === 'intake').length === by('intake').length && (await pg.locator('.ipv-list .tr.is-row .link-btn').allInnerTexts()).includes(firstName));
    // Several at once
    await pg.locator('.ipv-list .tr.is-row input[type="checkbox"]').nth(0).check();
    await pg.locator('.ipv-list .tr.is-row input[type="checkbox"]').nth(1).check();
    check('selecting shows what you can do with them', (await text('.ipv-bulk')).includes('2 clients selected'));
    const [dl] = await Promise.all([pg.waitForEvent('download'), pg.locator('.ipv-download').click()]);
    const csv = await (await import('node:fs')).promises.readFile(await dl.path(), 'utf8');
    check('download gives the selected referrals', dl.suggestedFilename() === 'ipv-referrals-intake.csv' && csv.startsWith('Last name,First name,Date of birth,MCI ID,OTN,SID') && csv.trim().split('\n').length === 3);
    await pg.locator('.ipv-bulk').getByRole('button', { name: 'For Review' }).click();
    await pg.waitForTimeout(400);
    db = await source();
    check('move the selected to For Review together', db.ipv.referrals.filter((r) => r.status === 'review').length === by('review').length + 2 && (await count('.ipv-bulk')) === 0);

    // The referral profile
    const r = db.ipv.referrals.find((x) => x.status === 'reviewed' && x.arrest) || db.ipv.referrals.find((x) => x.arrest);
    const c = db.clients.find((x) => x.id === r.clientId);
    await go('#ipv/reviewed');
    await pg.waitForSelector('.ipv-list .tr.is-row');
    await pg.getByRole('link', { name: c.last + ', ' + c.first }).click();
    await pg.waitForSelector('#ipv-overview');
    check('a name opens the referral', pg.url().endsWith('#ipv/referral/' + r.id) && (await text('h1')) === c.first + ' ' + c.last && (await pg.title()) === c.first + ' ' + c.last + ' · IPV · CoLab');
    check('the sidebar lists the profile’s sections', (await pg.locator('.sidebar .side-sublink').allInnerTexts()).join('|') === 'Referral Overview|Action Items|Case Notes|Case Information' && (await text('.sidebar .side-link.is-open')) === 'Referral Profile');
    check('IDs and personal information', (await text('.ipv-head .ids')).includes(c.mci) && (await text('.ipv-head .ids')).includes(r.sid) && (await text('#ipv-overview')).includes(c.dob));
    await pg.locator('#ipv-overview').getByRole('button', { name: 'Client Activity' }).click();
    check('client activity lists what happened', (await text('.ipv-activity')).includes('Reviewed at the IPV case conference') || (await text('.ipv-activity')).includes('Added from arrest data'));
    await pg.locator('#ipv-overview').getByRole('button', { name: 'Personal Information' }).click();
    check('case information shows the arrest', (await text('#ipv-case')).includes(r.arrest.otn) && (await text('#ipv-case')).includes(r.arrest.agency));
    await pg.locator('.sidebar .side-sublink', { hasText: 'Case Notes' }).click();
    await pg.waitForTimeout(400);
    check('a section link goes to that section', (await pg.evaluate(() => document.activeElement.id)) === 'ipv-notes-h');
    await pg.locator('#ipv-notes').getByRole('button', { name: 'Add New Case Note' }).click();
    await pg.fill('#note-draft', 'Discussed at the IPV meeting; probation to follow up.');
    await pg.locator('#ipv-notes').getByRole('button', { name: 'Save' }).click();
    await pg.waitForTimeout(400);
    check('case notes added here are filed under IPV', (await source()).notes.some((n) => n.clientId === c.id && n.tag === 'IPV' && n.text.startsWith('Discussed at the IPV meeting')) && (await text('#ipv-notes')).includes('Discussed at the IPV meeting'));
    await pg.selectOption('#ipv-status', 'review');
    await pg.waitForTimeout(400);
    check('the status can change from the profile', (await source()).ipv.referrals.find((x) => x.id === r.id).status === 'review');
    await pg.locator('.crumbs').getByRole('link', { name: 'Referrals' }).click();
    check('Referrals goes back to the last view', pg.url().endsWith('#ipv/reviewed'));
    await go('#home');
  });

  await part('ASC: Find a Provider and referrals', async () => {
    const PS = await import('../src/data/provider-search.js');
    const ASCM = await import('../src/data/asc.js');
    const dir = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/bh-providers.json', import.meta.url), 'utf8'));
    const ids = (rs) => rs.map((r) => r.provider.id);
    const meth = PS.searchProviders(dir, { service: 'mat-methadone' });
    check('search: methadone finds the opioid treatment programs', ids(meth).includes('tadiso') && ids(meth).includes('upmc-wbh') && meth.every((r) => r.sites.every((s) => s.services.every((x) => x.service === 'mat-methadone'))));
    check('search: a need starts the search', PS.filtersFor('Mental health services for a child', 'Child, 0–17').service === 'mh-outpatient' && PS.filtersFor('Substance use treatment', 'Adult, 26–59').ages === 'adults' && PS.filtersFor('Mental health, adult', 'Transition-age youth, 18–25').ages === 'transition-age-youth');
    const pregnant = PS.searchProviders(dir, { category: 'substance-use', population: 'mothers-with-children' });
    check('search: who they serve narrows it', ids(pregnant)[0] === 'sojourner-house');
    const inCounty = PS.searchProviders(dir, { service: 'sud-residential' });
    const anywhere = PS.searchProviders(dir, { service: 'sud-residential', inCounty: false });
    check('search: out-of-county programs only when asked', anywhere.length > inCounty.length && inCounty.every((r) => r.sites.every((s) => s.facility.inAlleghenyCounty)));
    check('search: text that isn’t a place still filters by address', PS.searchProviders(dir, { area: 'Fifth Avenue' }).every((r) => r.sites.every((s) => /Fifth Avenue/i.test(s.facility.address.line1 + s.facility.name))));
    dir.zips = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/zip-centroids.json', import.meta.url), 'utf8')).zips;
    const all = PS.searchProviders(dir, { service: 'mh-outpatient' });
    const near = PS.searchProviders(dir, { service: 'mh-outpatient', area: '15132' });
    const miles = near.map((r) => r.miles).filter((m) => m != null);
    check('search: a ZIP sorts by distance instead of filtering', near.length === all.length && miles.every((m, i) => !i || m >= miles[i - 1]) && near[0].sites[0].facility.address.city === 'McKeesport');
    check('search: a town or neighborhood works too, in this part of the state', PS.placeFor(dir.zips, 'McKeesport') && PS.placeFor(dir.zips, 'Lawrenceville').lat < 40.6 && !PS.placeFor(dir.zips, 'Nowhere Town'));
    check('search: distances read plainly', PS.milesText(0.4) === 'Under 1 mi' && PS.milesText(7.6) === 'About 8 mi' && Math.round(PS.milesBetween({ lat: 40.4406, lon: -79.9959 }, { lat: 40.3478, lon: -79.8642 })) === 9);
    check('search: sites not confirmed are kept, marked', PS.searchProviders(dir, { q: 'Wesley', service: 'family-based-mh' })[0].unsited.length === 1);
    const ref = PS.referralFrom(dir.providers.find((p) => p.id === 'tadiso'), dir.providers.find((p) => p.id === 'tadiso').facilities[0]);
    const note = ASCM.summaryNote({ channel: 'phone', startedAt: new Date().toISOString(), intake: {}, screening: {}, needs: [], interactions: [{ what: 'Methadone', type: 'Information and resources [code TBD]', how: 'Number given', min: '5', notes: '', referral: ref }], followUp: {}, onsite: { docs: [] }, clientId: '', identity: '', ref: 'EV-1' }, 'Logan Bialik');
    check('the summary note says where they were referred', note.includes('Referred to Tadiso, Inc., Tadiso (412-322-8415).'));

    await go('#client/c3/asc');
    await pg.locator('.topbar').getByRole('button', { name: 'New Contact' }).click();
    await pg.waitForSelector('.asc-safety');
    const id = contactId();
    check('started from a record: two tabs, she’s on it', (await count('.asc-step')) === 2 && (await contactOf(id)).clientId === 'c3');
    check('the age group comes from their date of birth', (await opt('h-age', ASC.ageGroupFor((await source()).clients.find((c) => c.id === 'c3').dob)).getAttribute('aria-pressed')) === 'true');
    check('contact info on file is one line, with Update', (await count('#asc-reach-update')) === 1 && (await text('section[aria-labelledby="h-reach"] .asc-onfile')).includes('On file'));
    await pg.click('#asc-reach-update');
    check('Update opens the fields, starting from what’s on file', (await pg.inputValue('#asc-reach-street')).length > 0);
    await go(`#asc/contact/${id}/identify`);
    await pg.waitForTimeout(300);
    check('an old link to Identify opens Intake', pg.url().endsWith('/intake'));
    await pg.locator('.asc-add-row').getByRole('button', { name: 'Substance use treatment' }).click(); await pg.waitForTimeout(300);
    // v5.13: each need card reads need and urgency, then what you did, then the outcome (v5.8's swap undone)
    check('need card order: need, what you did, outcome', await pg.evaluate(() => [...document.querySelectorAll('.asc-need-body')].every((b) => {
      const kids = [...b.children].map((c) => c.className);
      const t = kids.findIndex((c) => c.includes('asc-need-top')), o = kids.findIndex((c) => c.includes('asc-need-outcome')), h = kids.findIndex((c) => c.includes('asc-help-wrap'));
      return t === 0 && h === 1 && o === 2;
    })));
    check('urgency is Routine or Urgent (no Crisis)', JSON.stringify((await pg.locator('.asc-need-top .segmented').first().locator('button').allInnerTexts()).map((x) => x.trim())) === '["Routine","Urgent"]');
    // v5.13: Provider Directory by the Client Needs heading is the same search, and Refer Here adds the need
    const browseBtn = pg.locator('section[aria-labelledby="h-needs"] .asc-browse-providers');
    check('Provider Directory sits by the Client Needs heading', (await browseBtn.count()) === 1 && (await browseBtn.innerText()).trim() === 'Provider Directory' && (await text('#h-needs')) === 'Needs');
    await browseBtn.click();
    await pg.waitForSelector('.asc-pr-count');
    check('it opens the directory near where they live, titled for it, with every need to pick from', /^\d{5}$/.test(await pg.inputValue('#pr-area')) && (await count('.asc-pr')) > 0 && (await text('.modal h2, .modal h1')).includes('Provider Directory') && (await count('#pr-need option')) >= ASC.NEED_OPTIONS.length + 1);
    check('with Refer Here and the unlisted-name form, like Find a Provider', (await pg.locator('.modal').getByRole('button', { name: /^Refer/ }).count()) > 0 && (await count('#pr-other')) === 1);
    await pg.locator('.modal').getByRole('button', { name: /^Refer/ }).first().click(); await pg.waitForTimeout(200);
    check('Refer Here asks which need it’s for first', (await count('.modal')) === 1 && (await text('#pr-need-err')).includes('Pick which need') && (await pg.evaluate(() => document.activeElement.id)) === 'pr-need');
    await pg.selectOption('#pr-need', 'Housing'); await pg.waitForTimeout(200);
    const refName = (await pg.locator('.modal .asc-pr').first().locator('h3, strong').first().innerText()).trim();
    await pg.locator('.modal').getByRole('button', { name: /^Refer/ }).first().click();
    await pg.waitForSelector('.modal', { state: 'detached' }); await pg.waitForTimeout(600);
    let kd = await contactOf(id);
    check('Refer Here adds the need, with the referral as what you did for it', kd.needs.some((n) => n.name === 'Housing') && kd.interactions.length === 1 && kd.interactions[0].need === 'Housing' && !!kd.interactions[0].referral && kd.interactions[0].referral.name.length > 0 && (await text('.toast')).includes('Added the need Housing'));
    await pg.locator('.toast [data-shortcut="undo"]').click(); await pg.waitForTimeout(600);
    kd = await contactOf(id);
    check('Undo takes both back', !kd.needs.some((n) => n.name === 'Housing') && kd.interactions.length === 0);
    await pg.click('#help-add-0'); await pg.waitForTimeout(100);
    const first = await pg.locator('.asc-help.is-draft input[id$="-what"]').getAttribute('id');
    const fid = first.replace(/^ix-|-what$/g, '');
    await pg.click(`#ix-${fid}-find`);
    await pg.waitForSelector('.asc-pr-count');
    check('the search starts near where they live', /^\d{5}$/.test(await pg.inputValue('#pr-area')) && (await text('.asc-pr-count')).includes('nearest to'));
    check('Find a Provider opens the directory, with crisis lines on top', (await text('.modal h2, .modal h1')).includes('Find a Provider') && (await text('.asc-pr-crisis')).includes('1-888-796-8226'));
    await pg.selectOption('#pr-service', 'mat-methadone');
    check('filtering by type of care', (await pg.locator('.asc-pr-name').allInnerTexts()).includes('Tadiso, Inc.'));
    await pg.fill('#pr-area', '15221');
    check('and sorted by distance from a ZIP', (await count('.asc-pr')) > 1 && (await pg.locator('.asc-pr').first().innerText()).includes('Narcotic Addiction Treatment Program') && (await count('.asc-pr-miles')) > 1);
    await pg.locator('.asc-pr-site').getByRole('button', { name: /^Refer to/ }).first().click();
    await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.waitForSelector('.asc-help:not(.is-draft)');
    await pg.waitForTimeout(400);
    let k = await contactOf(id);
    check('Refer Here fills in the referral on the blank card, under its need, and saves it', k.interactions.length === 1 && k.interactions[0].id === fid && k.interactions[0].need === 'Substance use treatment' && k.interactions[0].referral.providerId === 'upmc-wbh' && k.interactions[0].referral.facilityId === 'wph-natp' && k.interactions[0].what.startsWith('Referral: '));
    check('the referral is logged', k.log.some((l) => /^Referred to UPMC Western Behavioral Health/.test(l.text)));
    const ix = k.interactions[0].id;
    check('the card shows where they were referred, from the directory', (await pg.inputValue(`#ix-${ix}-ref`)).includes('Narcotic Addiction Treatment Program') && (await text(`#ix-${ix}-refd`)).includes('412-864-5300'));
    await pg.click(`#ix-${ix}-find`);
    await pg.waitForSelector('.asc-pr-count');
    await pg.selectOption('#pr-service', '');
    await pg.fill('#pr-q', 'Persad');
    await pg.locator('.asc-pr-site').getByRole('button', { name: /^Refer to/ }).first().click();
    await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.waitForTimeout(400);
    k = await contactOf(id);
    check('from a card, the pick replaces that interaction’s referral', k.interactions.length === 1 && k.interactions[0].referral.providerId === 'persad' && (await pg.evaluate(() => document.activeElement.id)) === `ix-${ix}-find`);
    await pg.fill(`#ix-${ix}-ref`, 'Dr. Lee, private practice');
    await pg.waitForTimeout(900);
    k = await contactOf(id);
    check('a provider not in the directory can be typed in', k.interactions[0].referral.name === 'Dr. Lee, private practice' && !k.interactions[0].referral.providerId && (await count(`#ix-${ix}-refd`)) === 0);
    await pg.click('#help-add-0'); await pg.waitForTimeout(100);
    await pg.locator('.asc-help.is-draft').getByRole('button', { name: 'Find a Provider' }).click();
    await pg.waitForSelector('.asc-pr-count');
    await pg.fill('#pr-other', 'Neighborhood counseling center');
    await btn('Use This Name', true).click();
    await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.waitForTimeout(400);
    k = await contactOf(id);
    check('or named from the search when it isn’t listed', k.interactions.length === 2 && k.interactions[1].referral.name === 'Neighborhood counseling center');
    await setMin(k.interactions[1].id, 10);
    await pg.waitForTimeout(700);
    k = await contactOf(id);
    check('suggested outcome: a warm transfer to the provider is Connected', ASC.suggestOutcome({ ...k, needs: [{ id: 'n', name: 'X' }], interactions: [{ ...k.interactions[1], how: 'Warm transfer', need: 'X' }] }, { id: 'n', name: 'X' }).outcome === 'Connected');
    check('suggested outcome: a number given is Info given, a cold transfer Handed off', ASC.suggestOutcome({ ...k, needs: [{ name: 'X' }], interactions: [{ ...k.interactions[0], how: 'Number given', need: 'X' }] }, { name: 'X' }).outcome === 'Info given'
      && ASC.suggestOutcome({ ...k, needs: [{ name: 'X' }], interactions: [{ ...k.interactions[0], how: 'Transferred', need: 'X' }] }, { name: 'X' }).outcome === 'Handed off');
    check('suggested outcome: nothing to go on, nothing suggested', ASC.suggestOutcome({ ...k, needs: [{ name: 'X' }, { name: 'Y' }], interactions: [] }, { name: 'X' }) === null);
  });

  const openHistory = async () => { await go(`#asc/contact/${kid}/wrap-up`); await btn('History', true).click(); };

  await part('ASC: v4.7 outreach, statuses, referrals', async () => {
    const B = await import('../src/data/backend.js');
    // Rules, on a copy of the data
    let db = await source();
    db.userId = 'u1';
    const next = B.nextUp(db);
    check('next up: ranked urgent, overdue, due today, referrals, then the rest', next.every((x, i) => !i || next[i - 1].rank <= x.rank) && next.some((x) => x.kind === 'referral'));
    check('next up: within a group, fewer missed calls first', next.filter((x) => x.rank === 4).every((x, i, l) => !i || l[i - 1].attempts <= x.attempts));
    check('next up: new referrals are mine or unassigned', next.filter((x) => x.kind === 'referral').every((x) => { const r = db.ascReferrals.find((y) => y.id === x.referralId); return r.status === 'new' && (!r.assignee || r.assignee === 'u1'); }));
    const a0 = db.actions.find((a) => a.tag === 'ASC' && !a.done && a.assignee === 'u1');
    B.updateAction(db, a0.id, { status: 'waiting' });
    check('status: Waiting on them keeps the item open', a0.status === 'waiting' && !a0.done);
    B.updateAction(db, a0.id, { status: 'unreachable' });
    check('status: Unable to reach closes it', a0.status === 'unreachable' && a0.done);
    B.updateAction(db, a0.id, { done: false });
    check('status: reopening from a checkbox sets Open', a0.status === 'open');
    let bad = ''; try { B.addAttempt(db, { actionId: a0.id, result: 'Shrug' }); } catch (e) { bad = e.message; }
    check('attempts need a known result', /what happened/.test(bad));
    B.addAttempt(db, { actionId: a0.id, result: 'No answer' });
    check('an attempt is logged on the item, which is now in progress', a0.attempts.length === 1 && a0.status === 'progress');
    const k0 = B.createContact(db, { channel: 'phone', actionId: a0.id });
    check('calling about an action item: outreach, on their record, Identify skipped', k0.direction === 'out' && k0.clientId === a0.clientId && k0.identifiedIn === 'profile' && k0.purpose.actionId === a0.id);
    const kk = db.contacts.find((x) => x.id === k0.id);
    Object.assign(kk, { needs: [{ id: 'n1', name: 'Housing', urg: 'Routine', outcome: 'Info given', outcomeNote: '' }] });
    B.closeContact(db, k0.id, { logId: 'CL-3' });
    check('closing that call marks the item done', a0.status === 'done' && a0.done);
    check('ranges set minutes to whole units', B.updateContact(db, B.createContact(db, { channel: 'phone' }).id, { interactions: [{ id: 'x', what: 'MATP', range: '15-30', min: '7' }] }).contact.interactions[0].min === '30');

    // Referrals are hidden for the MVP: the page goes to Next Up, and Next Up leaves them out.
    await go('#asc/referrals');
    await pg.waitForSelector('#asc-next-h');
    check('referrals are hidden: their link opens next steps on Home', pg.url().endsWith('#asc/referrals') && (await count('.asc-next-steps')) === 1);
    check('referrals waiting for intake show in Next steps (v5.5)', (await count('.asc-next.is-referral')) > 0 && (await text('.asc-next-steps')).includes('Referrals waiting for intake'));

    // Minute ranges and the reminders' status where the help is
    await go('#client/c8/asc');
    await pg.locator('.topbar').getByRole('button', { name: 'New Contact' }).click();
    await pg.waitForSelector('.asc-safety');
    const rid = contactId();
    await pg.locator('.asc-add-row').getByRole('button', { name: 'Rides to care' }).click(); await pg.waitForTimeout(300);
    const ixId = await addIx('MATP');
    await pg.locator('.asc-help').first().getByRole('button', { name: 'Add Reminder' }).click();
    await pg.locator('input[id$="-due"]').first().fill(today()); await btn('Save Reminder', true).click(); await pg.waitForTimeout(800);
    const sel = pg.locator('.asc-rem-list .asc-status-pick select').first();
    check('a reminder shows its status right where the help is', (await sel.inputValue()) === 'open');
    await sel.selectOption('waiting'); await pg.waitForTimeout(600);
    const remId = (await contactOf(rid)).links.find((l) => !l.auto).actionId;
    check('and changes it there', (await source()).actions.find((a) => a.id === remId).status === 'waiting');
    // v5.11: time is picked as a range for each service string, in Wrap Up
    await pg.locator('.asc-step[href$="/wrap-up"]').click(); await pg.waitForSelector('#h-time');
    const svc = 'Casefinding';
    const trow = await addTime(svc);
    check('time is picked as a range', (await trow.locator('.asc-min-row [role="group"] button').count()) === 4 && (await trow.locator('input[type="number"]').count()) === 0);
    await setTime(svc, 30);
    check('a range shows its units', (await trow.locator('.asc-units').innerText()) === '2 units');
    await setTime(svc, 50);
    check('custom minutes round up to the next unit', (await trow.locator('.asc-units').innerText()) === '4 units');
    await pg.waitForTimeout(800);
    const kk2 = await contactOf(rid);
    check('saved with its range, on the service string', kk2.time[0].range === 'custom' && kk2.time[0].min === '50' && kk2.time[0].service === svc);

    // Next Up
    await go('#asc/next');
    await pg.waitForSelector('.asc-next');
    check('Next Up groups what’s waiting', (await count('.asc-next-group')) >= 2 && (await text('.asc-next-label')).length > 0);
    const firstStatus = pg.locator('.asc-next .asc-status-pick select').first();
    if (await firstStatus.count()) { await firstStatus.selectOption('progress'); await pg.waitForTimeout(500); }
    check('statuses change from Next Up', !(await firstStatus.count()) || (await firstStatus.inputValue()) === 'progress');

    // A check-in from the client's record that nobody answers becomes an item to try again
    await go('#client/c14/asc');
    await btn(/^Outreach Call/).click(); await pg.waitForSelector('#asc-call-title');
    await btn('No Answer: Log Attempt', true).click();
    await pg.getByLabel('No answer').check(); await btn('Log Attempt', true).click(); await pg.waitForTimeout(600);
    const check1 = (await source()).actions.find((a) => a.clientId === 'c14' && /^Check-in call/.test(a.text));
    check('a check-in nobody answered becomes an action item with the attempt', !!check1 && check1.attempts.length === 1 && check1.status === 'progress');
  });

  await part('ASC: QA pass 2 (v4.0.1)', async () => {
    const B = await import('../src/data/backend-asc.js');
    // Rules on a copy of the data, so nothing here changes what the app shows.
    const db = await source();
    let refused = '';
    try { B.updateContact(db, kid, { intake: { story: 'changed after close' } }); } catch (e) { refused = e.message; }
    check('a closed contact refuses changes to its answers', /closed/.test(refused));
    let notesOk = true;
    try { B.updateContact(db, kid, { notes: [] }); } catch (e) { notesOk = false; }
    check('but still takes notes and action items', notesOk);
    const fresh = B.createContact(db, { channel: 'phone' });
    const r = B.updateContact(db, fresh.id, { interactions: [{ id: 'x1', what: 'w'.repeat(900), min: '6000', place: 'Telephone [code TBD]', evil: 1 }] });
    const ix = r.contact.interactions[0];
    check('saved interactions are trimmed and capped', ix.what.length === 300 && ix.min === '600' && !('evil' in ix));
    let closedLog = '';
    const k9 = db.contacts.find((x) => x.status === 'closed' && x.channel === 'phone');
    k9.logId = '';
    try { B.updateContact(db, k9.id, { logId: 'CL-55555' }); } catch (e) { closedLog = e.message; }
    check('a closed call missing its Call Log ID can still get one', !closedLog && k9.logId === 'CL-55555');
    try { B.updateContact(db, k9.id, { logId: 'CL-66666' }); closedLog = ''; } catch (e) { closedLog = e.message; }
    check('but not change it once it has one', /closed/.test(closedLog));

    // Closed contacts show their answers read-only.
    await go(`#asc/contact/${kid}/intake`);
    await pg.waitForSelector('.asc-locked');
    check('a closed contact is read-only', (await pg.locator('fieldset.asc-locked[disabled]').count()) === 1 && (await pg.locator('fieldset.asc-locked textarea, fieldset.asc-locked input').first().isDisabled()) && (await count('#asc-story')) === 0 && (await text('.asc-locked-note')).includes('This contact is closed'));

    // Focus moves where the work is.
    await go('#asc');
    const id = await newCall();
    await pg.locator('.asc-progress').getByRole('button', { name: /^Consent/ }).click(); await pg.waitForTimeout(150);
    check('the progress bar moves focus to that section', (await pg.evaluate(() => document.activeElement.id)) === 'h-consent');
    await opt('h-caller', 'Parent or guardian').click();
    await pg.fill('#asc-reach-phone', '412-555-0177');
    await pg.fill('#i-first', 'Jayden'); await pg.fill('#i-last', 'Ruiz');
    await pg.click('#i-search');
    check('someone already in ASC shows their status in the results', (await pg.locator('.asc-result-group', { hasText: 'In MCI' }).locator('.status').first().innerText()).startsWith('Enrolled'));
    await btn('Select Jayden Ruiz', true).click(); await pg.waitForTimeout(600);
    check('someone already in ASC goes straight on, and focus moves to their summary', (await pg.evaluate(() => document.activeElement.id)) === 'h-summary');
    const found = await contactOf(id);
    check('found in intake: on their record straight away, still two tabs', found.clientId === 'c65' && found.identifiedIn === 'intake' && (await count('.asc-step')) === 2);
    check('already opted in, so no checkbox to ask again', (await count('#asc-optin')) === 0 && (await text('section[aria-labelledby="h-consent"]')).includes('opted in on'));
    check('what’s on file fills in, with the change kept', (await pg.inputValue('#asc-reach-phone')) === '412-555-0177' && (await pg.inputValue('#asc-reach-street')).length > 0);
    const rec = (await source()).clients.find((c) => c.id === 'c65').addresses.find((a) => a.id === 'asc-' + id);
    check('the new phone is saved on their record as reported to ASC', !!rec && rec.phone.number === '412-555-0177' && rec.specificSources[0].code === 'ASC' && rec.sources[0] === 'OBH' && !rec.end);
    await btn('Use What’s on File', true).click(); await pg.waitForTimeout(600);
    check('Use What’s on File takes it back off', !(await source()).clients.find((c) => c.id === 'c65').addresses.some((a) => a.id === 'asc-' + id));
    await pg.getByRole('button', { name: /Next: Wrap Up/ }).click();
    await pg.waitForTimeout(200);
    check('Next goes to Wrap Up', pg.url().endsWith('/wrap-up'));
    await go(`#asc/contact/${id}/intake`); await pg.waitForSelector('.asc-safety');
    check('focusing never scrolls the app shell', await pg.evaluate(() => document.scrollingElement.scrollTop === 0 && document.scrollingElement.scrollHeight <= innerHeight + 1));

    // A save that fails for connection reasons keeps the typing and can be retried.
    if (api) {
      await ctx.route(`**/api/asc/contacts/${id}`, (rt) => (rt.request().method() === 'PATCH' ? rt.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Service down"}' }) : rt.continue()));
      await pg.fill('#asc-story', 'Typed while the connection was down.');
      await pg.waitForSelector('.asc-save.is-error');
      check('a failed save keeps what was typed', (await pg.inputValue('#asc-story')) === 'Typed while the connection was down.' && (await text('.asc-save')).includes('still here'));
      await ctx.unroute(`**/api/asc/contacts/${id}`);
      await pg.locator('.asc-save').getByRole('button', { name: 'Try Again' }).click();
      await pg.waitForSelector('.asc-save', { state: 'detached' });
      await pg.waitForTimeout(200);
      check('Try Again saves it', (await contactOf(id)).intake.story === 'Typed while the connection was down.');
    }

    // Laptop width: the contact list and the client tabs fit without scrolling sideways.
    await pg.setViewportSize({ width: 1066, height: 807 });
    await go('#asc/all');
    await pg.waitForSelector('.table[aria-label="ASC contacts"]');
    check('Contacts fits a laptop screen', await pg.evaluate(() => { const w = document.querySelector('.table[aria-label="ASC contacts"]').parentElement; return w.scrollWidth <= w.clientWidth + 1; }));
    await go('#client/c65/asc');
    await pg.waitForSelector('.tabs');
    check('every client tab fits, ASC included', await pg.evaluate(() => { const w = document.querySelector('.tabs-wrap'); return w.scrollWidth <= w.clientWidth + 1; }));
    await pg.setViewportSize({ width: 1440, height: 1000 });
  });

  await part('v5.3: lighter, row actions, shortcuts, folding needs', async () => {
    await go('#home');
    check('search shows its shortcut, and the start buttons name theirs', (await text('.page-tools .search-launch .kbd')) === 'Alt+K'
      && (await pg.getAttribute('.page-tools [data-shortcut="new-phone"]', 'aria-keyshortcuts')) === 'Alt+N' && (await count('[data-shortcut="new-person"]')) === 0);
    check('controls are 32px on a laptop', await pg.evaluate(() => Math.round(document.querySelector('.page-tools .btn-primary').getBoundingClientRect().height) === 32));
    // Row actions: hidden until the row is hovered or focused
    await go('#asc/all');
    await pg.waitForSelector('.table[aria-label="ASC contacts"] .tr.is-row');
    const row = pg.locator('.table[aria-label="ASC contacts"] .tr.is-row').first();
    const op = () => row.locator('.row-acts').evaluate((el) => getComputedStyle(el).opacity);
    check('row actions are out of the way until needed', (await op()) === '0');
    await row.hover(); await pg.waitForTimeout(250);
    check('hovering a row shows its actions', (await op()) === '1' && /Open|Continue/.test(await row.locator('.row-acts').innerText()));
    await pg.mouse.move(0, 0); await pg.waitForTimeout(250);
    await row.locator('.row-acts a').focus(); await pg.waitForTimeout(250);
    check('so does keyboard focus', (await op()) === '1');
    // Shortcuts
    await pg.locator('#asc-search').focus();
    await pg.keyboard.press('Alt+KeyU'); await pg.waitForTimeout(300);
    check('Alt+U opens Next Up, even from a field', pg.url().endsWith('#asc/next'));
    await pg.keyboard.press('Alt+KeyC'); await pg.waitForTimeout(300);
    check('Alt+C opens Contacts', /#asc(\/[a-z-]+)?$/.test(pg.url()) && (await text('h1')) === 'Contacts');
    await pg.keyboard.press('Alt+Slash'); await pg.waitForSelector('.modal .kbd-list');
    check('Alt+/ lists every shortcut', (await count('.kbd-list > div')) === 10 && (await text('.modal')).includes('Call Log ID'));
    await pg.keyboard.press('Escape'); await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.keyboard.press('Alt+KeyK'); await pg.waitForSelector('.modal');
    check('Alt+K opens client search', (await count('#search-modal, .modal [type="search"], .modal input')) > 0);
    await pg.keyboard.press('Escape'); await pg.waitForSelector('.modal', { state: 'detached' });
    await pg.keyboard.press('Alt+KeyN'); await pg.waitForURL(/\/intake$/);
    await pg.waitForSelector('.asc-safety');
    const id = pg.url().split('/').slice(-2)[0];
    check('Alt+N starts a phone call', (await contactOf(id)).channel === 'phone');
    await pg.keyboard.press('Alt+KeyL'); await pg.waitForTimeout(200);
    check('Alt+L goes to the Call Log ID', (await pg.evaluate(() => document.activeElement.id)) === 'asc-logid');
    await pg.keyboard.type('CL-53001');
    check('typing shows Saving…, then a quiet Saved', (await text('.asc-saved')).includes('Saving'));
    await pg.waitForSelector('.asc-saved:not(.is-busy)');
    check('Saved', (await text('.asc-saved')) === 'Saved');
    // A finished need folds to one line once you move on, and Edit opens it again
    await opt('q-safety', 'No').click();
    await pg.locator('.asc-add-needs .opt.is-add').first().click(); await pg.waitForTimeout(300);
    await addIx('Gave them the 211 number');
    const need = (await contactOf(id)).needs[0];
    await pg.locator('#out-' + need.id).selectOption('Info given'); await pg.waitForTimeout(400);
    check('it stays open while you work in it', (await count('.asc-need-card.is-folded')) === 0);
    await pg.click('#asc-story'); await pg.waitForTimeout(200);
    check('moving on folds it to one line', (await count('.asc-need-card.is-folded')) === 1 && (await text('.asc-need-fold')).includes('Info given') && (await text('.asc-need-fold')).includes('Gave them the 211 number') && !(await pg.locator('#out-' + need.id).isVisible()));
    await pg.locator('.asc-need-fold').getByRole('button', { name: /^Edit/ }).click(); await pg.waitForTimeout(200);
    check('Edit opens it, with focus inside', (await count('.asc-need-card.is-folded')) === 0 && (await pg.evaluate(() => !!document.activeElement.closest('.asc-need-card'))));
    await pg.click('#asc-story'); await pg.waitForTimeout(200);
    // Less motion when asked for
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    check('no transitions with reduced motion', await pg.evaluate(() => getComputedStyle(document.querySelector('.btn-primary')).transitionDuration === '0s'));
    await pg.emulateMedia({ reducedMotion: 'no-preference' });
    await pg.keyboard.press('Alt+Digit2'); await pg.waitForSelector('#h-wneeds');
    check('Alt+2 opens Wrap Up', pg.url().endsWith('/wrap-up'));
    await btn('Close Contact', true).click(); await pg.waitForSelector('.asc-closed');
  });

  await part('v5.4: design tokens, Home by role, preview', async () => {
    let tokErr = ''; try { (await import('node:child_process')).execSync('node tools/build-tokens.mjs --check', { cwd: new URL('..', import.meta.url).pathname, stdio: 'pipe' }); } catch (e) { tokErr = String(e.stderr || e.message); }
    check('tokens.css is built from the token files, and every status tone passes contrast', !tokErr, tokErr);
    await go('#home');
    check('the page uses the tokens: status text, card corners', (await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--status-success-fg').trim())) === '#005639'
      && (await pg.evaluate(() => getComputedStyle(document.querySelector('.panel-card')).borderTopLeftRadius)) === '10px');
    check('IDs use the app’s font, not a typewriter face', !(await pg.evaluate(() => getComputedStyle(document.querySelector('.link-btn.mono')).fontFamily)).includes('monospace'));
    check('tiles for a coordinator', (await pg.locator('.today-tiles .tile-label').allInnerTexts()).join('|') === 'Urgent or overdue|Due today|Your contacts in progress|Your close-outs pending');
    await pg.locator('.today-tiles .tile', { hasText: 'Urgent or overdue' }).click(); await pg.waitForTimeout(400);
    check('a count leads to the work: Urgent or overdue goes to next steps', (await pg.evaluate(() => document.activeElement.id)) === 'asc-next-h');
    await go('#my-action-items'); await go('#asc/next'); await pg.waitForSelector('.asc-next-steps'); await pg.waitForTimeout(200);
    check('#asc/next opens Home at next steps', (await text('h1')).startsWith('Good') && (await pg.evaluate(() => document.activeElement.id)) === 'asc-next-h');
    // Preview a contact without leaving the list (v5.18: starred clients have no Preview; their name opens the record)
    await go('#asc/all');
    const row = pg.locator('.table[aria-label="ASC contacts"] .tr.is-row').first();
    const ref = (await row.locator('.link-btn.mono').innerText()).trim();
    await row.hover(); await row.getByRole('button', { name: /^Preview/ }).click();
    await pg.waitForSelector('.modal .peek');
    check('and a contact’s needs, outcomes and who handled it', (await text('.modal-head')).includes(ref) && (await text('.modal')).includes('Needs') && (await count('.modal .peek-foot .btn-primary')) === 1);
    await pg.keyboard.press('Escape'); await pg.waitForSelector('.modal', { state: 'detached' });
    // A supervisor's Home
    await go('#home');
    await pg.selectOption('#switch-user', 'u4'); await pg.waitForSelector('.side-user:has-text("Priya")'); await pg.waitForSelector('.today-tiles');
    check('tiles for a supervisor', (await pg.locator('.today-tiles .tile-label').allInnerTexts()).join('|') === 'Close-outs to review|Team contacts in progress|Team items overdue|Your urgent, overdue and due today');
    await pg.selectOption('#switch-user', 'u1'); await pg.waitForSelector('.side-user:has-text("Logan")');
  });

  await part('v5.5: next steps from action items, screening order, search', async () => {
    const B = await import('../src/data/backend-asc.js');
    const BB = await import('../src/data/backend.js');
    // Rules on a copy of the data
    const copy = await source();
    copy.userId = 'u4';
    const dana = copy.actions.find((a) => a.assignee !== 'u1' && a.tag === 'ASC' && !a.done && a.clientId);
    B.reassign(copy, { to: 'u1', actionIds: [dana.id] });
    copy.userId = 'u1';
    let items = B.nextUp(copy, {});
    check('work reassigned to you says so in Next steps', items.some((x) => x.actionId === dana.id && x.why.includes('reassigned to you by Priya Natarajan')));
    const star = copy.clients.find((c) => c.starred);
    BB.createNote(copy, star.id, { tag: 'ASC', author: 'u2', text: 'Spoke with the landlord; inspection moved to Friday.' });
    items = B.nextUp(copy, {});
    check('a new case note someone else wrote on a starred client is an update', items.some((x) => x.kind === 'note' && x.rank === 4.5 && x.clientId === star.id && x.why.includes('Dana Whitfield')));
    check('referrals waiting for intake are in Next steps', items.some((x) => x.kind === 'referral' && x.rank === 4));
    const needItem = copy.actions.find((a) => a.need && !a.done && a.clientId);
    const needK = copy.contacts.find((k) => k.id === needItem.need.contactId);
    copy.userId = needK.staff;
    B.resolveNeed(copy, needK.id, { needId: needItem.need.needId, outcome: 'Connected' });
    check('resolving a need marks its follow-up action item done', copy.actions.find((a) => a.id === needItem.id).done);
    check('old physical health answers were converted', (await source()).contacts.every((k) => !k.screening || ['Yes', 'No', 'Unknown', null, undefined, ''].includes(k.screening.ph)));
    // Screening: the concern first, the same order for every question
    await go('#asc');
    const id = await newCall();
    const order = async (q) => (await pg.locator('[aria-labelledby="q-' + q + '"] button').allInnerTexts()).map((t) => t.trim()).join('|');
    check('physical health asks like mental health', (await text('#q-ph')) === 'Any physical health concerns?' && (await order('ph')) === 'Yes|No|Unknown');
    check('housing: no housing first', (await order('house')) === 'No housing|At risk of losing it|Yes, stable|Unknown');
    check('food: no first', (await order('food')) === 'No|Sometimes|Yes|Unknown');
    // Client details together, fewer words
    check('consent, then contact info and demographics, sit right under who the client is', await pg.evaluate(() => { const s = [...document.querySelectorAll('section.asc-section')].map((x) => x.getAttribute('aria-labelledby')); return s.indexOf('h-consent') === s.indexOf('h-client') + 1 && s.indexOf('h-reach') === s.indexOf('h-consent') + 1; }));
    check('the extra hint lines are gone', !(await text('.asc-view')).includes('more narrows it') && !(await text('.asc-view')).includes('Nothing identifies them') && !(await text('.asc-view')).includes('Fills in once you add'));
    // More Fields in Find them
    await btn('More Fields', true).click();
    const rosa = (await source()).clients.find((c) => c.id === 'c14');
    await pg.fill('#i-mci', rosa.mci); await pg.click('#i-search');
    await pg.waitForSelector('.asc-result-group');
    check('Find them can search by MCI ID', (await text('.asc-results')).includes(rosa.first + ' ' + rosa.last));
    await go('#asc/all');
    check('Contacts shows no call lengths', !/\d+ min/.test(await text('.table[aria-label="ASC contacts"]')));
    check('the Event ID fits its column', await pg.evaluate(() => [...document.querySelectorAll('.table[aria-label="ASC contacts"] .link-btn.mono')].every((a) => a.scrollWidth <= a.parentElement.clientWidth + 1)));
    // Advanced search in Search for Client
    await go('#home');
    await pg.locator('.page-tools .search-launch').click(); await pg.waitForSelector('.modal');
    if (await count('.modal button:has-text("Clear")')) await btn('Clear', true).click(); // the dialog remembers the last search
    await btn('Advanced Search', true).click();
    const db = await source();
    const k5 = db.contacts.find((x) => x.clientId && x.logId && /^CL-/.test(x.logId));
    await pg.fill('#s-ref', k5.logId);
    await pg.locator('.modal').getByRole('button', { name: 'Search', exact: true }).click();
    await pg.waitForSelector('.modal .table .tr.is-row');
    const kc = db.clients.find((c) => c.id === k5.clientId);
    check('advanced search finds the client on a Call Log ID', (await pg.locator('.modal .table .tr.is-row').count()) >= 1 && (await text('.modal .table')).includes(kc.last));
    await btn('Clear', true).click();
    await pg.fill('#s-zip', kc.address.zip.slice(0, 5)); await pg.fill('#s-last', kc.last);
    await pg.locator('.modal').getByRole('button', { name: 'Search', exact: true }).click();
    await pg.waitForSelector('.modal .table .tr.is-row');
    check('and by ZIP with a last name', (await text('.modal .table')).includes(kc.last));
    await btn('Clear', true).click();
    await pg.keyboard.press('Escape'); await pg.waitForSelector('.modal', { state: 'detached' });
  });

  await part('v5.9: call notes in the panel', async () => {
    await go('#asc');
    await pg.keyboard.press('Alt+KeyN'); await pg.waitForURL(/\/intake$/); await pg.waitForSelector('.asc-safety');
    const id = pg.url().split('/').slice(-2)[0];
    check('no What’s going on section in the form', (await count('#h-story')) === 0 && (await count('.x3-main #asc-story')) === 0);
    const head = await pg.locator('aside.panel .panel-section').first().getAttribute('aria-labelledby');
    check('Call Notes are first in the right panel', head === 'asc-callnotes-h' && (await text('#asc-callnotes-h')) === 'Call Notes' && (await count('aside.panel #asc-story')) === 1);
    await pg.fill('#asc-story', 'Mom says the school called twice.'); await pg.waitForTimeout(900);
    check('typing saves with the contact', (await contactOf(id)).intake.story === 'Mom says the school called twice.');
    check('no Add Time button on the notes', (await count('.asc-stamp')) === 0);
    await pg.focus('#asc-story'); await pg.keyboard.press('Control+End'); await pg.keyboard.press('Enter');
    await pg.keyboard.type('Needs a ride Thursday.'); await pg.waitForTimeout(900);
    await pg.click('.asc-step[href$="/wrap-up"]'); await pg.waitForSelector('#h-wneeds');
    check('the notes stay on screen on Wrap Up', (await pg.inputValue('#asc-story')).endsWith('Needs a ride Thursday.'));
    await pg.locator('#h-wneeds').focus();
    await pg.keyboard.press('Alt+KeyJ'); await pg.waitForTimeout(200);
    check('Alt+J goes to the notes', (await pg.evaluate(() => document.activeElement.id)) === 'asc-story');
    // Three-column trial: the notes column is always open, so there's nothing to fold.
    check('the notes column can’t be folded away', !(await pg.locator('.x3-side .panel-head .rail-btn').isVisible()) && (await count('.x3-side #asc-story')) === 1);
    const preview = await pg.locator('.asc-note-preview').count() ? await text('.asc-note-preview') : '';
    const note = (await import('../src/data/asc.js')).summaryNote(await contactOf(id), 'Test');
    check('the summary note carries them, as typed', /Notes from the call:\nMom says the school called twice\.\nNeeds a ride Thursday\./.test(note) && !note.includes('In their words') && (preview === '' || preview.includes('Notes from the call')));
    await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(200);
    const jump = pg.locator('.asc-notes-jump');
    check('at phone width a pinned button brings the notes back', await jump.isVisible());
    await jump.click(); await pg.waitForTimeout(300);
    check('and goes to them', (await pg.evaluate(() => document.activeElement.id)) === 'asc-story');
    await pg.setViewportSize({ width: 1440, height: 1000 });
    await pg.goto(BASE + '#asc/contact/' + id + '/wrap-up'); await pg.waitForSelector('#h-wneeds');
    check('desktop has no pinned button', !(await jump.isVisible()));
  });

  await part('v5.10: Find them and stay anonymous line up', async () => {
    await go('#asc');
    await pg.keyboard.press('Alt+KeyN'); await pg.waitForURL(/\/intake$/); await pg.waitForSelector('.asc-find');
    const h = await pg.evaluate(() => [document.querySelector('.asc-find').getBoundingClientRect(), document.querySelector('.asc-stay').getBoundingClientRect()].map((r) => [Math.round(r.top), Math.round(r.height)]));
    // Three-column trial: in the left column the two stack, so they line up by width instead.
    const w = await pg.evaluate(() => [document.querySelector('.asc-find'), document.querySelector('.asc-stay')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; }));
    check('Find them and Or stay anonymous line up', h[0][0] === h[1][0] ? h[0][1] === h[1][1] : (w[0][0] === w[1][0] && w[0][1] === w[1][1]), JSON.stringify([h, w]));
    const row = await pg.evaluate(() => { const a = document.querySelector('.asc-find-more').getBoundingClientRect(), b = document.getElementById('i-search').getBoundingClientRect(); return Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < 4 && b.left > a.right; });
    check('More Fields and Search share a line', row);
    await pg.click('.asc-find-more'); await pg.waitForTimeout(150);
    check('More Fields opens the extra fields above that line, with focus on the first', (await pg.evaluate(() => document.activeElement.id)) === 'i-mci'
      && await pg.evaluate(() => document.getElementById('asc-find-more').getBoundingClientRect().bottom <= document.getElementById('i-search').getBoundingClientRect().top));
    check('no explaining lines under Contact info or Needs', (await count('section[aria-labelledby="h-reach"]')) === 1 && !(await pg.locator('section[aria-labelledby="h-reach"]').innerText()).includes('Optional. Kept') && !(await pg.locator('section[aria-labelledby="h-needs"]').innerText()).includes('Each need is finished'));
  });

  await part('v5.11: time by service string, one contact flow, everyone’s action items', async () => {
    const B = await import('../src/data/backend-asc.js');
    const BB = await import('../src/data/backend.js');
    // Older contacts: minutes on each piece of help become one row for each service string, added up.
    const copy = await source();
    const old = copy.contacts.find((k) => k.status === 'closed' && k.clientId && k.interactions.length);
    delete copy.ascV511;
    old.time = undefined;
    old.interactions = [
      { id: 'o1', what: 'A', need: 'Housing', type: ASC.SERVICES[1], how: 'Number given', range: '15-30', min: '30', place: 'Telephone [code TBD]', notes: '', referral: null },
      { id: 'o2', what: 'B', need: 'Food or other benefits', type: ASC.SERVICES[1], how: 'Number given', range: 'custom', min: '20', place: 'Telephone [code TBD]', notes: '', referral: null },
      { id: 'o3', what: 'C', need: 'Housing', type: ASC.SERVICES[2], how: 'Warm transfer', range: 'lt15', min: '15', place: 'Office [code TBD]', notes: '', referral: null }];
    const up = B.getContact(copy, old.id).contact || B.getContact(copy, old.id);
    const t = (up.time || old.time);
    check('older contacts: minutes are added up for each service string', t.length === 2 && t[0].service === ASC.SERVICES[1] && t[0].min === '50' && t[1].min === '15' && t[1].place === 'Office [code TBD]');
    check('units come from the combined minutes (50 min is 4 units, not 2 + 2)', ASC.timeTotals(old).units === 5);
    const month = ASC.dayOf(old.startedAt).slice(0, 7);
    copy.userId = 'u4'; // a supervisor runs the report
    const rows = B.stateReport(copy, month).rows.filter((r) => r.contactId === old.id);
    check('the state report has one row for each service string on a contact', rows.length === 2 && rows[0].units === 4 && rows[1].units === 1);
    // In person is a Type: no Call Log ID, no Visit ID, and the provider is typed in
    const p = B.createContact(copy, { channel: 'person' });
    check('a new in-person contact has no ID and no default provider', p.logId === '' && p.site === '');
    // Everyone's action items
    await go('#my-action-items');
    await pg.waitForSelector('.feed-scope');
    check('Action Items: Mine or Everyone’s', JSON.stringify(await pg.locator('.feed-scope .segmented button').allInnerTexts()) === '["Mine","Everyone’s"]' && (await count('#team-who')) === 0);
    await pg.locator('.feed-scope').getByRole('button', { name: 'Everyone’s' }).click();
    await pg.waitForSelector('#team-who'); await pg.waitForSelector('.feed .feed-item');
    const me511 = await pg.locator('#team-who option', { hasText: '(me)' }).getAttribute('value');
    await pg.locator('.segmented.is-small').getByRole('button', { name: /^Open/ }).click(); await pg.waitForTimeout(150);
    const team = (await source()).actions.filter((a) => a.tag === 'ASC' && !a.done);
    await pg.waitForTimeout(400);
    check('Everyone’s shows every open ASC action item, whoever it’s assigned to', (await text('.segmented.is-small')).includes('Open (' + team.length + ')'));
    const someone = team.find((a) => a.assignee !== me511);
    await pg.selectOption('#team-who', someone.assignee); await pg.waitForTimeout(200);
    const theirs = team.filter((a) => a.assignee === someone.assignee);
    check('filter by who it’s assigned to; each of theirs can be taken', (await text('.segmented.is-small')).includes('Open (' + theirs.length + ')') && (await count('.feed-take')) === Math.min(theirs.length, await count('.feed .feed-item')));
    const row = pg.locator('.feed-item', { has: pg.locator('.feed-take') }).first();
    const what = (await row.locator('.feed-text').innerText()).trim();
    await row.locator('.feed-take').click(); await pg.waitForTimeout(600);
    const taken = (await source()).actions.find((a) => a.text === what && a.tag === 'ASC' && a.assignee === me511);
    check('Take It makes it yours, and stamps who moved it', !!taken && taken.reassigned && taken.reassigned.by === me511 && taken.reassigned.from === someone.assignee);
    check('a toast says whose it was, with Undo', (await text('.toast')).includes('is yours now, from') && (await count('.toast [data-shortcut="undo"]')) === 1);
    await pg.locator('.toast [data-shortcut="undo"]').click(); await pg.waitForTimeout(600);
    check('Undo hands it back', (await source()).actions.find((a) => a.id === taken.id).assignee === someone.assignee);
    check('personal items stay with their owner', !(await text('.feed')).includes('PERSONAL') && !(await pg.locator('.feed .tag-chip').allInnerTexts()).some((t) => /personal/i.test(t)));
    await pg.locator('.feed-scope').getByRole('button', { name: 'Mine' }).click();
  });

  await part('v5.12: the real service strings and subtypes', async () => {
    check('the list has the six service strings, in its order', JSON.stringify(ASC.SERVICES) === JSON.stringify(['Intake', 'Administrative Management Services', 'Benefit Assistance', 'Liability', 'Casefinding', 'Referral to BH Services']));
    check('with their subtypes, and record ids', ASC.subtypesOf('Benefit Assistance').join() === 'SSI,SSD,MA' && ASC.subtypesOf('Referral to BH Services').length === 21 && ASC.subtypesOf('Intake').length === 0 && ASC.serviceRecord('Benefit Assistance', 'MA').id === 'reciePJzhlfAWy5iw');
    check('a time row on a service string with subtypes needs one (v5.13: on the row, not the help)', ASC.timeMissing({ service: 'Benefit Assistance', subtype: '', min: '15', place: 'Telephone [code TBD]' }).join() === 'subtype' && !ASC.timeMissing({ service: 'Intake', subtype: '', min: '15', place: 'Telephone [code TBD]' }).length && !ASC.missingFor({ what: 'x', type: 'Benefit Assistance', subtype: '' }).length);
    // Older contacts move from the placeholders to the real strings, with time under two that now share one added up
    const B = await import('../src/data/backend-asc.js');
    const copy = await source();
    const old = copy.contacts.find((k) => k.status === 'closed' && k.interactions.length);
    delete copy.ascV512;
    old.interactions = [{ id: 'q1', what: 'A', need: 'Housing', type: ASC.IX_TYPES[0], how: 'Number given', notes: '', referral: null }, { id: 'q2', what: 'B', need: 'Housing', type: ASC.IX_TYPES[1], how: 'Number given', notes: '', referral: null }];
    old.time = [{ id: 't1', service: ASC.IX_TYPES[3], range: '', min: '10', place: 'Telephone [code TBD]' }, { id: 't2', service: ASC.IX_TYPES[1], range: '', min: '20', place: '' }];
    B.getContact(copy, old.id);
    check('older help moves to the real service strings', old.interactions.map((x) => x.type).join('|') === 'Intake|Benefit Assistance' && old.time.map((t) => t.service).join('|') === 'Casefinding|Benefit Assistance');
    // On Intake: a typed piece of help starts as Intake; changing it to one with subtypes asks for one
    await go('#asc');
    await pg.keyboard.press('Alt+KeyN'); await pg.waitForURL(/\/intake$/); await pg.waitForSelector('.asc-add-row');
    const id = pg.url().split('/').slice(-2)[0];
    await pg.locator('.asc-add-row').getByRole('button', { name: 'Housing' }).click(); await pg.waitForTimeout(300);
    await addIx('Explained SSI', 0);
    check('the help has no service line', (await count('.asc-codes')) === 0);
    await pg.locator('.asc-step[href$="/wrap-up"]').click(); await pg.waitForSelector('#h-time');
    await pg.click('#asc-time-add'); await pg.waitForTimeout(300);
    const row = pg.locator('li.asc-time').last();
    check('a new row starts as Intake, with no subtype to pick', (await row.locator('select[id$="-svc"]').inputValue()) === 'Intake' && (await row.locator('select[id$="-sub"]').count()) === 0);
    await row.locator('select[id$="-svc"]').selectOption('Benefit Assistance'); await pg.waitForTimeout(300);
    check('Benefit Assistance asks for its subtype: SSI, SSD or MA', JSON.stringify(await row.locator('select[id$="-sub"] option').allInnerTexts()) === '["Choose one","SSI","SSD","MA"]' && (await row.innerText()).includes('Missing: subtype, time'));
    await row.locator('select[id$="-sub"]').selectOption('SSI'); await pg.waitForTimeout(600);
    const k = await contactOf(id);
    check('saved on the row', k.time[0].service === 'Benefit Assistance' && k.time[0].subtype === 'SSI' && (await row.innerText()).includes('Missing: time'));
  });

  await part('v5.13: next steps as action items, and the smaller changes', async () => {
    await go('#home'); await pg.waitForSelector('.asc-next');
    const t = pg.locator('.asc-next-toggle'); if ((await t.count()) && (await t.getAttribute('aria-expanded')) === 'false') await t.click();
    check('next steps have no Call, Contact or status menu', (await pg.locator('.asc-next-steps').getByRole('button', { name: /^Call/ }).count()) === 0 && (await pg.locator('.asc-next-steps').getByRole('link', { name: /^Contact/ }).count()) === 0 && (await count('.asc-next select')) === 0);
    const box = pg.locator('.asc-next.has-check input[type="checkbox"]').first();
    check('an action item in next steps has a box to mark it done, labelled with what it is', (await box.count()) === 1 && (await pg.locator('.asc-next.has-check .asc-next-text').count()) > 0 && !!(await box.getAttribute('aria-labelledby')));
    const what = (await pg.locator('.asc-next.has-check .asc-next-text').first().innerText()).trim();
    const before = await count('.asc-next');
    // v5.18: only the box marks it done; clicking its words does nothing
    await pg.locator('.asc-next.has-check .asc-next-text').first().click(); await pg.waitForTimeout(400);
    check('clicking the words doesn’t mark it done (v5.18)', (await count('.asc-next')) === before && !(await source()).actions.find((x) => x.text === what).done);
    await box.click(); await pg.waitForTimeout(600);
    check('checking it marks it done and takes it off, with Undo', (await count('.asc-next')) === before - 1 && (await text('.toast')).includes('set to Done') && (await count('.toast [data-shortcut="undo"]')) === 1 && (await source()).actions.find((x) => x.text === what).done);
    await pg.locator('.toast [data-shortcut="undo"]').click(); await pg.waitForTimeout(700);
    check('Undo brings it back', (await count('.asc-next')) === before && !(await source()).actions.find((x) => x.text === what).done);
    // v5.18: starred clients have no row buttons, and "+N more" shows the rest of the flags
    check('starred client rows have no Preview, Call or In Person buttons', (await count('[aria-label="Starred clients"] .row-acts')) === 0);
    const row = pg.locator('[aria-label="Starred clients"] .tr.is-row', { has: pg.locator('.asc-flag-chips .is-more') }).first();
    if (await row.count()) {
      const n = await row.locator('.asc-flag-chips li:not(.is-more)').count();
      await row.hover(); await row.locator('.asc-flag-chips .is-more button').click(); await pg.waitForTimeout(150);
      check('hovering doesn’t hide the flags, and +N more shows the rest', (await row.locator('.asc-flag-chips').evaluate((e) => getComputedStyle(e).visibility)) === 'visible' && (await row.locator('.asc-flag-chips li:not(.is-more)').count()) > n && (await row.locator('.asc-flag-chips .is-more button').getAttribute('aria-expanded')) === 'true');
    }
    check('Home’s list is Your Action Items', (await text('#asc-next-h')).startsWith('Your Action Items') && (await pg.locator('.asc-next-toggle').count() === 0 || /Action Items$|Show Fewer/.test(await text('.asc-next-toggle'))));
    // Contact Content
    await pg.keyboard.press('Alt+KeyN'); await pg.waitForURL(/\/intake$/); await pg.waitForSelector('.asc-safety');
    check('the step is called Contact Content', (await pg.locator('h2.sr-only', { hasText: 'Contact Content' }).count()) === 1 && (await pg.locator('.asc-step').first().innerText()).includes('Contact Content'));
    check('no crisis numbers line in the Safety banner', (await count('.asc-safety-lines')) === 0 && !(await text('.asc-safety')).includes('988'));
    check('Quality of Life Assessment and Needs headings, under the Client Needs column', (await text('#h-screen')).includes('Quality of Life Assessment') && (await text('#h-needs')) === 'Needs' && (await text('#x3-h-center')) === 'Client Needs');
  });

  await part('Three-column trial: a client with history on the contact', async () => {
    await pg.setViewportSize({ width: 1366, height: 768 });
    const db = await source();
    const k = (db.contacts || []).find((x) => x.clientId && x.status !== 'closed' && (db.caseNotes || db.notes || []).length !== 0) || (db.contacts || []).find((x) => x.clientId);
    await go('#asc/contact/' + k.id + '/intake'); await pg.waitForSelector('.x3-side .panel'); await pg.waitForTimeout(600);
    const fit = await pg.evaluate(() => { const s = document.querySelector('.x3-side'), p = s.querySelector('.panel'); return [s.clientWidth, s.scrollWidth, Math.round(p.getBoundingClientRect().width)]; });
    check('the notes column doesn’t scroll sideways with a client’s notes in it', fit[1] <= fit[0] && fit[2] <= fit[0], JSON.stringify(fit));
    check('long note previews are cut short with an ellipsis', await pg.evaluate(() => [...document.querySelectorAll('.x3-side .note-clamp span')].every((e) => e.getBoundingClientRect().right <= document.querySelector('.x3-side').getBoundingClientRect().right)));
    const main = await pg.evaluate(() => document.querySelector('main').getBoundingClientRect().top);
    await pg.mouse.move(700, 500); await pg.mouse.wheel(0, 700); await pg.waitForTimeout(400);
    check('the step bar pins flush under the header, with no gap above it', Math.abs((await pg.evaluate(() => document.querySelector('.x3-bar').getBoundingClientRect().top)) - main) <= 1);
  });

  await part('v5.14.2: the anonymous box explains itself behind an info button', async () => {
    await pg.setViewportSize({ width: 1366, height: 768 });
    await go('#home'); await pg.getByRole('button', { name: 'New Contact' }).first().click(); await pg.waitForSelector('.asc-stay');
    check('no explanation line in the box', (await pg.locator('.asc-stay > .asc-hint').count()) === 0 && (await text('.asc-stay')).includes('Or stay anonymous'));
    await pg.click('.asc-stay .infotip-btn');
    check('the info button shows it', await pg.locator('.asc-stay .infotip-pop').isVisible() && (await text('.asc-stay .infotip-pop')).includes('The Event ID is their reference'));
    await pg.mouse.click(5, 400); await pg.waitForTimeout(100);
    check('a click elsewhere hides it', await pg.locator('.asc-stay .infotip-pop').isHidden());
  });

  await part('v5.15: column headings, client choices, layout', async () => {
    await pg.setViewportSize({ width: 1366, height: 768 });
    await go('#home'); await pg.getByRole('button', { name: 'New Contact' }).first().click(); await pg.waitForSelector('.x3');
    check('a heading for each column', (await text('#x3-h-left')) === 'Client Information' && (await text('#x3-h-center')) === 'Client Needs' && (await text('#x3-h-side')) === 'Notes & Actions'
      && (await pg.evaluate(() => ['x3-h-left', 'x3-h-center', 'x3-h-side'].every((id) => document.getElementById(id).tagName === 'H2'))));
    check('the notes column’s sections sit under it as h3s', await pg.evaluate(() => [...document.querySelectorAll('.x3-side .panel-title')].every((h) => h.tagName === 'H3')));
    check('How they found us is last in the left column', await pg.evaluate(() => { const l = [...document.querySelectorAll('.x3-left > .asc-section')]; return l[l.length - 1].getAttribute('aria-labelledby') === 'h-found' && !document.querySelector('.x3-center [aria-labelledby="h-found"]'); }));
    check('coverage is the last Quality of Life question, not its own section', (await count('.x3-center .asc-screen #q-cov')) === 1 && (await count('#h-cov')) === 0);
    const al = await pg.evaluate(() => { const a = document.querySelector('.asc-safety').getBoundingClientRect(), h = document.getElementById('x3-h-side').getBoundingClientRect(); return [Math.round(a.top), Math.round(h.top), Math.round(a.bottom), Math.round(h.bottom)]; });
    check('the Notes & Actions heading lines up with the Safety line', Math.abs(al[0] - al[1]) <= 1 && Math.abs(al[2] - al[3]) <= 2, JSON.stringify(al));
    await pg.fill('#i-first', 'Jayden'); await pg.fill('#i-last', 'Ruiz'); await pg.click('#i-search'); await pg.waitForSelector('.asc-result-group');
    const more = pg.locator('div.asc-find-more');
    check('with matches, Save Name Only and Register New Client are still there', (await more.getByRole('button', { name: 'Save Name Only', exact: true }).count()) === 1 && (await more.getByRole('button', { name: 'Register New Client', exact: true }).count()) === 1);
    await more.getByRole('button', { name: 'Save Name Only', exact: true }).click(); await pg.waitForTimeout(300);
    const kid = pg.url().split('/').slice(-2)[0];
    check('and Save Name Only works from there', (await contactOf(kid)).identity === 'unverified' && (await contactOf(kid)).unverifiedName === 'Jayden Ruiz');
  });

  await part('v5.16: cancel a contact, and Urgent Routing asks for the Call Log ID', async () => {
    await pg.setViewportSize({ width: 1366, height: 768 });
    // Urgent Routing fills in a Call Log ID that's already on the contact
    await go('#asc');
    let id = await newCall();
    await pg.fill('#asc-logid', 'CL-81001'); await pg.waitForTimeout(700);
    await pg.locator('.topbar').getByRole('button', { name: 'Urgent Routing' }).click(); await pg.waitForSelector('.modal #u-logid');
    check('Urgent Routing shows the Call Log ID already entered', (await pg.inputValue('.modal #u-logid')) === 'CL-81001');
    await btn('Cancel', true).click(); await pg.waitForTimeout(200);
    // Cancel: Keep Working leaves it alone
    await pg.locator('.topbar').getByRole('button', { name: 'Cancel Contact' }).click(); await pg.waitForSelector('#asc-cancel-title');
    check('Cancel asks first, saying what goes', (await text('.modal')).includes('can’t be undone') && (await text('.modal')).includes('Call Dropped'));
    await btn('Keep Working', true).click(); await pg.waitForTimeout(200);
    check('Keep Working keeps the contact', !!(await contactOf(id)) && (await count('#asc-cancel-title')) === 0);
    // Cancel Contact keeps it as a cancelled record (v5.17) and goes home
    await pg.locator('.topbar').getByRole('button', { name: 'Cancel Contact' }).click(); await pg.waitForSelector('#asc-cancel-title');
    await pg.locator('.modal').getByRole('button', { name: 'Cancel Contact', exact: true }).click();
    await pg.waitForFunction(() => !/#asc\/contact\//.test(location.hash));
    const gone = ((await source()).cancelled || []).find((x) => x.id === id);
    check('Cancel Contact takes it out of the working lists and leaves it', !(await contactOf(id)) && !/#asc\/contact\//.test(pg.url()));
    check('and keeps it as a cancelled record, logged', !!gone && gone.status === 'cancelled' && !!gone.cancelled.at && gone.log.some((l) => l.text === 'Cancelled the contact'));
    await go('#asc/all'); await pg.waitForSelector('#asc-status');
    await pg.selectOption('#asc-status', 'cancelled'); await pg.waitForTimeout(300);
    check('the Contacts list shows it as Cancelled', (await text('.table[aria-label="ASC contacts"]')).includes(gone.ref) && (await text('.table[aria-label="ASC contacts"]')).includes('Cancelled'));
    await pg.selectOption('#asc-status', ''); await pg.waitForTimeout(200);
    await go('#asc/contact/' + id + '/wrap-up'); await pg.waitForSelector('.asc-closed');
    check('opened, it’s read-only and says it was cancelled', (await text('.asc-closed')).includes('Contact cancelled') && (await pg.locator('.topbar').getByRole('button', { name: 'Cancel Contact' }).count()) === 0);
    // With a client: consent given on the cancelled contact is undone
    await go('#asc');
    id = await newCall();
    await pg.fill('#i-first', 'Jayden'); await pg.fill('#i-last', 'Ruiz'); await pg.click('#i-search');
    await pg.waitForSelector('.asc-result-group');
    await btn('Select Jayden Ruiz', true).click(); await pg.waitForTimeout(500);
    if (await count('#h-confirm')) { await btn('Yes, It’s Them', true).click(); await pg.waitForTimeout(600); }
    await until(async () => !!(await contactOf(id)).clientId);
    const cid = (await contactOf(id)).clientId;
    if (!(await pg.isChecked('#asc-consent').catch(() => true))) { await pg.check('#asc-consent'); await pg.waitForTimeout(700); }
    const before = (await source()).clients.find((c) => c.id === cid).ascConsent;
    await pg.locator('.topbar').getByRole('button', { name: 'Cancel Contact' }).click(); await pg.waitForSelector('#asc-cancel-title');
    check('for a client, it says what stays on their record', (await text('.modal')).includes('Kept'));
    await pg.locator('.modal').getByRole('button', { name: 'Cancel Contact', exact: true }).click();
    await pg.waitForFunction(() => !/#asc\/contact\//.test(location.hash));
    const after = (await source()).clients.find((c) => c.id === cid).ascConsent;
    check('consent given on it is undone', !before || before.contactId !== id || !after || after.contactId !== id);
    check('a closed contact has no Cancel button', await (async () => { const db = await source(); const kc = db.contacts.find((x) => x.status === 'closed'); await go('#asc/contact/' + kc.id + '/wrap-up'); await pg.waitForSelector('.asc-closed, .asc-locked, .x3'); return (await pg.locator('.topbar').getByRole('button', { name: 'Cancel Contact' }).count()) === 0; })());
  });

  await part('v5.18: Undo in the toast for every choice on a contact', async () => {
    await pg.setViewportSize({ width: 1366, height: 768 });
    await go('#asc');
    const id = await newCall();
    await opt('h-caller', 'Parent or guardian').click(); await pg.waitForTimeout(300);
    check('choosing an answer shows what changed, with Undo', (await text('.toast')).includes('Caller: Parent or guardian') && (await count('.toast [data-shortcut="undo"]')) === 1);
    await pg.locator('.toast [data-shortcut="undo"]').click(); await pg.waitForTimeout(700);
    check('Undo puts it back', !(await contactOf(id)).intake.caller && (await count('[aria-labelledby="h-caller"] [aria-pressed="true"]')) === 0);
    await pg.locator('[aria-labelledby="q-food"]').getByRole('button', { name: 'Yes', exact: true }).click(); await pg.waitForTimeout(500);
    const k1 = await contactOf(id);
    await pg.locator('.toast [data-shortcut="undo"]').click(); await pg.waitForTimeout(700);
    const k2 = await contactOf(id);
    check('a screening answer can be undone from the toast too', k1.screening.food === 'Yes' && !k2.screening.food);
    await pg.fill('#asc-story', 'Typing here'); await pg.waitForTimeout(900);
    check('typing doesn’t pop a toast', !(await pg.locator('.toast').isVisible().catch(() => false)) || !(await text('.toast')).includes('Call notes'));
  });

  await part('v5.19: Preview on starred rows, and taking the wrong client off a contact', async () => {
    await pg.setViewportSize({ width: 1366, height: 900 });
    await go('#home'); await pg.waitForSelector('[aria-label="Starred clients"] .tr.is-row');
    const star = pg.locator('[aria-label="Starred clients"] .tr.is-row').first();
    check('each starred row has a Preview button, always showing', (await star.getByRole('button', { name: /^Preview/ }).isVisible()) && (await count('[aria-label="Starred clients"] .row-acts')) === 0);
    await star.getByRole('button', { name: /^Preview/ }).click(); await pg.waitForSelector('.modal .peek');
    check('Preview shows a client’s status, what’s open and recent contacts, beside the list', (await text('.modal')).includes('ASC status') && (await text('.modal')).includes('Still open') && (await count('.modal a:has-text("Open Profile")')) === 1);
    await pg.keyboard.press('Escape'); await pg.waitForSelector('.modal', { state: 'detached' });
    await go('#starred-clients'); await pg.waitForSelector('[aria-label="Starred clients"] .tr.is-row');
    check('the Starred Clients page has it too', await pg.locator('[aria-label="Starred clients"] .tr.is-row').first().getByRole('button', { name: /^Preview/ }).isVisible());
    // Take the wrong client off
    await go('#asc');
    const id = await newCall();
    await btn('Add New Case Note', true).click(); await pg.fill('#k-note-draft', 'Before we knew who it was.');
    await pg.locator('.composer').getByRole('button', { name: 'Save', exact: true }).click(); await pg.waitForTimeout(600);
    await pg.fill('#i-first', 'Jayden'); await pg.fill('#i-last', 'Ruiz'); await pg.click('#i-search'); await pg.waitForSelector('.asc-result-group');
    await btn('Select Jayden Ruiz', true).click(); await pg.waitForTimeout(500);
    if (await count('#h-confirm')) { await btn('Yes, It’s Them', true).click(); await pg.waitForTimeout(600); }
    await until(async () => !!(await contactOf(id)).clientId);
    const cid = (await contactOf(id)).clientId;
    const noteId = (await source()).notes.find((n) => n.clientId === cid && n.text === 'Before we knew who it was.');
    check('finding them moved the contact’s note to their record', !!noteId);
    await btn('Wrong Person?', true).click(); await pg.waitForTimeout(150);
    check('Wrong Person? asks first, saying what changes', (await text('.asc-unlink')).includes('Take Jayden Ruiz off this contact?') && (await pg.evaluate(() => document.activeElement.id)) === 'asc-unlink-go');
    await btn('Keep Them', true).click();
    check('Keep Them leaves them on', (await contactOf(id)).clientId === cid && (await count('.asc-unlink')) === 0);
    await btn('Wrong Person?', true).click(); await btn('Take Them Off', true).click(); await pg.waitForTimeout(800);
    let k = await contactOf(id); let db = await source();
    check('Take Them Off takes them off the contact', !k.clientId && !k.identity && (await count('#i-first')) === 1 && (await text('.toast')).includes('taken off this contact'));
    check('the contact’s note comes back to it, off their record', k.notes.some((n) => n.text === 'Before we knew who it was.') && !db.notes.some((n) => n.clientId === cid && n.text === 'Before we knew who it was.'));
    check('the log says so', k.log.some((l) => l.text === 'Took Jayden Ruiz off the contact'));
    await pg.locator('.toast [data-shortcut="undo"]').click(); await pg.waitForTimeout(900);
    check('Undo puts them back', (await contactOf(id)).clientId === cid);
    await btn('Wrong Person?', true).click(); await btn('Take Them Off', true).click(); await pg.waitForTimeout(800);
    // and add another
    await pg.fill('#i-first', 'Rosa'); await pg.fill('#i-last', 'Graham'); await pg.click('#i-search'); await pg.waitForSelector('.asc-result-group');
    await btn('Select Rosa Graham', true).click(); await pg.waitForTimeout(500);
    if (await count('#h-confirm')) { await btn('Yes, It’s Them', true).click(); await pg.waitForTimeout(600); }
    await until(async () => !!(await contactOf(id)).clientId);
    k = await contactOf(id);
    check('and another client can be added', k.clientId && k.clientId !== cid);
  });

  await part('Accessibility', async () => {
    const bad = [];
    // Extra states to audit: the address dialog with a row open, the history with a card open, and its table.
    const states = {
      '#client/c1/overview dialog': async () => { await go('#client/c1/overview'); await btn('View Address Details').click(); await pg.locator('.modal .addr-toggle').nth(1).click(); },
      '#client/c1/address-history': async () => { await go('#client/c1/address-history'); await btn('Timeline').click(); await pg.locator('.addr-card .addr-toggle').first().click(); await pg.locator('.select-btn').click(); },
      '#client/c1/address-history table': async () => { await go('#client/c1/address-history'); await pg.keyboard.press('Escape'); await btn('Table').click(); await pg.locator('.addr-row').first().click(); },
      'ASC intake': async () => { await go('#asc'); await newCall(); await opt('h-caller', 'Provider for their client').click(); await pg.click('#i-search'); await pg.fill('#i-last', 'Nobodyhere'); await pg.click('#i-search'); await pg.waitForSelector('.asc-nomatch'); await btn('Show Demographics', true).click(); },
      'ASC new client': async () => { await btn('Register New Client', true).click(); await btn('Register', true).click(); },
      'ASC anonymous': async () => { await btn('Back to Search', true).click(); await btn('Stay Anonymous', true).click(); await opt('q-mh', 'Yes').click(); await opt('h-age', 'Adult, 26–59').click(); },
      'ASC help given': async () => { await addIx('MATP'); await pg.locator('.asc-help').first().getByRole('button', { name: 'Add Reminder' }).click(); await pg.click('#help-add-0'); },
      'ASC provider search': async () => { await pg.locator('.asc-help').first().getByRole('button', { name: 'Find a Provider' }).click(); await pg.waitForSelector('.asc-pr-list'); await pg.fill('#pr-area', '15132'); },
      'ASC wrap up': async () => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(100); await pg.getByRole('link', { name: /Wrap Up/ }).click(); await pg.waitForSelector('.asc-foot .asc-gaps'); },
      'ASC call dropped dialog': async () => { await btn('Call Dropped', true).click(); await pg.waitForSelector('#d-logid'); await btn('Close as Abandoned', true).click(); },
      'ASC urgent dialog': async () => { await pg.keyboard.press('Escape'); await btn('Urgent Routing', true).click(); await pg.waitForSelector('.asc-dest'); },
      'ASC history dialog': async () => { await pg.keyboard.press('Escape'); await openHistory(); await pg.waitForSelector('.modal'); },
      '#client/c3/asc': async () => { await pg.keyboard.press('Escape'); await go('#client/c3/asc'); await pg.waitForSelector('.asc-history'); await btn('Set Inactive', true).click(); },
      'ASC summary': async () => { await pg.locator('.topbar').getByRole('button', { name: 'New Contact' }).click(); await pg.waitForSelector('#h-summary'); await opt('h-caller', 'Other family').click(); },
      'ASC next up': async () => { await go('#asc/next'); await pg.waitForSelector('.asc-next'); },
      'ASC call dialog': async () => { await go('#client/c65/asc'); await pg.getByRole('button', { name: /^Outreach Call/ }).first().click(); await btn('No Answer: Log Attempt', true).click(); await btn('Log Attempt', true).click(); },
      'ASC provider directory': async () => { await pg.keyboard.press('Escape'); await go('#home'); await pg.selectOption('#switch-user', 'u4'); await pg.waitForSelector('.side-user:has-text("Priya")'); await go('#asc/directory'); await pg.waitForSelector('[aria-label="Providers"]'); },
      'ASC provider editor': async () => { await go('#asc/directory/resolve'); await pg.waitForSelector('#dp-name'); await pg.fill('#dp-ph-intake', '412-555-0123'); await btn('Save Changes', true).click(); await pg.waitForTimeout(600); await btn('Show Changes', true).first().click(); },
      'ASC new provider': async () => { await go('#asc/directory/new'); await pg.waitForSelector('#dp-name'); await btn('Add Provider', true).click(); await go('#home'); await pg.selectOption('#switch-user', 'u1'); await pg.waitForSelector('.side-user:has-text("Logan")'); await go('#asc/directory/new'); }
    };
    for (const h of ['#home', '#my-action-items', '#my-case-notes', '#starred-clients', '#client/c1/overview', '#client/c1/services', '#client/c1/program-info', '#client/c1/providers', '#client/c1/case-notes', '#client/c1/service/s1', '#client/c1/provider/Mercy', '#asc', ...Object.keys(states)]) {
      if (process.env.DEBUG) console.log('  a11y state', h);
      if (states[h]) await states[h](); else await go(h);
      await pg.waitForTimeout(150);
      const r = await pg.evaluate(() => {
        const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const bg = (el) => { while (el) { const c = getComputedStyle(el).backgroundColor; const a = c.match(/[\d.]+/g); if (a && (a.length < 4 || +a[3] > 0.5)) return c; el = el.parentElement; } return 'rgb(255,255,255)'; };
        const out = [];
        document.querySelectorAll('#app *').forEach((el) => {
          if (!el.offsetParent || el.closest('[disabled],.is-done,.edited')) return;
          const t = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
          if (!t) return;
          const cs = getComputedStyle(el);
          const L1 = lum(cs.color), L2 = lum(bg(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
          const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
          if (ratio < (big ? 3 : 4.5)) out.push('contrast ' + ratio.toFixed(2) + ' ' + el.textContent.trim().slice(0, 30));
        });
        document.querySelectorAll('button, a[href], input, select, textarea').forEach((e) => {
          if (!e.offsetParent) return;
          const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)).filter((x) => x && x.textContent.trim()).length;
          const named = e.getAttribute('aria-label') || by || e.textContent.trim() || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label');
          if (!named) out.push('unlabeled ' + e.outerHTML.slice(0, 60));
          const r = e.getBoundingClientRect();
          const exempt = e.type === 'checkbox' || (e.type === 'radio' && e.closest('label.check-row')) || e.classList.contains('tag') || e.classList.contains('src-tag') || e.closest('.tip-box');
          if (!exempt && (r.width < 24 || r.height < 24)) out.push('small target ' + (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 30) + ` ${Math.round(r.width)}x${Math.round(r.height)}`);
        });
        return out;
      });
      r.forEach((x) => bad.push(h + ' ' + x));
    }
    check('contrast, names and target sizes', bad.length === 0, bad.slice(0, 6));
    await go('#client/c1/address-history');
    await btn('Timeline').click();
    await pg.locator('.addr-card .addr-toggle').first().focus();
    await pg.keyboard.press('Enter');
    check('keyboard opens an address card', (await pg.locator('.addr-card .addr-toggle').first().getAttribute('aria-expanded')) === 'true');
    await pg.keyboard.press('Enter');
    check('and closes it', (await count('.addr-body')) === 0);
    await pg.locator('.addr-card .src-tag').first().focus();
    check('tag tooltips open on keyboard focus', await pg.locator('.addr-card .src-tip').first().locator('.tip-box').isVisible());
    // ASC by keyboard alone
    await go('#asc');
    await pg.locator('.page-tools').getByRole('button', { name: 'New Contact' }).focus(); await pg.keyboard.press('Enter');
    await pg.waitForSelector('.asc-safety');
    await opt('q-safety', 'No').focus(); await pg.keyboard.press('Space');
    check('answers toggle with the keyboard', (await opt('q-safety', 'No').getAttribute('aria-pressed')) === 'true');
    await btn('Urgent Routing', true).focus(); await pg.keyboard.press('Enter');
    await pg.waitForSelector('.modal');
    check('the dialog takes focus', await pg.evaluate(() => !!document.activeElement.closest('.modal')));
    for (let i = 0; i < 12; i++) await pg.keyboard.press('Tab');
    check('and keeps it', await pg.evaluate(() => !!document.activeElement.closest('.modal')));
    await pg.keyboard.press('Escape');
    check('Escape closes it and focus goes back', (await count('.modal')) === 0 && (await pg.evaluate(() => document.activeElement.textContent)).includes('Urgent Routing'));
    await btn('Call Dropped', true).focus(); await pg.keyboard.press('Enter');
    await pg.waitForSelector('#asc-dropped-title');
    await btn('Keep Going', true).click(); await pg.waitForTimeout(80);
    check('Keep Going closes Call Dropped and focus goes back', (await count('.modal')) === 0 && (await pg.evaluate(() => document.activeElement.textContent)).includes('Call Dropped'));
  });

  await part('Phone width', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    await m.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    const mp = await m.newPage();
    const wide = [];
    for (const h of ['#home', '#my-action-items', '#my-case-notes', '#starred-clients', '#client/c1/overview', '#client/c1/services', '#client/c1/case-notes', '#client/c12/program-info', '#client/c1/address-history', '#asc', '#asc/next', '#client/c3/asc', '#asc/contact/' + kid + '/intake', '#asc/contact/' + kid + '/wrap-up']) {
      await mp.goto(BASE + h); await mp.waitForSelector('#main'); await mp.waitForTimeout(150);
      const w = await mp.evaluate(() => document.documentElement.scrollWidth);
      if (w > 390) wide.push(h + ' ' + w);
    }
    check('no sideways scrolling at 390px', wide.length === 0, wide);
    await mp.goto(BASE + '#client/c1/overview'); await mp.waitForSelector('#main');
    await mp.getByRole('button', { name: 'View Address Details' }).click();
    await mp.locator('.modal .addr-toggle').first().click();
    check('address dialog fits at 390px', await mp.evaluate(() => document.querySelector('.modal').scrollWidth <= document.querySelector('.modal').clientWidth + 1 && document.documentElement.scrollWidth <= 390));
    await mp.goto(BASE + '#client/c1/address-history'); await mp.waitForSelector('.addr-history');
    await mp.getByRole('button', { name: 'Table' }).click();
    check('address table scrolls inside its box at 390px', await mp.evaluate(() => document.documentElement.scrollWidth <= 390));
    await mp.getByRole('button', { name: 'Timeline' }).click();
    await m.close();
  });

  section = 'Console';
  check('no errors in the browser console', errors.length === 0, errors.slice(0, 4));
  await browser.close();
}

const server = await startServer();
try {
  for (const mode of ['local', 'api']) if (!only || only === mode) await run(mode);
} finally { server.kill(); }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
