// Run against a local server: python3 -m http.server 8811, then node tools/a11y-audit.cjs <folder for the report and screenshots>
// WCAG 2.2 AA audit for ASC: automated DOM checks across many states, keyboard focus checks, reflow and forced colors.
const { chromium } = require('playwright');
const BASE = 'http://localhost:8811/';
const out = process.argv[2];

const CHECK = () => {
  const issues = [];
  const add = (rule, el, detail) => issues.push({ rule, el: describe(el), detail: detail || '' });
  function describe(el) {
    if (!el) return '';
    const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : '') + (t ? ' "' + t + '"' : '');
  }
  const visible = (el) => !!(el.offsetParent || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden';
  // duplicate ids
  const seen = {};
  document.querySelectorAll('[id]').forEach((el) => { if (seen[el.id]) add('4.1.1 duplicate id', el, el.id); seen[el.id] = 1; });
  // broken references
  document.querySelectorAll('[aria-labelledby],[aria-describedby],[aria-controls],label[for]').forEach((el) => {
    ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for'].forEach((a) => {
      const v = el.getAttribute(a); if (!v) return;
      v.split(/\s+/).forEach((id) => { if (id && !document.getElementById(id)) add('1.3.1/4.1.2 broken ' + a, el, id); });
    });
  });
  // accessible names
  const nameOf = (el) => {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const lb = el.getAttribute('aria-labelledby');
    if (lb) return lb.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ');
    if (el.id) { const l = document.querySelector('label[for="' + el.id + '"]'); if (l) return l.textContent; }
    const wrap = el.closest('label'); if (wrap) return wrap.textContent;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return el.getAttribute('title') || '';
    return (el.textContent || '').trim() || el.getAttribute('title') || '';
  };
  document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=checkbox]').forEach((el) => {
    if (!visible(el) && el.tagName !== 'INPUT') return;
    if (!String(nameOf(el)).trim()) add('4.1.2 no accessible name', el);
  });
  // svgs that aren't hidden and have no name
  document.querySelectorAll('svg').forEach((s) => { if (s.getAttribute('aria-hidden') !== 'true' && !s.getAttribute('aria-label') && s.getAttribute('role') !== 'img') add('1.1.1 svg not hidden/named', s.parentElement); });
  // headings
  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible);
  const dialog = document.querySelector('[role=dialog]');
  const scope = dialog ? [...dialog.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible) : hs;
  if (!dialog && hs.filter((h) => h.tagName === 'H1').length !== 1) add('1.3.1 page should have one h1', document.body, hs.filter((h) => h.tagName === 'H1').length + ' h1');
  let prev = dialog ? 1 : 0;
  scope.forEach((h) => { const n = +h.tagName[1]; if (prev && n > prev + 1) add('1.3.1 heading level skipped', h, 'h' + prev + ' → h' + n); prev = n; });
  // landmarks
  if (!document.querySelector('main, [role=main]')) add('1.3.1 no main landmark', document.body);
  // targets (2.5.8: at least 24x24, or spaced)
  document.querySelectorAll('button, a[href], input[type=checkbox], input[type=radio], select, [role=button]').forEach((el) => {
    if (!visible(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width === 0) return;
    const inline = el.tagName === 'A' && el.closest('p, li, span.td, .asc-hint') && !el.className.includes('btn');
    if ((r.width < 24 || r.height < 24) && !inline) add('2.5.8 target under 24px', el, Math.round(r.width) + '×' + Math.round(r.height));
  });
  // contrast of text
  const lum = (c) => { const m = c.match(/[\d.]+/g); if (!m) return 1; const [r, g, b] = m.map(Number).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bg = (el) => { while (el) { const c = getComputedStyle(el).backgroundColor; const a = c.match(/[\d.]+/g); if (a && (a.length < 4 || +a[3] > 0.5)) return c; el = el.parentElement; } return 'rgb(255,255,255)'; };
  document.querySelectorAll('#app *').forEach((el) => {
    if (!visible(el) || el.closest('[disabled]')) return;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) return;
    const cs = getComputedStyle(el);
    if (+cs.opacity === 0) return;
    const L1 = lum(cs.color), L2 = lum(bg(el)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
    if (ratio < (big ? 3 : 4.5)) add('1.4.3 contrast ' + ratio.toFixed(2), el);
  });
  // non-text contrast of form control borders (1.4.11)
  document.querySelectorAll('input.input, select.select, textarea.input').forEach((el) => {
    if (!visible(el)) return;
    const cs = getComputedStyle(el);
    const L1 = lum(cs.borderTopColor), L2 = lum(bg(el.parentElement)); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const L3 = lum(cs.backgroundColor); const r2 = (Math.max(L3, L2) + 0.05) / (Math.min(L3, L2) + 0.05);
    if (ratio < 3 && r2 < 3) add('1.4.11 control boundary ' + ratio.toFixed(2), el);
  });
  // reflow
  if (document.scrollingElement.scrollWidth > innerWidth + 1) add('1.4.10 horizontal scroll', document.body, document.scrollingElement.scrollWidth + ' > ' + innerWidth);
  return issues;
};

// Tabs through the page and checks every focused element shows a visible change (2.4.7) and isn't hidden
// under a pinned bar (2.4.11).
const FOCUS = async (p, max = 60) => {
  const issues = [];
  await p.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
  for (let i = 0; i < max; i++) {
    await p.keyboard.press('Tab');
    const r = await p.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const shown = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
      const d = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ' "' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30) + '"';
      // obscured by a sticky or fixed element?
      const rect = el.getBoundingClientRect();
      let covered = false;
      if (rect.height) {
        const x = rect.left + Math.min(rect.width / 2, 20), y = rect.top + rect.height / 2;
        const top = document.elementFromPoint(Math.max(0, x), Math.max(0, Math.min(innerHeight - 1, y)));
        covered = !!top && !el.contains(top) && !top.contains(el) && !!top.closest('.asc-sticky, .toast-root, .topbar');
      }
      return { d, shown, covered, inDialog: !!el.closest('[role=dialog]') };
    });
    if (!r) continue;
    if (!r.shown) issues.push({ rule: '2.4.7 focus not visible', el: r.d });
    if (r.covered) issues.push({ rule: '2.4.11 focus obscured', el: r.d });
  }
  return issues;
};

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '#home'); await p.waitForTimeout(400);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
  const report = {};
  const audit = async (name, prep, focus = true) => {
    try { if (prep) await prep(); await p.waitForTimeout(500); } catch (e) { report[name] = [{ rule: 'SETUP FAILED', el: e.message.slice(0, 100) }]; return; }
    let issues = await p.evaluate(CHECK);
    if (focus) issues = issues.concat(await FOCUS(p));
    report[name] = issues;
  };
  const go = async (h) => { await p.goto(BASE + h); await p.waitForTimeout(700); };
  await audit('home (coordinator)', () => go('#home'));
  await audit('contacts all', () => go('#asc/all'));
  await audit('contacts pending close-out', () => go('#asc/closeouts'));
  await audit('action items', () => go('#my-action-items'));
  await audit('action items, everyone’s', async () => { await p.locator('.feed-scope').getByRole('button', { name: 'Everyone’s' }).click(); await p.waitForSelector('.feed-take'); });
  await audit('case notes', () => go('#my-case-notes'));
  await audit('starred', () => go('#starred-clients'));
  await audit('client asc tab', () => go('#client/c65/asc'));
  await audit('client overview', () => go('#client/c1/overview'));
  await audit('search dialog advanced', async () => { await go('#home'); await p.click('.page-tools .search-launch'); await p.waitForSelector('.modal'); await p.click('text=Advanced Search'); });
  await audit('shortcuts dialog', async () => { await p.keyboard.press('Escape'); await p.keyboard.press('Alt+Slash'); await p.waitForSelector('.kbd-list'); });
  await audit('peek client', async () => { await p.keyboard.press('Escape'); await go('#home'); const r = p.locator('[aria-label="Starred clients"] .tr.is-row').first(); await r.hover(); await r.getByRole('button', { name: /^Preview/ }).click(); await p.waitForSelector('.peek'); });
  await audit('peek contact', async () => { await p.keyboard.press('Escape'); await go('#asc/all'); const r = p.locator('.table[aria-label="ASC contacts"] .tr.is-row').first(); await r.hover(); await r.getByRole('button', { name: /^Preview/ }).click(); await p.waitForSelector('.peek'); });
  await audit('intake new call', async () => { await p.keyboard.press('Escape'); await go('#home'); await p.keyboard.press('Alt+KeyN'); await p.waitForURL(/intake$/); await p.waitForTimeout(800); });
  await audit('intake with needs and help', async () => {
    await p.locator('.asc-add-needs .opt.is-add').first().click(); await p.waitForTimeout(300);
    await p.click('#help-add-0'); await p.waitForTimeout(200);
    const id = await p.locator('.asc-help.is-draft input[id$="-what"]').last().getAttribute('id');
    await p.fill('#' + id, 'Gave the 211 number'); await p.waitForTimeout(300);
    await p.locator('#help-' + id.slice(3).replace('-what', '')).getByRole('button', { name: /^Change/ }).click().catch(() => {}); await p.waitForTimeout(200);
    await p.locator('.asc-need-outcome select').first().selectOption('Info given'); await p.waitForTimeout(300);
    await p.locator('.asc-add-needs .opt.is-add').first().click(); await p.waitForTimeout(400);
  });
  await audit('intake find them, more fields', async () => { await p.click('text=More Fields'); await p.fill('#i-last', 'Graham'); await p.click('#i-search'); await p.waitForTimeout(600); });
  await audit('intake demographics open', async () => { await p.click('text=Show Demographics').catch(() => {}); });
  await audit('intake in person', async () => { await p.locator('.client-head #asc-type').getByRole('button', { name: 'In-person' }).click(); await p.waitForSelector('#asc-site'); });
  await audit('wrap up', async () => { await p.locator('.client-head #asc-type').getByRole('button', { name: 'Phone' }).click(); await p.keyboard.press('Alt+Digit2'); await p.waitForSelector('#h-wneeds'); });
  await audit('wrap up time by service', async () => { await p.click('#asc-time-add'); await p.waitForTimeout(300); await p.locator('li.asc-time select[id$="-svc"]').first().selectOption('Benefit Assistance'); await p.waitForTimeout(300); await p.locator('li.asc-time [role="group"]').first().getByRole('button', { name: 'Under 15 min' }).click(); await p.waitForTimeout(300); });
  await audit('wrap up follow-up on', async () => { await p.click('#asc-fsched'); await p.waitForTimeout(300); });
  await audit('call dropped dialog', async () => { await p.click('text=Call Dropped'); await p.waitForSelector('.modal'); await p.click('text=Close as Abandoned'); });
  await audit('urgent dialog', async () => { await p.keyboard.press('Escape'); await p.click('text=Urgent Routing'); await p.waitForSelector('.modal'); });
  await audit('closed contact', async () => { await p.keyboard.press('Escape'); await p.click('.asc-foot .btn-primary'); await p.waitForSelector('.asc-closed'); });
  // supervisor
  await audit('home (supervisor)', async () => { await go('#home'); await p.selectOption('#switch-user', 'u4'); await p.waitForTimeout(800); });
  await audit('closeout review dialog', async () => { await p.locator('.asc-next.is-closeout').getByRole('button', { name: /^Review/ }).click(); await p.waitForSelector('.modal .opt'); });
  await audit('team', async () => { await p.keyboard.press('Escape'); await go('#asc/team'); });
  await audit('provider directory', () => go('#asc/directory'));
  await audit('provider editor', () => go('#asc/directory/resolve'));
  await p.selectOption('#switch-user', 'u1').catch(() => {});
  // reflow at 320px and the 200% zoom equivalent (640px)
  for (const w of [320, 640]) {
    await p.setViewportSize({ width: w, height: 800 });
    for (const h of ['#home', '#asc/all', '#my-action-items', '#client/c65/asc']) await audit('reflow ' + w + ' ' + h, () => go(h), false);
    await audit('reflow ' + w + ' intake', async () => { await go('#home'); await p.keyboard.press('Alt+KeyN'); await p.waitForURL(/intake$/); await p.waitForTimeout(800); }, false);
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  // forced colors: screenshots of selected states for review
  await p.emulateMedia({ forcedColors: 'active' });
  await go('#asc/all'); await p.screenshot({ path: out + '/fc-contacts.png' });
  await go('#home'); await p.screenshot({ path: out + '/fc-home.png' });
  await p.emulateMedia({ forcedColors: 'none' });
  // summarize
  const counts = {};
  Object.entries(report).forEach(([state, list]) => list.forEach((x) => { const k = x.rule.replace(/[\d.]+$/, '').replace(/ \d+\.\d+$/, ''); counts[k] = counts[k] || []; counts[k].push(state + ' :: ' + x.el + (x.detail ? ' [' + x.detail + ']' : '')); }));
  require('fs').writeFileSync(out + '/a11y-report.json', JSON.stringify({ report, errs }, null, 1));
  Object.entries(counts).forEach(([k, v]) => { console.log('\n## ' + k + ' (' + v.length + ')'); [...new Set(v)].slice(0, 12).forEach((x) => console.log('  ' + x)); });
  console.log('\npage errors:', errs);
  await b.close();
})();
