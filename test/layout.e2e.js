// Home and brand pages at every width from a small phone to a big monitor: no words under doors, no words under words, nothing off the side.
// Run: node test/layout.e2e.js [screenshot-dir]   (FILE=path checks another copy)
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), { pathToFileURL } = require('url');
const SIZES = [[320, 640], [360, 740], [412, 850], [600, 960], [744, 1133], [761, 900], [768, 1024], [820, 1180], [834, 1194], [900, 700], [960, 600], [1024, 768], [1024, 1366], [1100, 700], [1133, 744], [1180, 760], [1180, 820], [1215, 800], [1230, 800], [1280, 800], [1366, 1024], [1440, 900], [1920, 1080]];
const TOUCH = new Set(['744x1133', '768x1024', '820x1180', '834x1194', '1024x768', '1024x1366', '1133x744', '1180x820', '1366x1024', '320x640', '360x740', '412x850']);
(async () => {
  const br = await chromium.launch(), bad = [];
  const check = async (p, tag) => bad.push(...(await p.evaluate(() => {
    const out = [], box = e => e.getBoundingClientRect(), seen = e => { const r = box(e); return r.width > 0 && r.height > 0; }, hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    // The words themselves, line by line, not the box they sit in.
    const words = e => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; };
    const text = [...document.querySelectorAll('.top h1,.top p,#bCam,.front h1,.front p,.plate')].filter(seen), doors = [...document.querySelectorAll('.street .door,.front .door')].filter(seen), names = [...document.querySelectorAll('.nm')].filter(seen);
    text.forEach(t => doors.forEach(d => { if (words(t).some(w => hit(w, box(d)))) out.push('"' + t.textContent + '" is under a door'); }));
    text.forEach((t, i) => text.slice(i + 1).forEach(u => { if (hit(box(t), box(u)) && words(t).some(a => words(u).some(b => hit(a, b)))) out.push('"' + t.textContent + '" runs into "' + u.textContent + '"'); }));
    names.forEach((n, i) => { if (n.scrollHeight > n.clientHeight + 1) out.push(n.textContent + ' is cut off'); names.slice(i + 1).forEach(m => { if (hit(box(n), box(m))) out.push(n.textContent + ' runs into ' + m.textContent); }); });
    doors.forEach(d => { if (box(d).left < 0 || box(d).right > innerWidth) out.push('a door is off the side'); });
    if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways'); return out;
  })).map(s => tag + ': ' + s));
  const run = async ([width, height]) => {
    const c = await br.newContext({ viewport: { width, height }, hasTouch: TOUCH.has(width + 'x' + height), isMobile: TOUCH.has(width + 'x' + height) }), p = await c.newPage(), at = width + 'x' + height; await p.goto(pathToFileURL(process.env.FILE || path.join(__dirname, '../dist/OpenDoor.html')).href); await p.waitForSelector('.wall'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(900);
    const shot = n => process.argv[2] && p.screenshot({ path: `${process.argv[2]}/lay-${at}-${n}.png` });
    await check(p, at + ' first day'); await shot('first');
    // The same page with answers in, and the longest names at the front.
    await p.evaluate(() => { const b = D.brands.filter(b => look(b) === 'shut').sort((a, b) => b.name.length - a.name.length); b.slice(0, 3).forEach(x => { x.status = 'Interested'; }); b.slice(3, 20).forEach(x => { x.status = 'Contacted'; }); D.stats['Brands contacted'] = 20; home(); }); await p.waitForTimeout(100); await check(p, at + ' later'); await shot('later');
    if (width > 760) { await p.evaluate(() => cam(true)); await p.waitForTimeout(250); await check(p, at + ' camera'); await shot('cam'); await p.evaluate(() => cam(false)); }
    await p.evaluate(() => open_(D.brands.filter(b => look(b) === 'shut')[0].id)); await p.waitForSelector('.front'); await p.waitForTimeout(500); await check(p, at + ' brand'); await shot('brand'); await c.close();
  };
  const left = [...SIZES]; await Promise.all([1, 2, 3, 4].map(async () => { while (left.length) await run(left.shift()); }));
  await br.close(); assert.deepEqual(bad, []); console.log('layout e2e: ' + SIZES.length + ' sizes, all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
