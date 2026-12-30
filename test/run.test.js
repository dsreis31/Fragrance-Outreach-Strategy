const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { boot } = require('./mock');
const live = (o = {}) => { const a = boot(); a.run('setup'); a.set('TEST MODE', 'OFF'); a.set('Mailing address (footer)', 'PO Box 1, Boston, MA 02101'); a.set('Follower counts checked on', '2027-01-04'); Object.entries(o).forEach(([k, v]) => a.set(k, v)); return a; };
// Drives a brand the way the desk does: confirm, generate, approve.
const prep = (a, name, step = 0) => { const b = a.brand(name), id = b['Brand ID']; if (!step) { const r = a.run('deskOpen', id).route; a.run('deskConfirmContact', id, r.to || '', b['Contact Source URL']); }
  const m = a.run('deskGenerate', id, { step }), to = a.run('deskOpen', id).route.to, r = a.run('deskApprove', id, step, to, m.subjects[0], m.body, true); return { id, to, m, r }; };
const send = (a, name, step) => { const p = prep(a, name, step); assert.deepEqual(p.r.errors, [], name); return { ...p, s: a.run('deskMarkSent', p.r.messageId) }; };
const params = url => Object.fromEntries(new URL(url).searchParams);

test('import: seed loads completely, and a second setup adds nothing', () => {
  const a = boot(), n = a.run('setup').brandsLoaded; assert.equal(n, a.ctx.parseCsv_(a.ctx.SEED_CSV).length); assert.ok(n > 200);
  assert.equal(a.run('setup').brandsLoaded, 0); assert.equal(a.ctx.table_('Brands').rows.length, n);
});
test('import: duplicates by spelling, blanks filled, filled cells kept, bad emails refused', () => {
  const a = live(), before = a.ctx.table_('Brands').rows.length, kept = a.brand('BORNTOSTANDOUT')['General Email'];
  const csv = 'Brand,Country,General Email,Contact Source URL,LinkedIn,Website\n"Born to Stand Out",South Korea,other@x.com,https://x.com,https://linkedin.com/btso,\nRegime des Fleurs Parfums,,,,,\n"New, House",Peru,not-an-email,https://n.com,,https://n.com\nNo Source,Chile,a@b.com,,,\n=HYPERLINK("x"),Peru,,,,\n,,x@y.com,,,\nNew House,Peru,,,,\n';
  const r = a.run('deskImport', csv);
  assert.equal(a.ctx.table_('Brands').rows.length, before + 3); assert.equal(r.added, 3); assert.deepEqual(r.filled, ['BORNTOSTANDOUT']);
  assert.equal(a.brand('BORNTOSTANDOUT')['General Email'], kept); assert.equal(a.brand('BORNTOSTANDOUT').LinkedIn, 'https://linkedin.com/btso');
  assert.equal(a.brand('New, House')['General Email'], ''); assert.equal(a.brand('No Source')['General Email'], ''); assert.equal(r.errors.length, 3); assert.equal(r.skipped.length, 2);
});
test('import: an outside file cannot mark a contact as confirmed or a brand as contacted', () => {
  const a = live(); a.run('deskImport', 'Brand,Contact Status,Date Contacted,PR Email,Contact Source URL\nSneaky,Confirmed,2027-01-01,p@s.com,https://s.com\n');
  assert.equal(a.brand('Sneaky')['Contact Status'], 'Found - confirm'); assert.equal(a.brand('Sneaky')['Date Contacted'], '');
});
test('export then import into a fresh sheet round-trips', () => { const a = live(), csv = a.run('deskExport'), rows = a.ctx.parseCsv_(csv); assert.equal(rows.length, a.ctx.table_('Brands').rows.length); assert.equal(a.run('deskImport', csv).added, 0); });

test('seed data: unique, sourced, and scored the same way in Python and JS', () => {
  const a = boot(), rows = a.ctx.parseCsv_(a.ctx.SEED_CSV), keys = new Set();
  for (const r of rows) {
    const k = a.ctx.brandKey_(r.Brand); assert.ok(!keys.has(k), 'duplicate ' + r.Brand); keys.add(k);
    for (const f of ['General Email', 'PR Email', 'Influencer Email']) if (r[f]) { assert.ok(a.ctx.isEmail_(r[f]), r.Brand); assert.match(r['Contact Source URL'], /^https:\/\//, r.Brand); }
    assert.equal(a.ctx.scoreBrand_(r), Number(r['Priority Score']), r.Brand); assert.ok(a.ctx.TEMPLATES[r.Template], r.Brand); assert.notEqual(r['Contact Status'], 'Confirmed');
    if (r.Hook) assert.match(r['Hook Source URL'], /^https:\/\//, r.Brand);
  }
  assert.equal(rows.filter(r => r.List === 'First 100').length, 100);
  assert.ok(rows.filter(r => r.List === 'First 100').every(r => a.ctx.contactRoute_(r).kind !== 'none'));
  assert.equal(rows.filter(r => r.List === 'First 100' && !(r.Hook && r.Angle)).map(r => r.Brand).join(), '');
});
test('generation: every seeded brand with an opener passes the writing checks', () => {
  const a = live(), s = a.ctx.settings_();
  for (const b of a.ctx.table_('Brands').rows.filter(b => b.Hook)) {
    const ch = a.ctx.contactRoute_(b).kind, m = a.ctx.generateMessage_(b, s, { channel: ch }), c = a.ctx.checkMessage_({ ...b, 'Contact Status': 'Confirmed' }, { Step: 0, To: a.ctx.contactRoute_(b).to, Subject: m.subjects[0], Body: m.body }, s, { now: new Date(a.w.now), brands: [], channel: ch });
    assert.deepEqual([...c.errors], [], b.Brand); assert.deepEqual([...c.warnings], [], b.Brand); assert.ok(m.body.startsWith('Hi ')); assert.ok(m.body.indexOf(b.Hook) < 60, 'opens with the hook');
    assert.ok(m.body.indexOf('4,000') > m.body.length / 2, 'followers never lead');
  }
});
test('generation: all ten templates, three subjects each, no leftover slots, and a missing opener blocks', () => {
  const a = live(), s = a.ctx.settings_(), b = { ...a.brand('Fugazzi'), Hook: '' }; assert.equal(Object.keys(a.ctx.TEMPLATES).length, 10);
  for (const k of Object.keys(a.ctx.TEMPLATES)) { const m = a.ctx.generateMessage_({ ...b, Hook: 'A true and specific thing about Fugazzi that nobody else gets.' }, s, { template: k }); assert.equal(m.subjects.length, 3); assert.doesNotMatch(m.subjects.join() + m.body, /\{\{|\[\[|undefined/, k);
    const c = a.ctx.checkMessage_({ ...b, 'Contact Status': 'Confirmed' }, { Step: 0, Subject: m.subjects[1], Body: m.body }, s, { now: new Date(a.w.now), channel: 'form' }); assert.deepEqual([...c.errors], [], k); }
  assert.match(a.ctx.generateMessage_(b, s, {}).body, /\[\[Write one/);
});
test('writing checks catch begging, filler, fake numbers, fake replies and leftovers', () => {
  const a = live(), b = { ...a.brand('ARQUISTE'), 'Contact Status': 'Confirmed' }, s = a.ctx.settings_(), base = a.ctx.generateMessage_(b, s, {});
  const chk = (subject, body) => a.ctx.checkMessage_(b, { Step: 0, To: 'press@arquiste.com', Subject: subject, Body: body }, s, { now: new Date(a.w.now), brands: [] });
  assert.equal(chk(base.subjects[0], base.body).errors.length, 0);
  for (const bad of ["I know I'm a small creator, but hi", 'I hope this email finds you well.', 'Your brand aligns perfectly with my values.', 'I deserve an opportunity.', 'Please consider me.', 'I love all your products.', "I'd be so grateful if you could help", 'I have 40,000 followers.', 'I have 12k followers on Instagram', '[[blank]]', 'A guaranteed positive review'])
    assert.ok(chk('ARQUISTE', base.body + '\n' + bad).errors.length, bad);
  assert.ok(chk('Re: our chat', base.body).errors.length); assert.ok(chk('Hello ARQUISTE', base.body + ' I wear Misfit daily').warnings.length);
  assert.ok(chk('Hello', base.body.replace("I won't write again", '')).errors.length); assert.ok(chk('Hello', base.body.replace('PO Box 1', '')).errors.length);
});
test('approval: tied to the exact text, gated on a confirmed contact, and the only way to get a Gmail link', () => {
  const a = live(), id = a.brand('ARQUISTE')['Brand ID'], m = a.run('deskGenerate', id, {}), r = a.run('deskApprove', id, 0, 'press@arquiste.com', m.subjects[0], m.body);
  assert.equal(r.approved, false); assert.equal(r.links, null); assert.match(r.errors.join(), /not confirmed/); assert.throws(() => a.run('deskMarkSent', r.messageId), /Not approved/);
  const p = prep(a, 'ARQUISTE'); assert.equal(p.r.approved, true); assert.equal(a.run('deskOpen', id).pending.links.compose, p.r.links.compose);
  const sh = a.sheets.Outbox, col = sh.g[0].indexOf('Body'); sh.g[1][col] += ' sneaky edit';
  const o = a.run('deskOpen', id).pending; assert.equal(o.links, null); assert.match(o.errors.join(), /changed after you approved/);
});
test('Gmail link carries the exact approved email, accents and line breaks included', () => {
  const a = live(), p = prep(a, 'Régime des Fleurs'), u = params(p.r.links.compose); assert.match(p.r.links.compose, /^https:\/\/mail\.google\.com\/mail\/\?view=cm&/);
  assert.equal(u.to, p.to); assert.equal(u.su, p.m.subjects[0]); assert.equal(u.body, p.m.body); assert.match(u.body, /Chloë Sevigny/); assert.match(u.body, /\n\n/);
});
test('Gmail links stay short enough to open for every brand', () => {
  const a = live(), s = a.ctx.settings_(); let max = 0;
  for (const b of a.ctx.table_('Brands').rows.filter(b => b.Hook && a.ctx.contactRoute_(b).to)) { const m = a.ctx.generateMessage_(b, s, {}); max = Math.max(max, a.ctx.composeLink_(a.ctx.contactRoute_(b).to, m.subjects[0], m.body).length); }
  assert.ok(max > 1000 && max < 4000, String(max));
});
test('test mode is on by default, never addresses a brand, and changes nothing', () => {
  const a = boot(); a.run('setup'); const { r, id } = prep(a, 'ARQUISTE'); assert.match(r.warnings.join(), /No mailing address/, 'a brand new install can test right away');
  assert.equal(r.approved, true); assert.equal(r.links.test, true); assert.equal(params(r.links.compose).to, undefined); assert.match(params(r.links.compose).su, /^\[TEST, would go to press@arquiste\.com\]/);
  assert.throws(() => a.run('deskMarkSent', r.messageId), /Not approved/); const o = a.run('deskOpen', id); assert.equal(o.brand['Date Contacted'], ''); assert.equal(o.pending, null); assert.equal(a.run('deskLoad').sentToday, 0);
  a.set('TEST MODE', 'OFF'); assert.equal(a.run('deskOpen', id).pending, null, 'a test is not an approval once you go live');
});
test('sending: address required, one email per brand, shared inbox blocked, daily cap', () => {
  const a = live({ 'Mailing address (footer)': '' }); assert.match(prep(a, 'ARQUISTE').r.errors.join(), /mailing address/i);
  a.set('Mailing address (footer)', 'PO Box 1'); a.set('Daily limit (first emails + follow-ups)', 3);
  const { r } = send(a, 'ARQUISTE'); assert.throws(() => a.run('deskMarkSent', r.messageId), /Already marked/); assert.throws(() => prep(a, 'ARQUISTE', 0), /already sent/);
  const n = prep(a, 'Nasomatto'); assert.equal(n.r.approved, true); assert.match(prep(a, 'Orto Parisi').r.errors.join(), /already approved an email to this address for Nasomatto/);
  a.run('deskMarkSent', n.r.messageId); assert.match(prep(a, 'Orto Parisi').r.errors.join(), /Same inbox as Nasomatto/);
  assert.equal(prep(a, 'Commodity').r.approved, true); assert.equal(prep(a, 'Commodity').r.approved, true, 'approving again does not count twice');
  assert.match(prep(a, 'Floris London').r.errors.join(), /Daily limit/, 'approved and unsent counts'); a.days(1); assert.equal(prep(a, 'Floris London').r.approved, true);
  a.set('Daily limit (first emails + follow-ups)', 500); assert.equal(a.run('deskLoad').cap, 20);
});
test('approved but not sent: survives a reload, and taking it back frees the brand', () => {
  const a = live(), p = prep(a, 'ARQUISTE'), again = boot({ sheets: a.sheets }), o = again.run('deskOpen', p.id); assert.equal(o.pending.messageId, p.r.messageId); assert.equal(o.brand['Date Contacted'], '');
  again.run('deskNotSent', p.r.messageId); assert.equal(again.run('deskOpen', p.id).pending, null); assert.equal(again.run('deskLoad').sentToday, 0); assert.throws(() => again.run('deskMarkSent', p.r.messageId), /Not approved/);
  send(a, 'ARQUISTE'); assert.equal(a.brand('ARQUISTE')['Outreach Status'], 'Contacted');
});
test('closed brands, Germany and do-not-contact cannot be emailed', () => {
  const a = live(), s = a.ctx.settings_(), base = { Step: 0, Subject: 'x', Body: 'y'.repeat(60) }, c = b => a.ctx.checkMessage_(b, base, s, { now: new Date(a.w.now), brands: [] }).errors.join();
  assert.match(c(a.brand('Zoologist')), /does not take/); assert.match(c(a.brand('Frédéric Malle')), /does not take/); assert.match(c(a.brand('Birkholz')), /German/);
  a.run('deskOutcome', a.brand('XINÚ')['Brand ID'], 'Do not contact', ''); assert.match(c(a.brand('XINÚ')), /Do not contact/);
});
test('follow-ups: business-day dates, never early, only after you looked, two maximum, then closed out', () => {
  const a = live(), id = a.brand('ARQUISTE')['Brand ID'], due = () => a.run('deskLoad').stats['Follow-ups due']; assert.equal(send(a, 'ARQUISTE').s.next, '2027-01-14'); // Tue Jan 5 + 7 business days
  a.days(3); assert.match(prep(a, 'ARQUISTE', 1).r.errors.join(), /isn't due until 2027-01-14/); a.days(6); assert.equal(due(), 1);
  const m = a.run('deskGenerate', id, { step: 1 }), blind = a.run('deskApprove', id, 1, 'press@arquiste.com', m.subjects[0], m.body); assert.match(blind.errors.join(), /Look for an answer in Gmail first/); assert.equal(blind.links, null);
  assert.match(decodeURIComponent(a.run('deskOpen', id).lookLink), /from:\(arquiste\.com\)/);
  const f1 = send(a, 'ARQUISTE', 1); assert.match(decodeURIComponent(f1.r.links.thread), /in:sent to:press@arquiste\.com/); assert.match(f1.m.subjects[0], /^Re: /); assert.equal(f1.s.next, '2027-01-26');
  a.days(12); assert.equal(send(a, 'ARQUISTE', 2).s.next, ''); assert.equal(due(), 0); assert.throws(() => a.run('deskGenerate', id, { step: 3 }));
  a.days(5); assert.equal(a.run('deskInbox').waiting[0].finished, false); assert.deepEqual(a.run('deskCloseOut'), []);
  a.days(12); assert.equal(a.run('deskInbox').waiting[0].finished, true); assert.equal(a.brand('ARQUISTE')['Outreach Status'], 'Follow-up 2 sent', 'looking never closes anyone');
  assert.deepEqual(a.run('deskCloseOut'), ['ARQUISTE']); assert.equal(a.brand('ARQUISTE')['Outreach Status'], 'No response');
});
test('replies: the Gmail search covers everyone waiting, and what you record stops the follow-ups', () => {
  const a = live(), names = ['ARQUISTE', 'Commodity', 'Floris London', 'Jorum Studio', 'Ormonde Jayne'], id = n => a.brand(n)['Brand ID']; names.forEach(n => send(a, n)); a.days(1);
  const q = a.run('deskInbox'); assert.equal(q.waiting.length, 5); assert.equal(q.searches.length, 1); const text = decodeURIComponent(q.searches[0]);
  for (const x of ['arquiste.com', 'commodityfragrances.com', 'florislondon.com', 'jorumstudio.com', 'ormondejayne.com', 'mailer-daemon', 'in:anywhere']) assert.ok(text.includes(x), x);
  a.run('deskOutcome', id('ARQUISTE'), 'Replied - needs review', ''); a.run('deskOutcome', id('Commodity'), 'Bounced', ''); a.run('deskOutcome', id('Jorum Studio'), 'Do not contact', '');
  const s = a.run('deskLoad').stats; assert.equal(s['Brands contacted'], 4); assert.equal(s['Bounced'], 1); assert.equal(s['Replies received'], 1); assert.equal(s['Replies you still need to read'], 1); assert.equal(s['Positive replies'], 0); assert.equal(s['Response rate'], 0.25);
  a.days(20); assert.match(prep(a, 'ARQUISTE', 1).r.errors.join(), /already replied/); assert.equal(a.brand('Jorum Studio')['Do Not Contact'], 'YES'); assert.equal(a.brand('Commodity')['Contact Status'], 'Needs research');
  assert.deepEqual(a.run('deskInbox').waiting.map(w => w.name).sort(), ['Floris London', 'Ormonde Jayne']);
});
test('replies: many brands split into several searches, and shared mail hosts are searched by full address', () => {
  const a = live(), rows = a.ctx.table_('Brands').rows.filter(b => a.ctx.contactRoute_(b).to).slice(0, 45), urls = a.ctx.replySearches_(rows); assert.equal(urls.length, 3); assert.ok([...urls].every(u => u.length < 2000));
  assert.deepEqual([...a.ctx.senders_({ 'General Email': 'house@gmail.com', Website: 'https://www.house.com' })], ['house@gmail.com', 'house.com']);
});
test('forms: logged by hand, no email follow-up scheduled, never submitted by the tool', () => {
  const a = live(), id = a.brand('Goldfield & Banks')['Brand ID'], m = a.run('deskGenerate', id, {}); assert.doesNotMatch(m.body, /PO Box|won't write again/);
  assert.throws(() => a.run('deskMarkForm', id, m.body + ' [[x]]'), /blank/); const r = a.run('deskMarkForm', id, m.body); assert.equal(r.brand['Outreach Status'], 'Contacted'); assert.equal(r.brand['Next Follow-up'], '');
  assert.throws(() => a.run('deskMarkForm', id, m.body), /already sent/);
});
test('dashboard: outcomes, gifts and disclosures add up, and the sheet matches', () => {
  const a = live(); ['ARQUISTE', 'Commodity', 'Floris London', 'Jorum Studio'].forEach(n => send(a, n)); const id = n => a.brand(n)['Brand ID'];
  a.run('deskOutcome', id('ARQUISTE'), 'Interested', 'wants a call'); a.run('deskOutcome', id('Commodity'), 'PR list added', ''); a.run('deskOutcome', id('Floris London'), 'Not interested', '');
  assert.match(a.run('deskGift', id('Commodity'), { product: 'Set', type: 'Sent after my PR request', value: 30 }).disclosure, /Gifted by Commodity/); a.run('deskGift', id('Commodity'), { product: 'Bottle', type: 'Unsolicited gift' });
  assert.match(a.run('deskGift', id('ARQUISTE'), { product: 'Campaign', type: 'Paid sponsorship' }).disclosure, /^Ad\./); assert.throws(() => a.run('deskGift', id('ARQUISTE'), { product: 'x', type: '' }), /disclosure/);
  a.run('refreshDashboard'); const s = a.run('deskLoad').stats, sheet = Object.fromEntries(a.sheets.Dashboard.g.map(r => [r[0], r[1]]));
  const want = { 'Brands contacted': 4, 'Emails sent': 4, 'Replies received': 3, 'Positive replies': 2, 'Negative replies': 1, 'PR opportunities': 1, 'Paid opportunities': 1, 'Brands that sent products': 1, 'Gifted products received': 2 };
  for (const k in want) { assert.equal(s[k], want[k], k); assert.equal(sheet[k], want[k], 'sheet ' + k); }
  assert.equal(s['Gift conversion rate'], 0.25); assert.equal(sheet['Gift conversion rate'], '25%'); assert.equal(a.brand('Commodity')['Gift Count'], 2); assert.equal(a.brand('Commodity')['Outreach Status'], 'Product gifted');
  assert.ok(a.sheets.Dashboard.g.some(r => /too few to talk about percentages/.test(r[0])));
});
test('data survives a restart (same sheet, new script run)', () => { const a = live(); send(a, 'ARQUISTE'); const b = boot({ sheets: a.sheets }); assert.equal(b.run('setup').brandsLoaded, 0); assert.equal(b.brand('ARQUISTE')['Outreach Status'], 'Contacted'); assert.throws(() => prep(b, 'ARQUISTE', 0), /already sent/); });
test('permissions: this spreadsheet only, no email, no network, and setup is what Run picks', () => {
  const src = fs.readFileSync(path.join(__dirname, '../dist/OpenDoor.gs'), 'utf8'); assert.match(src, /^\/\*\* @OnlyCurrentDoc \*\//);
  assert.doesNotMatch(src, /GmailApp|MailApp|ScriptApp|UrlFetchApp|DriveApp|CalendarApp|PropertiesService|\bSession\.|openById|openByUrl/);
  assert.equal(/^function ([a-zA-Z]+)\(/m.exec(src)[1], 'setup');
  assert.throws(() => boot({ standalone: true }).run('setup'), /isn't attached to a spreadsheet/);
});
test('settings: every one that belongs in an email reaches emails already written, and your edits stay', () => {
  const a = boot(); a.run('setup'); const { id, to, m } = prep(a, 'Commodity'); assert.match(m.body, /4,000 followers.*1,200/); assert.doesNotMatch(m.body, /example\.com|PO Box/);
  const mine = m.body.replace('Hi Commodity team,', 'Hi Commodity team, happy new year.') + '\nP.S. a line I added'; a.run('deskApprove', id, 0, to, m.subjects[0], mine);
  const save = o => { const v = {}; a.run('deskSettings').forEach(s => v[s.name] = s.value); a.run('deskSaveSettings', { ...v, ...o }); return a.run('deskOpen', id); };
  let o = save({ 'Instagram followers': '4340', 'TikTok followers': '1280', 'TikTok handle': '@tt', 'Media kit or portfolio link': 'https://example.com/', 'Mailing address (footer)': 'PO Box 1, Boston, MA 02101', 'Require mailing address': 'NO' }); assert.equal(o.refreshed, true);
  for (const x of ['about 4,340 followers on Instagram and 1,280 on TikTok', 'happy new year', 'P.S. a line I added', '| TikTok @tt\nhttps://example.com/\nPO Box 1, Boston, MA 02101']) assert.ok(o.open.Body.includes(x), x); assert.doesNotMatch(o.open.Body, /4,000|1,200/);
  assert.equal(o.open.Body.replace('happy new year.', '').length > 0, true); a.run('deskApprove', id, 0, to, o.open.Subject, o.open.Body); assert.equal(a.run('deskOpen', id).refreshed, false, 'settles');
  // Changing or clearing a value replaces the old one instead of piling up; switches work both ways; names too.
  o = save({ 'Mailing address (footer)': 'PO Box 2, Boston, MA 02101', 'Media kit or portfolio link': '', 'Include follower counts in first email': 'NO', 'Creator brand': 'New Name', 'Your name': 'Ana' }); assert.doesNotMatch(o.open.Body, /PO Box 1|example\.com|followers|I run DiogoScents|I'm Diogo/); assert.match(o.open.Body, /PO Box 2/); assert.match(o.open.Body, /I'm Ana\. I run New Name/); assert.match(o.open.Body, /\n\nAna\nNew Name \| Instagram @DiogoScents/); assert.match(o.open.Subject, /New Name/);
  a.run('deskApprove', id, 0, to, o.open.Subject, o.open.Body); o = save({ 'Include follower counts in first email': 'YES' }); assert.match(o.open.Body, /4,340[^]*won't write again/);
});
test('settings: a line you removed stays removed, and mismatches are pointed out', () => {
  const a = live({ 'Media kit or portfolio link': 'https://example.com/', 'Require mailing address': 'NO' }), p = prep(a, 'Commodity'), cut = p.m.body.replace('\nhttps://example.com/', '').replace(/\nPO Box.*/, '').replace('4,000', '3,900');
  const r = a.run('deskApprove', p.id, 0, p.to, p.m.subjects[0], cut); assert.equal(r.approved, true); for (const x of [/media kit link/, /mailing address/, /don't match Settings/]) assert.match(r.warnings.join(), x); assert.equal(a.run('deskOpen', p.id).open.Body, cut);
});
test('settings: an approved email with old details loses its Gmail link until you approve it again', () => {
  const a = live(), p = prep(a, 'Commodity'); a.set('Instagram followers', 4340); let o = a.run('deskOpen', p.id); assert.equal(o.pending.links, null); assert.match(o.pending.errors.join(), /changed Settings after approving/); assert.match(o.open.Body, /4,340/);
  const r = a.run('deskApprove', p.id, 0, p.to, o.open.Subject, o.open.Body); assert.equal(r.approved, true); assert.match(params(r.links.compose).body, /4,340/); assert.equal(a.run('deskLoad').sentToday, 1);
  // If the old one had already gone out, you can still say so, and the record keeps what was really sent.
  a.set('Instagram followers', 4400); a.run('deskMarkSent', p.r.messageId); assert.match(a.ctx.table_('Outbox').rows[0].Body, /4,340/);
});
test('settings: every template, first email and follow-ups, matches a fresh build after a change', () => {
  const a = live(), s1 = a.ctx.settings_(), s2 = { ...s1, 'Instagram followers': 5123, 'TikTok followers': 2001, 'TikTok handle': '@tt', 'Media kit or portfolio link': 'https://example.com/?a=$1&b=$&', 'Mailing address (footer)': '9 $& Road' }; let n = 0;
  for (const b of a.ctx.table_('Brands').rows.filter(b => b.Hook)) for (const template of Object.keys(a.ctx.TEMPLATES)) for (const step of [0, 1, 2]) for (const known of [true, false]) {
    if (!known && s1['Mailing address (footer)']) s1['Mailing address (footer)'] = ''; if (known) s1['Mailing address (footer)'] = 'PO Box 1';
    const old = a.ctx.generateMessage_(b, s1, { template, step }), want = a.ctx.generateMessage_(b, s2, { template, step }), got = a.ctx.refreshText_(old.subjects[0], old.body, known ? a.ctx.settingsText_(s1, step, false) : null, a.ctx.settingsText_(s2, step, false)); if (got.body !== want.body) assert.equal(got.body, want.body, b.Brand + template + step + known); n++;
  }
  assert.ok(n >= 6000, String(n));
});
