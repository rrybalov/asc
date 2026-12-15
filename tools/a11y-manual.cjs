// Keyboard, dialog, folding, screen reader snapshot, text spacing and toast timing checks. Run with a local server on 8811.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const log = (k, v) => console.log(k.padEnd(58), v);
  await p.goto('http://localhost:8811/#home'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
  const active = () => p.evaluate(() => { const a = document.activeElement; return a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + ' "' + (a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50) + '"'; });
  // 1. Skip link first
  await p.keyboard.press('Tab'); log('first Tab lands on', await active());
  // 2. Preview by keyboard, focus trap and return
  await p.goto('http://localhost:8811/#asc/all'); await p.waitForTimeout(800);
  await p.locator('.table[aria-label="ASC contacts"] .tr.is-row').first().getByRole('button', { name: /^Preview/ }).focus();
  log('row action focused, visible?', await p.locator('.table[aria-label="ASC contacts"] .tr.is-row .row-acts').first().evaluate((e) => getComputedStyle(e).opacity));
  await p.keyboard.press('Enter'); await p.waitForSelector('.modal .peek'); await p.waitForTimeout(200);
  log('dialog opens with focus on', await active());
  const seen = new Set(); for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); seen.add(await p.evaluate(() => !!document.activeElement.closest('[role=dialog]'))); }
  log('Tab stays inside the dialog', [...seen].join(','));
  log('dialog role/label', await p.evaluate(() => { const d = document.querySelector('[role=dialog]'); return d.getAttribute('aria-modal') + ' / ' + document.getElementById(d.getAttribute('aria-labelledby')).textContent; }));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  log('Escape returns focus to', await active());
  // 3. Folding needs by keyboard
  await p.goto('http://localhost:8811/#home'); await p.keyboard.press('Alt+KeyN'); await p.waitForURL(/intake$/); await p.waitForTimeout(800);
  await p.locator('.asc-add-needs .opt.is-add').first().click(); await p.waitForTimeout(300);
  await p.click('#help-add-0'); await p.waitForTimeout(200);
  const id = await p.locator('.asc-help.is-draft input[id$="-what"]').last().getAttribute('id');
  await p.fill('#' + id, 'Gave the 211 number'); await p.waitForTimeout(300);
  await p.locator('[aria-labelledby="' + id.replace('-what', '-time') + '"]').getByRole('button', { name: 'Under 15 min' }).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  await p.locator('.asc-need-outcome select').first().focus(); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(300);
  log('outcome chosen by keyboard, still open while focused', await p.locator('.asc-need-card.is-folded').count());
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(80); }
  log('after Tab out of the card: folded / focus', (await p.locator('.asc-need-card.is-folded').count()) + ' / ' + await active());
  await p.locator('.asc-fold-edit').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  log('Edit by keyboard opens it, focus on', await active());
  // 4. What a screen reader is given (aria snapshot) for Home's top
  await p.goto('http://localhost:8811/#home'); await p.waitForTimeout(900);
  const snap = await p.locator('#main').ariaSnapshot();
  console.log('\n--- aria snapshot, Home (first 45 lines) ---\n' + snap.split('\n').slice(0, 45).join('\n'));
  // 5. Text spacing (1.4.12): nothing clipped
  await p.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important; } p { margin-bottom: 2em !important; }' });
  await p.waitForTimeout(300);
  log('\ntext spacing: clipped elements on Home', await p.evaluate(() => [...document.querySelectorAll('#main *')].filter((e) => { const cs = getComputedStyle(e); return (cs.overflow === 'hidden' || cs.overflowY === 'hidden') && e.scrollHeight > e.clientHeight + 2 && e.textContent.trim(); }).map((e) => e.className).slice(0, 8).join(' | ') || 'none'));
  // 6. Toast holds while hovered, Undo by Alt+Z
  await p.goto('http://localhost:8811/#home'); await p.waitForTimeout(800);
  await p.click('text=Reset sample data'); await p.waitForSelector('.toast');
  await p.hover('.toast'); await p.waitForTimeout(11000);
  log('toast still shown after 11s while hovered', await p.locator('.toast').count());
  await p.mouse.move(0, 0); await p.keyboard.press('Alt+KeyZ'); await p.waitForTimeout(600);
  log('Alt+Z pressed Undo', await p.locator('.toast').innerText().catch(() => 'no toast'));
  await b.close();
})();
