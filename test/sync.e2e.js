// The hosted version in two browsers at once (a laptop and a phone) against a stand-in for Claude's page storage.
// Like the real thing it has no pop-ups, no browser storage, slow writes, reordered keys and a stale first answer. Run: node test/sync.e2e.js [screenshot-dir]
const { chromium, devices } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), html = fs.readFileSync(path.join(__dirname, '../dist/OpenDoorSync.html'), 'utf8');
(async () => {
  const store = new Map(), pages = [], errs = [], files = [], writes = []; let failNext = 0, down = false;
  const shuffle = v => Array.isArray(v) ? v.map(shuffle) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffle(x)])) : v;
  const list = col => [...store].filter(([k]) => k.startsWith(col + '/')).map(([k, v]) => ({ id: k.slice(col.length + 1), data: shuffle(v) }));
  const push = async col => { for (const p of pages) await p.evaluate(([c, l]) => window.__push && window.__push(c, l), [col, list(col)]).catch(() => {}); };
  const br = await chromium.launch();
  const open = async (opts, when = '2027-01-05T10:00:00') => {
    const ctx = await br.newContext(opts), p = await ctx.newPage(); await p.clock.setFixedTime(new Date(when)); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('pop-up ' + d.message()); d.dismiss(); });
    await p.exposeFunction('__op', async (op, key, data) => {
      if (down) return { code: 'unavailable' }; if (op === 'get') return { ok: store.has(key) ? { data: shuffle(store.get(key)) } : {} }; if (op === 'list') return { ok: list(key) };
      if (failNext > 0) { failNext--; return { code: 'unavailable' }; } await new Promise(r => setTimeout(r, 15)); assert.ok(JSON.stringify(data || {}).length < 256 * 1024); writes.push(key); op === 'set' ? store.set(key, data) : store.delete(key); push(key.split('/')[0]); return { ok: 1 };
    });
    await p.exposeFunction('__save', f => { files.push(f); });
    await p.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); const subs = {}, seen = {};
      const snap = (l, fromCache) => ({ metadata: { fromCache, hasPendingWrites: false }, docs: l.map(d => ({ id: d.id, exists: true, data: () => Object.freeze(d.data) })) });
      window.__push = (c, l) => subs[c] && subs[c](snap(l, false)); const op = async (...a) => { const r = await __op(...a); if (r.code) throw { code: r.code, message: r.code }; return r.ok; };
      const db = { doc: path => ({ set: d => op('set', path, d), delete: () => op('delete', path), get: async () => { const r = await op('get', path); return { exists: !!r.data, data: () => r.data, metadata: { fromCache: false } }; } }),
        collection: c => ({ limit: () => ({ get: async () => snap(await op('list', c), false), onSnapshot: next => { subs[c] = next; setTimeout(() => next(snap([], true)), 5); const go = () => op('list', c).then(l => next(snap(l, false)), () => setTimeout(go, 200)); setTimeout(go, 60); return () => {}; } }) }) };
      window.claude = { use: async n => n === 'db' ? db : n === 'downloads' ? { save: f => __save(f) } : null };
    });
    await p.route('https://page/', r => r.fulfill({ contentType: 'text/html', body: html })); await p.goto('https://page/'); pages.push(p); return p;
  };
  const shot = (p, n) => process.argv[2] && p.screenshot({ path: `${process.argv[2]}/${n}.png` });
  const pick = async (p, n) => { await p.fill('#q', n); await p.locator('.row', { hasText: n }).first().click(); await p.waitForSelector('h1:text-is("' + n + '")'); };
  const laptop = await open({ viewport: { width: 1280, height: 800 } }), phone = await open({ ...devices['Pixel 7'] });
  await laptop.waitForSelector('.wall'); await phone.waitForSelector('.wall'); assert.equal(await phone.locator('.wall .door').count(), 217); assert.equal(writes.length, 0, 'opening the page saves nothing'); await shot(phone, 'sync-1-phone');

  // Settings on the laptop reach the phone without a reload.
  const set = async (p, o) => { await p.click('#bSet'); await p.waitForSelector('#bSave'); for (const [k, v] of Object.entries(o)) await p.locator(`[data-s="${k}"]`).evaluate((e, v) => { e.value = v; }, v); await p.click('#bSave'); if (o['TEST MODE'] === 'OFF') await p.click('#askYes'); await p.waitForSelector('text=Saved. Emails'); };
  await set(laptop, { 'Instagram followers': '4010', 'Mailing address (footer)': 'PO Box 1, Boston, MA 02101', 'Follower counts checked on': '2027-01-04', 'TEST MODE': 'OFF' }); await phone.waitForSelector('#mode:has-text("LIVE")');
  // Written and sent on the laptop, seen on the phone. One brand is one saved record.
  await pick(laptop, 'ARQUISTE'); await laptop.click('#bConf'); await laptop.waitForSelector('text=Contact confirmed'); await laptop.click('#bGen'); await laptop.waitForSelector('#ed:visible'); await laptop.click('#bApp'); await laptop.waitForSelector('#bSent'); assert.equal(await laptop.locator('#mailto').count(), 0);
  // The phone sees it's approved, and gets the phone buttons with the whole email.
  await pick(phone, 'ARQUISTE'); await phone.waitForSelector('#bSent'); const mt = await phone.getAttribute('#mailto', 'href'); assert.match(mt, /^mailto:press@arquiste\.com\?subject=/); assert.equal(new URL(mt).searchParams.get('body').replace(/\r\n/g, '\n'), await phone.inputValue('#body')); await phone.locator('#out').scrollIntoViewIfNeeded(); await shot(phone, 'sync-2-send');
  await laptop.click('#bSent'); await laptop.waitForSelector('text=Marked as sent'); await phone.waitForFunction(() => document.querySelector('#contacted').textContent === '1');
  assert.deepEqual([...store.keys()].filter(k => !k.startsWith('log/')).sort(), ['brands/' + JSON.parse(JSON.stringify([...store.values()].find(v => v.row).row))['Brand ID'], 'meta/settings']);
  // The phone still has the old page open. It can't send the same email twice.
  await phone.click('#bSent'); await phone.waitForSelector('text=Already marked as sent'); assert.equal([...store.values()].find(v => v.row).messages.length, 1);
  // Nothing runs off the side of a narrow phone, on any screen.
  await phone.setViewportSize({ width: 360, height: 740 }); const fits = async n => assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 360, n + ' is too wide');
  await pick(phone, 'ARQUISTE'); await fits('brand'); for (const b of ['bSet', 'bBack', 'bAdd', 'bNum', 'bInbox']) { await phone.click('#' + b); await phone.waitForTimeout(200); await fits(b); } await phone.setViewportSize(devices['Pixel 7'].viewport);
  // Reply logged on the phone, at the same moment the laptop works on another brand. Both survive.
  await pick(phone, 'ARQUISTE'); await phone.selectOption('#oc', 'Interested'); await pick(laptop, 'Commodity'); await Promise.all([phone.click('#bOut'), laptop.click('#bConf')]); await phone.waitForSelector('#note >> text=Saved.'); await laptop.waitForSelector('text=Contact confirmed'); await laptop.waitForFunction(() => document.querySelector('#yes').textContent === '1'); await shot(phone, 'sync-3-yes');
  assert.equal([...store.values()].filter(v => v.row).length, 2);
  // Typing is never wiped by the other device.
  await laptop.fill('#hook', 'Half a sentence'); await pick(phone, 'Commodity'); await phone.fill('#angle', 'From the phone'); await phone.click('#bGen'); await phone.waitForSelector('#ed:visible'); await laptop.waitForSelector('text=just updated on your other device'); assert.equal(await laptop.inputValue('#hook'), 'Half a sentence');
  // A hiccup is retried. No connection changes nothing and says so.
  failNext = 2; await pick(laptop, 'ARQUISTE'); await laptop.fill('#gp', '=Discovery set'); await laptop.selectOption('#gt', 'Sent after my PR request'); await laptop.click('#bGift'); await laptop.waitForSelector('text=Your disclosure', { timeout: 15000 });
  down = true; const was = JSON.stringify([...store]); await laptop.fill('#gp', 'Lost'); await laptop.selectOption('#gt', 'Affiliate'); await laptop.click('#bGift'); await laptop.waitForSelector("text=Nothing was changed: this page can't reach"); assert.equal(JSON.stringify([...store]), was); down = false;
  // A backup from the downloaded file moves in; ours comes back out complete.
  await laptop.click('#bBack'); await laptop.click('#bDown'); await laptop.waitForSelector('text=Check your Downloads'); const mine = JSON.parse(files[0].data); assert.match(files[0].filename, /^open-door-backup-2027-01-05\.json$/); assert.equal(mine.sheets.Brands.length, 218); assert.equal(mine.sheets.Outbox.length, 2); assert.equal(mine.sheets.Gifts.length, 2); assert.ok(mine.sheets.Log.length > 5);
  // Made by the real downloaded file (or an older copy of it: OLD=path).
  const solo = await br.newPage(); await solo.goto(require('url').pathToFileURL(process.env.OLD || path.join(__dirname, '../dist/OpenDoor.html')).href); await solo.waitForSelector('.row');
  const file = JSON.parse(await solo.evaluate(async () => { const go = (f, ...a) => new Promise((y, n) => google.script.run.withSuccessHandler(y).withFailureHandler(n)[f](...a)); const b = (await go('deskLoad')).brands.find(b => b.name === 'Imaginary Authors'); await go('deskConfirmContact', b.id, (await go('deskOpen', b.id)).route.to, 'https://x.com'); await go('deskImport', 'Brand,Country\nTest House,Peru\n'); return LOCAL.backup(); })); const n0 = writes.length;
  await laptop.setInputFiles('#bfile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) }); await laptop.click('#askYes'); await laptop.waitForSelector('text=Restored.', { timeout: 20000 }); await phone.waitForFunction(() => document.querySelector('#contacted').textContent === '0');
  assert.deepEqual([...store.values()].filter(v => v.row).map(v => v.row.Brand).sort(), ['ARQUISTE', 'Commodity', 'Imaginary Authors', 'Test House'], 'the backup\'s changed brands, plus the two touched before it, now reset'); assert.equal([...store.values()].filter(v => v.row).reduce((n, v) => n + v.messages.length + v.gifts.length, 0), 0); assert.ok(writes.length - n0 < 12); await phone.fill('#q', 'Test House'); await phone.waitForSelector('.row:has-text("Test House")');
  // And the backup we made restores exactly.
  await laptop.setInputFiles('#bfile', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(files[0].data) }); await laptop.click('#askYes'); await phone.waitForFunction(() => document.querySelector('#yes').textContent === '1', null, { timeout: 20000 }); await laptop.waitForSelector('text=Restored.');
  await laptop.click('#bDown'); await laptop.waitForSelector('text=Check your Downloads'); while (files.length < 2) await new Promise(r => setTimeout(r, 50)); const again = JSON.parse(files[1].data); for (const t of ['Brands', 'Outbox', 'Gifts', 'Settings']) assert.deepEqual(again.sheets[t], mine.sheets[t], t);
  // A device opened days later has everything.
  const later = await open({ viewport: { width: 1280, height: 800 } }, '2027-01-14T10:00:00'); await later.waitForSelector('.wall'); assert.equal(await later.textContent('#contacted'), '1'); assert.equal(await later.locator('.wall .open').count(), 1);
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on a phone'); assert.deepEqual(errs, []); await br.close(); console.log('sync e2e: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
