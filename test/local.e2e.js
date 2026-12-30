// Opens the real dist/OpenDoor.html from disk, the way a double-click does, with nothing simulated but the clock and Gmail's page.
// Run: node test/local.e2e.js [screenshot-dir]
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opendoor-')), file = path.join(tmp, 'OpenDoor.html'); fs.copyFileSync(path.join(__dirname, '../dist/OpenDoor.html'), file);
  const errs = [], outside = []; let ctx, p, accept = true;
  const open = async (when, f = file) => {
    if (ctx) await ctx.close(); ctx = await chromium.launchPersistentContext(path.join(tmp, 'profile'), { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, acceptDownloads: true });
    await ctx.route(/^https?:/, r => { outside.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: 'ok' }); });
    p = ctx.pages()[0]; await p.clock.setFixedTime(new Date(when)); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('dialog', d => accept ? d.accept() : d.dismiss()); await p.goto(pathToFileURL(f).href); await p.waitForSelector('.row');
  };
  const shot = n => process.argv[2] && p.screenshot({ path: `${process.argv[2]}/${n}.png` }), pick = async n => { await p.fill('#q', n); await p.locator('.row', { hasText: n }).first().click(); await p.waitForSelector('h1:text-is("' + n + '")'); };
  const mail = async (sel = '#out a.btn') => { const [t] = await Promise.all([ctx.waitForEvent('page'), p.click(sel)]); await t.waitForURL(/mail\.google/); const u = new URL(t.url()); await t.close(); return Object.fromEntries(u.searchParams); };

  // First open: loads by itself, in test mode, with every brand.
  await open('2027-01-05T10:00:00'); assert.match(await p.textContent('#mode'), /TEST MODE/); await p.selectOption('#f', 'all'); assert.equal(await p.locator('.row').count(), 217); await p.selectOption('#f', 'today'); await shot('local-1-home');
  // One full test email before any settings are filled in.
  await pick('ARQUISTE'); await p.click('#bConf'); await p.waitForSelector('text=Contact confirmed'); await p.click('#bGen'); await p.waitForSelector('#ed:visible'); await p.click('#bApp'); await p.waitForSelector('text=Open the test in Gmail');
  let m = await mail(); assert.equal(m.to, undefined); assert.match(m.su, /^\[TEST, would go to press@arquiste\.com\]/);
  // Settings: bad values refused, good ones saved, going live asks first.
  await p.click('#bSet'); const set = (n, v) => p.locator(`[data-s="${n}"]`).evaluate((e, v) => { e.value = v; }, v); await p.waitForSelector('#bSave'); await shot('local-2-settings');
  await set('Daily limit (first emails + follow-ups)', '500'); await p.click('#bSave'); await p.waitForSelector("text=can't go above 20"); await set('Daily limit (first emails + follow-ups)', '10'); await set('Instagram followers', 'many'); await p.click('#bSave'); await p.waitForSelector('text=whole number');
  await set('Instagram followers', '4,010'); await set('Mailing address (footer)', 'PO Box 1, Boston, MA 02101'); await set('Follower counts checked on', '2027-01-04'); await set('TEST MODE', 'OFF'); accept = false; await p.click('#bSave'); await p.waitForTimeout(150); assert.match(await p.textContent('#mode'), /TEST/); accept = true; await p.click('#bSave'); await p.waitForSelector('text=Saved.'); assert.match(await p.textContent('#mode'), /LIVE/);
  // A real one, then close Chrome completely and come back nine days later.
  // The email written before Settings were filled in catches up by itself, even when it was saved by an older copy of this file.
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('opendoor.v1')), s = JSON.parse(d.sheets), c = s.Outbox[0].indexOf('Settings Used'); s.Outbox.forEach(r => r.splice(c, 1)); d.sheets = JSON.stringify(s); localStorage.setItem('opendoor.v1', JSON.stringify(d)); }); await p.reload(); await p.waitForSelector('.row');
  await pick('ARQUISTE'); await p.waitForSelector('#fresh'); assert.match(await p.inputValue('#body'), /4,010 followers[^]*PO Box 1, Boston, MA 02101$/); await p.click('#bApp'); await p.waitForSelector('text=Open this email in Gmail'); const body = await p.inputValue('#body'); m = await mail(); assert.equal(m.to, 'press@arquiste.com'); assert.equal(m.body, body); await shot('local-3-live'); await p.click('#bSent'); await p.waitForSelector('text=Next follow-up: 2027-01-14');
  const moved = path.join(tmp, 'elsewhere', 'OpenDoor (1).html'); fs.mkdirSync(path.dirname(moved)); fs.copyFileSync(file, moved);
  await open('2027-01-14T10:00:00', moved); assert.equal(await p.textContent('#contacted'), '1', 'data survives closing Chrome and a newer copy of the file'); assert.match(await p.textContent('#mode'), /LIVE/); assert.match(await p.locator('.row').first().textContent(), /ARQUISTE.*Follow-up due/);
  await pick('ARQUISTE'); await p.click('#bGen'); await p.waitForSelector('#ed:visible'); await p.check('#seen'); await p.click('#bApp'); await p.waitForSelector('text=Find my earlier email'); await p.click('#bSent'); await p.waitForSelector('text=Next follow-up: 2027-01-26');
  await p.selectOption('#oc', 'Interested'); await p.click('#bOut'); await p.waitForSelector('text=Saved.'); await p.fill('#gp', '=Discovery set'); await p.selectOption('#gt', 'Sent after my PR request'); await p.click('#bGift'); await p.waitForSelector('text=Your disclosure');
  await p.click('#bNum'); await p.waitForSelector("text=I've contacted 1 brand."); assert.match(await p.locator('tr', { hasText: 'Positive replies' }).first().textContent(), /1/); await shot('local-4-numbers');
  // Back up, wipe the browser's storage, restore.
  assert.match(await p.textContent('#bBack'), /\d+ new/); await p.click('#bBack'); await shot('local-5-backup'); let [dl] = await Promise.all([p.waitForEvent('download'), p.click('#bDown')]); const bak = path.join(tmp, 'bak.json'); await dl.saveAs(bak); assert.match(dl.suggestedFilename(), /^open-door-backup-2027-01-14\.json$/); await p.waitForFunction(() => document.querySelector('#bBack').textContent === 'Back up');
  [dl] = await Promise.all([p.waitForEvent('download'), p.click('#bCsv')]); await dl.saveAs(path.join(tmp, 'b.csv')); assert.match(fs.readFileSync(path.join(tmp, 'b.csv'), 'utf8'), /ARQUISTE/);
  const all = () => p.evaluate(() => { const o = JSON.parse(LOCAL.backup()).sheets; delete o.Dashboard; return JSON.stringify(o); }), was = await all();
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('.row'); assert.equal(await p.textContent('#contacted'), '0');
  fs.writeFileSync(path.join(tmp, 'junk.json'), '{"a":1}'); await p.click('#bBack'); await p.setInputFiles('#bfile', path.join(tmp, 'junk.json')); await p.waitForSelector("text=isn't a complete Open Door backup"); await p.setInputFiles('#bfile', bak); await p.waitForSelector('text=Restored.'); assert.equal(await all(), was); assert.equal(await p.textContent('#contacted'), '1');
  // Two tabs can't overwrite each other, a failed action saves nothing, damaged data is reported and left alone.
  const two = await ctx.newPage(); two.on('dialog', d => d.accept()); await two.clock.setFixedTime(new Date('2027-01-14T10:00:00')); await two.goto(pathToFileURL(file).href); await two.waitForSelector('.row'); const add = async (pg, n) => { await pg.click('#bAdd'); await pg.fill('#csv', 'Brand,Country\n' + n + ',Peru\n'); await pg.click('#bImp'); await pg.waitForSelector('text=1 added'); }; await add(two, 'House One'); await add(p, 'House Two'); await p.fill('#q', 'House'); await p.waitForSelector('.row:has-text("House One")'); await p.waitForSelector('.row:has-text("House Two")'); await two.close();
  const raw = () => p.evaluate(() => localStorage.getItem('opendoor.v1')), b4 = await raw(); assert.match(await p.evaluate(() => new Promise(r => google.script.run.withSuccessHandler(() => r('ok')).withFailureHandler(e => r(e.message)).deskGift('B001', { product: 'x', type: 'nope' }))), /Choose how you got it/); assert.equal(await raw(), b4);
  await p.evaluate(() => localStorage.setItem('opendoor.v1', '{broken')); await p.reload(); await p.waitForSelector("text=Your saved data can't be read"); assert.equal(await raw(), '{broken'); await p.click('#bBack'); await p.setInputFiles('#bfile', bak); await p.waitForSelector('text=Restored.'); assert.equal(await p.textContent('#contacted'), '1');
  assert.ok(outside.every(u => u.startsWith('https://mail.google.com/')), 'nothing leaves the page except Gmail links you click: ' + outside); assert.deepEqual(errs, []);
  await ctx.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log('local e2e: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
