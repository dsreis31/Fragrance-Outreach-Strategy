// Drives the real desk page in Chromium against the built script. Run: node test/desk.e2e.js [screenshot-dir]
const { chromium } = require('playwright'), assert = require('node:assert/strict'), { boot } = require('./mock');
(async () => {
  const a = boot(); a.run('setup'); a.set('Mailing address (footer)', 'PO Box 1, Boston, MA 02101'); a.set('Follower counts checked on', '2027-01-04');
  const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1180, height: 760 }, deviceScaleFactor: 2 }), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.exposeFunction('backend', (fn, args) => { try { return { ok: a.run(fn, ...args) }; } catch (e) { return { err: e.message }; } });
  await p.addInitScript(() => { const mk = (s, f) => new Proxy({}, { get: (_, k) => k === 'withSuccessHandler' ? h => mk(h, f) : k === 'withFailureHandler' ? h => mk(s, h) : (...args) => { window.backend(k, args).then(r => r.err ? f && f(new Error(r.err)) : s && s(r.ok)); } }); window.google = { script: { run: mk() } }; });
  await p.route('http://desk/', r => r.fulfill({ contentType: 'text/html', body: a.ctx.DESK_HTML })); await p.goto('http://desk/');
  const shot = n => process.argv[2] && p.screenshot({ path: `${process.argv[2]}/${n}.png` }), pick = async n => { await p.fill('#q', n); await p.locator('.row', { hasText: n }).first().click(); await p.waitForSelector('h1:text-is("' + n + '")'); };
  await p.waitForSelector('.row'); assert.match(await p.textContent('#mode'), /TEST MODE/); await shot('1-home');
  await pick('ARQUISTE'); assert.ok(await p.isVisible('#bConf')); await p.click('#bGen'); await p.waitForSelector('#chk .bad'); assert.match(await p.textContent('#chk'), /not confirmed/); await p.click('#bApp'); await p.waitForTimeout(200); assert.ok(await p.isDisabled('#bSend'));
  await p.click('#bConf'); await p.waitForSelector('.msg.ok'); await p.fill('#hook', 'MISFIT is set in Marseille in 1877. Edited by hand for this test.'); await p.click('#bGen'); await p.waitForFunction(() => document.querySelector('#body').value.includes('Edited by hand')); await shot('2-write');
  const s1 = await p.inputValue('#sub'); await p.click('#bSub'); await p.waitForFunction(s => document.querySelector('#sub').value !== s, s1); assert.ok((await p.inputValue('#body')).includes('Edited by hand'));
  await p.click('#bApp'); await p.waitForSelector('#bSend:not([disabled])'); await p.locator('#bSend').scrollIntoViewIfNeeded(); await shot('3-approved'); await p.type('#body', 'x'); assert.ok(await p.isDisabled('#bSend'), 'typing cancels approval');
  await p.click('#bApp'); await p.waitForSelector('#bSend:not([disabled])'); await p.click('#bSend'); await p.waitForSelector('text=your own inbox'); assert.equal(a.w.mail[0].to, a.w.me);
  a.set('TEST MODE', 'OFF'); await p.reload(); await p.waitForSelector('.row'); assert.match(await p.textContent('#mode'), /LIVE/); await pick('ARQUISTE'); await p.click('#bApp'); await p.waitForSelector('#bSend:not([disabled])'); await p.click('#bSend'); await p.waitForSelector('text=Next follow-up: 2027-01-14'); assert.equal(a.w.mail[1].to, 'press@arquiste.com'); await shot('4-sent');
  await p.selectOption('#oc', 'Interested'); await p.fill('#on', '<b>x</b>'); await p.click('#bOut'); await p.waitForSelector('text=Saved.'); assert.equal(await p.textContent('#yes'), '1'); assert.equal(await p.locator('#work p b').count(), 0, 'notes are escaped');
  await p.fill('#gp', 'Discovery set'); await p.selectOption('#gt', 'Sent after my PR request'); await p.click('#bGift'); await p.waitForSelector('text=Your disclosure');
  await pick('Goldfield & Banks'); await p.click('#bGen'); await p.waitForSelector('#bForm:visible'); assert.equal(await p.locator('#bSend').count(), 0); await pick('Zoologist'); assert.ok(await p.isVisible('text=Leave this one alone'));
  await p.fill('#q', ''); for (const f of ['due', 'research', 'waiting', 'replied', 'all', 'today']) await p.selectOption('#f', f);
  await p.click('#bAdd'); await p.fill('#csv', 'Brand,Country\nTest House,Peru\nArquiste,US\n'); await p.click('#bImp'); await p.waitForSelector('text=1 added'); await p.click('#bInbox'); await p.waitForSelector('text=Nothing new');
  await p.setViewportSize({ width: 420, height: 800 }); await pick('Commodity'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll on narrow screens');
  assert.deepEqual(errs, []); await br.close(); console.log('desk e2e: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
