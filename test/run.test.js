const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { boot } = require('./mock');
const live = (o = {}) => { const a = boot(); a.run('setup'); a.set('TEST MODE', 'OFF'); a.set('Mailing address (footer)', 'PO Box 1, Boston, MA 02101'); a.set('Follower counts checked on', '2027-01-04'); Object.entries(o).forEach(([k, v]) => a.set(k, v)); return a; };
// Drives a brand the way the desk does: confirm, generate, approve.
const prep = (a, name, step = 0) => { const b = a.brand(name), id = b['Brand ID']; if (!step) { const r = a.run('deskOpen', id).route; a.run('deskConfirmContact', id, r.to || '', b['Contact Source URL']); }
  const m = a.run('deskGenerate', id, { step }), to = a.run('deskOpen', id).route.to, r = a.run('deskApprove', id, step, to, m.subjects[0], m.body); return { id, to, m, r }; };
const send = (a, name, step) => { const p = prep(a, name, step); assert.deepEqual(p.r.errors, [], name); return { ...p, s: a.run('deskSend', p.r.messageId) }; };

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
test('approval: needed to send, tied to the exact text, and gated on a confirmed contact', () => {
  const a = live(), id = a.brand('ARQUISTE')['Brand ID'], m = a.run('deskGenerate', id, {}), r = a.run('deskApprove', id, 0, 'press@arquiste.com', m.subjects[0], m.body);
  assert.equal(r.approved, false); assert.match(r.errors.join(), /not confirmed/); assert.throws(() => a.run('deskSend', r.messageId), /Not approved/);
  const p = prep(a, 'ARQUISTE'); assert.equal(p.r.approved, true);
  const sh = a.sheets.Outbox, col = sh.g[0].indexOf('Body'); sh.g[1][col] += ' sneaky edit';
  assert.throws(() => a.run('deskSend', p.r.messageId), /changed after you approved/); assert.equal(a.w.mail.length, 0);
});
test('test mode is on by default, mails only you, and changes nothing', () => {
  const a = boot(); a.run('setup'); a.set('Mailing address (footer)', 'PO Box 1'); const { s, id } = send(a, 'ARQUISTE');
  assert.equal(s.test, true); assert.equal(a.w.mail.length, 1); assert.equal(a.w.mail[0].to, a.w.me); assert.equal(a.run('deskOpen', id).brand['Date Contacted'], ''); assert.equal(a.run('deskLoad').stats['Brands contacted'], 0);
});
test('sending: address required, one email per brand, shared inbox blocked, daily cap, Google quota', () => {
  const a = live({ 'Mailing address (footer)': '' }); assert.match(prep(a, 'ARQUISTE').r.errors.join(), /mailing address/i);
  a.set('Mailing address (footer)', 'PO Box 1'); a.set('Daily limit (first emails + follow-ups)', 3);
  const { r, id } = send(a, 'ARQUISTE'); assert.equal(a.w.mail[0].to, 'press@arquiste.com');
  assert.throws(() => a.run('deskSend', r.messageId), /Already sent/); assert.throws(() => prep(a, 'ARQUISTE', 0), /already sent/);
  const hook = n => a.run('deskSaveFields', a.brand(n)['Brand ID'], { Hook: 'Something true and specific about this house, written by me.' });
  hook('Nasomatto'); hook('Orto Parisi'); send(a, 'Nasomatto'); assert.match(prep(a, 'Orto Parisi').r.errors.join(), /Same inbox as Nasomatto/);
  send(a, 'Commodity'); assert.match(prep(a, 'Floris London').r.errors.join(), /Daily limit/);
  a.days(1); a.w.quota = 0; assert.match(prep(a, 'Floris London').r.errors.join(), /no sends left/); assert.equal(a.w.mail.length, 3); assert.ok(id);
  a.set('Daily limit (first emails + follow-ups)', 500); assert.equal(a.run('deskLoad').cap, 20);
});
test('closed brands, Germany and do-not-contact cannot be emailed', () => {
  const a = live(), s = a.ctx.settings_(), base = { Step: 0, Subject: 'x', Body: 'y'.repeat(60) }, c = b => a.ctx.checkMessage_(b, base, s, { now: new Date(a.w.now), brands: [] }).errors.join();
  assert.match(c(a.brand('Zoologist')), /does not take/); assert.match(c(a.brand('Frédéric Malle')), /does not take/); assert.match(c(a.brand('Birkholz')), /German/);
  a.run('deskOutcome', a.brand('XINÚ')['Brand ID'], 'Do not contact', ''); assert.match(c(a.brand('XINÚ')), /Do not contact/);
});
test('a failed send is logged, not marked as contacted, and needs a fresh approval', () => {
  const a = live(), p = prep(a, 'ARQUISTE'); a.w.failSend = true; assert.throws(() => a.run('deskSend', p.r.messageId), /too many times/);
  assert.equal(a.brand('ARQUISTE')['Date Contacted'], ''); assert.equal(a.ctx.table_('Outbox').rows[0].Status, 'ERROR'); assert.throws(() => a.run('deskSend', p.r.messageId), /Not approved/);
  assert.ok(a.ctx.table_('Log').rows.some(l => l.Action === 'SEND ERROR')); assert.equal(a.w.locked, false);
});
test('follow-ups: business-day dates, never early, in thread, two maximum, then closed out', () => {
  const a = live(); assert.equal(send(a, 'ARQUISTE').s.next, '2027-01-14'); // Tue Jan 5 + 7 business days
  a.days(3); assert.match(prep(a, 'ARQUISTE', 1).r.errors.join(), /isn't due until 2027-01-14/); a.days(6); assert.equal(a.run('deskLoad').stats['Follow-ups due'], 1);
  const f1 = send(a, 'ARQUISTE', 1); assert.equal(a.w.threads.length, 1, 'stays in the thread'); assert.equal(f1.s.next, '2027-01-26'); assert.equal(a.w.mail[1].to, 'press@arquiste.com');
  a.days(12); a.w.replyAllTo = 'self'; send(a, 'ARQUISTE', 2); assert.equal(a.w.mail[2].to, 'press@arquiste.com', 'falls back when Gmail would address you too');
  assert.equal(a.run('deskLoad').stats['Follow-ups due'], 0); assert.throws(() => a.run('deskGenerate', a.brand('ARQUISTE')['Brand ID'], { step: 3 })); a.days(5); a.run('checkReplies'); assert.equal(a.brand('ARQUISTE')['Outreach Status'], 'Follow-up 2 sent');
  a.days(12); assert.deepEqual(a.run('checkReplies').closed, ['ARQUISTE']); assert.equal(a.brand('ARQUISTE')['Outreach Status'], 'No response');
});
test('replies stop follow-ups; bounces and auto-replies are not replies; opt-outs stick', () => {
  const a = live(); ['ARQUISTE', 'Commodity', 'Floris London', 'Jorum Studio', 'Ormonde Jayne'].forEach(n => send(a, n)); const th = i => a.w.threads[i]; a.days(1);
  a.incoming(th(0), 'Ana <ana@arquiste.com>', 'Re: hi', "Happy to talk.\n\nOn Tue, Jan 5, 2027 at 10:00 AM Diogo wrote:\n> just say so and I won't write again. do not contact me");
  a.incoming(th(1), 'mailer-daemon@googlemail.com', 'Delivery Status Notification (Failure)', 'Address not found'); a.incoming(th(2), 'press@florislondon.com', 'Automatic reply: hi', 'Back Monday');
  a.incoming(th(3), 'press@jorumstudio.com', 'Re: hi', 'Please stop emailing us.'); const fresh = a.mkThread(); a.incoming(fresh, 'pr@ormondejayne.com', 'Your note', 'Send us your address');
  const r = a.run('checkReplies'); assert.deepEqual(r, { replies: ['ARQUISTE', 'Ormonde Jayne'], bounces: ['Commodity'], auto: ['Floris London'], optouts: ['Jorum Studio'], draftsSent: [], closed: [] });
  const s = a.run('deskLoad').stats; assert.equal(s['Brands contacted'], 4); assert.equal(s['Replies received'], 3); assert.equal(s['Positive replies'], 0); assert.equal(s['Negative replies'], 1); assert.equal(s['Response rate'], 0.75);
  a.days(20); assert.match(prep(a, 'ARQUISTE', 1).r.errors.join(), /already replied/); assert.equal(a.brand('Jorum Studio')['Do Not Contact'], 'YES'); assert.deepEqual(a.run('checkReplies').replies, []);
});
test('Gmail drafts: counted only once you send them; a deleted draft frees the brand', () => {
  const a = live(), p = prep(a, 'ARQUISTE'); assert.equal(a.run('deskGmailDraft', p.r.messageId).draft, true); assert.equal(a.w.mail.length, 0); assert.equal(a.brand('ARQUISTE')['Date Contacted'], ''); assert.throws(() => prep(a, 'ARQUISTE'), /waiting in your Gmail/);
  a.run('checkReplies'); assert.equal(a.brand('ARQUISTE')['Date Contacted'], ''); a.w.drafts[0].send(); assert.deepEqual(a.run('checkReplies').draftsSent, ['ARQUISTE']); assert.equal(a.brand('ARQUISTE')['Outreach Status'], 'Contacted');
  const q = prep(a, 'Commodity'); a.run('deskGmailDraft', q.r.messageId); a.w.drafts.at(-1).deleteDraft(); a.run('checkReplies'); assert.equal(prep(a, 'Commodity').r.approved, true);
});
test('forms: logged by hand, no email follow-up scheduled, never submitted by the tool', () => {
  const a = live(), id = a.brand('Goldfield & Banks')['Brand ID'], m = a.run('deskGenerate', id, {}); assert.doesNotMatch(m.body, /PO Box|won't write again/);
  assert.throws(() => a.run('deskMarkForm', id, m.body + ' [[x]]'), /blank/); const r = a.run('deskMarkForm', id, m.body); assert.equal(r.brand['Outreach Status'], 'Contacted'); assert.equal(r.brand['Next Follow-up'], ''); assert.equal(a.w.mail.length, 0);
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
test('daily reminder: one trigger, emails only you, and silent when nothing is due', () => {
  const a = live(); a.run('installDailyCheck'); a.run('installDailyCheck'); assert.equal(a.w.triggers.length, 1); a.run('dailyCheck'); assert.equal(a.w.mail.length, 0);
  send(a, 'ARQUISTE'); a.days(9); a.run('dailyCheck'); const n = a.w.mail.filter(m => m.notice); assert.equal(n.length, 1); assert.equal(n[0].to, a.w.me); assert.equal(a.w.mail.length, 2);
});
test('no function sends to a list', () => { const src = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8'); assert.equal((src.match(/\.send\(\)/g) || []).length, 2); assert.equal((src.match(/MailApp\.sendEmail/g) || []).length, 1); assert.doesNotMatch(src, /attachments|UrlFetchApp/); });
