/* ============================================================================
 * Google Sheets + Gmail layer
 * ========================================================================== */
var SHEETS = { DASH: 'Dashboard', BRANDS: 'Brands', OUTBOX: 'Outbox', GIFTS: 'Gifts', SETTINGS: 'Settings', LOG: 'Log' };
var COLS = {}; COLS[SHEETS.BRANDS] = BRAND_COLS; COLS[SHEETS.OUTBOX] = OUTBOX_COLS; COLS[SHEETS.GIFTS] = GIFT_COLS; COLS[SHEETS.LOG] = LOG_COLS;
var SETTING_NOTES = {
  'Follower counts checked on':'Date you last checked, e.g. 2026-12-30', 'TikTok handle':'Fill this in if you want it in your signature',
  'Mailing address (footer)':'US CAN-SPAM asks for one in commercial email, B2B included. A PO box or registered private mailbox counts. Use one line.',
  'Require mailing address':'YES blocks sending without an address. Turning it off is your decision and your risk.',
  'TEST MODE':'ON = every "send" goes only to your own inbox and nothing is marked as contacted. Change to OFF to go live.',
  'Daily limit (first emails + follow-ups)':'Never goes above ' + HARD_DAILY_CAP + ', whatever you type here.',
  'Include follower counts in first email':'YES adds one plain line near the end. Never the opening.'
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Open Door')
    .addItem('Open the outreach desk', 'openDesk').addSeparator()
    .addItem('Check Gmail for replies', 'menuCheckReplies').addItem('Refresh dashboard', 'refreshDashboard').addSeparator()
    .addItem('Turn on daily reminder', 'installDailyCheck').addItem('Turn off daily reminder', 'removeDailyCheck').addSeparator()
    .addItem('Set up / repair sheets', 'setup').addToUi();
}
function openDesk() {
  if (!ss_().getSheetByName(SHEETS.BRANDS)) setup();
  SpreadsheetApp.getUi().showModelessDialog(HtmlService.createHtmlOutput(DESK_HTML).setWidth(1180).setHeight(760), 'Operation Open Door');
}

/* ---------- storage ---------- */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name) { var s = ss_().getSheetByName(name); if (!s) throw new Error('The "' + name + '" sheet is missing. Run Open Door > Set up / repair sheets.'); return s; }
function table_(name) {
  var sh = sheet_(name), last = sh.getLastRow(), width = sh.getLastColumn();
  var head = width ? sh.getRange(1, 1, 1, width).getValues()[0].map(str_) : [];
  COLS[name].forEach(function (c) { if (head.indexOf(c) < 0) throw new Error('Column "' + c + '" is missing from ' + name + '. Run Set up / repair sheets.'); });
  var rows = last > 1 ? sh.getRange(2, 1, last - 1, width).getValues() : [], out = [];
  rows.forEach(function (r, i) { if (!r.some(function (x) { return x !== ''; })) return; var o = { _row: i + 2 }; head.forEach(function (h, j) { if (h) o[h] = r[j]; }); out.push(o); });
  return { sheet: sh, head: head, rows: out };
}
function patchRow_(t, row, patch) {
  Object.keys(patch).forEach(function (c) {
    var j = t.head.indexOf(c); if (j < 0) throw new Error('No column ' + c);
    t.sheet.getRange(row._row, j + 1).setValue(safeCell_(patch[c])); row[c] = patch[c];
  });
}
function appendRows_(t, objs) {
  if (!objs.length) return;
  var start = t.sheet.getLastRow() + 1;
  t.sheet.getRange(start, 1, objs.length, t.head.length).setValues(objs.map(function (o) { return t.head.map(function (h) { return o[h] === undefined ? '' : safeCell_(o[h]); }); }));
  objs.forEach(function (o, i) { o._row = start + i; t.rows.push(o); });
}
function log_(action, brand, detail) { sheet_(SHEETS.LOG).appendRow([new Date(), action, brand ? brand['Brand ID'] : '', brand ? brand.Brand : '', safeCell_(str_(detail))]); }
function settings_() {
  var out = {}; Object.keys(DEFAULT_SETTINGS).forEach(function (k) { out[k] = DEFAULT_SETTINGS[k]; });
  sheet_(SHEETS.SETTINGS).getDataRange().getValues().slice(1).forEach(function (r) { if (str_(r[0]) in DEFAULT_SETTINGS) out[str_(r[0])] = r[1]; });
  return out;
}
function find_(t, col, id) { var r = t.rows.filter(function (x) { return str_(x[col]) === str_(id); })[0]; if (!r) throw new Error('Not found: ' + id); return r; }
function locked_(fn) { var l = LockService.getDocumentLock(); if (!l.tryLock(20000)) throw new Error('Another action is still running. Try again in a few seconds.'); try { return fn(); } finally { SpreadsheetApp.flush(); l.releaseLock(); } }
/** google.script.run can't return Date objects, so everything goes out as plain JSON. */
function out_(o) { return JSON.parse(JSON.stringify(o)); }

/* ---------- setup ---------- */
function setup() {
  var ss = ss_();
  [SHEETS.DASH, SHEETS.BRANDS, SHEETS.OUTBOX, SHEETS.GIFTS, SHEETS.SETTINGS, SHEETS.LOG].forEach(function (n) {
    var sh = ss.getSheetByName(n) || ss.insertSheet(n), cols = COLS[n]; if (!cols) return;
    var width = sh.getLastColumn(), head = width ? sh.getRange(1, 1, 1, width).getValues()[0].map(str_) : [];
    cols.filter(function (c) { return head.indexOf(c) < 0; }).forEach(function (c) { head.push(c); sh.getRange(1, head.length).setValue(c); });
    sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
  });
  var st = ss.getSheetByName(SHEETS.SETTINGS);
  if (st.getLastRow() < 1) st.getRange(1, 1, 1, 3).setValues([['Setting', 'Value', 'What it does']]).setFontWeight('bold');
  var have = st.getDataRange().getValues().map(function (r) { return str_(r[0]); });
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { if (have.indexOf(k) < 0) st.appendRow([k, DEFAULT_SETTINGS[k], SETTING_NOTES[k] || '']); });
  st.setFrozenRows(1); st.setColumnWidth(1, 280); st.setColumnWidth(2, 260); st.setColumnWidth(3, 520);
  ss.getSheetByName(SHEETS.BRANDS).setFrozenColumns(3);
  var t = table_(SHEETS.BRANDS), added = 0;
  if (!t.rows.length) { added = importRows_(parseCsv_(SEED_CSV)).added; }
  refreshDashboard();
  return { brandsLoaded: added };
}
function importRows_(rows) {
  var t = table_(SHEETS.BRANDS), plan = planImport_(t.rows.map(function (r) { return Object.assign({}, r); }), rows);
  appendRows_(t, plan.add);
  plan.fill.forEach(function (f) { patchRow_(t, find_(t, 'Brand ID', f.id), f.patch); });
  log_('IMPORT', null, plan.add.length + ' added, ' + plan.fill.length + ' filled in, ' + plan.skipped.length + ' duplicates skipped, ' + plan.errors.length + ' problems');
  return { added: plan.add.length, filled: plan.fill.map(function (f) { return f.brand; }), skipped: plan.skipped, flagged: plan.flagged, errors: plan.errors };
}

/* ---------- desk: reading ---------- */
function sentToday_(outbox, now) {
  var today = dayKey_(now);
  return outbox.filter(function (m) {
    var d = toDate_(m.Status === 'SENT' ? m['Sent At'] : m['Approved At']);
    return ['SENT', 'SENDING', 'GMAIL DRAFT'].indexOf(m.Status) >= 0 && d && dayKey_(d) === today;
  }).length;
}
function deskLoad() {
  var now = new Date(), brands = table_(SHEETS.BRANDS).rows, outbox = table_(SHEETS.OUTBOX).rows, s = settings_();
  var light = brands.map(function (b) {
    var r = contactRoute_(b);
    return { id: b['Brand ID'], name: b.Brand, country: b.Country, tier: b.Tier, list: b.List, score: Number(b['Priority Score']) || 0, status: str_(b['Outreach Status']) || STATUS.NEW,
      contact: b['Contact Status'], route: r.kind, routeType: r.type, hook: !!str_(b.Hook), due: isFollowUpDue_(b, now), next: toDate_(b['Next Follow-up']) ? isoDay_(toDate_(b['Next Follow-up'])) : '' };
  }).sort(function (a, b) { return b.score - a.score; });
  var templates = {}; Object.keys(TEMPLATES).forEach(function (k) { templates[k] = TEMPLATES[k].label; });
  return out_({ brands: light, testMode: isYes_(s['TEST MODE']), sentToday: sentToday_(outbox, now), cap: Math.min(HARD_DAILY_CAP, Number(s['Daily limit (first emails + follow-ups)']) || 10),
    addressMissing: isYes_(s['Require mailing address']) && !str_(s['Mailing address (footer)']), outcomes: OUTCOMES, templates: templates, giftTypes: Object.keys(DISCLOSURES), replies: Object.keys(REPLIES),
    stats: computeStats_(brands, outbox, table_(SHEETS.GIFTS).rows, now) });
}
function deskOpen(id) {
  var brand = find_(table_(SHEETS.BRANDS), 'Brand ID', id), route = contactRoute_(brand), now = new Date();
  var msgs = table_(SHEETS.OUTBOX).rows.filter(function (m) { return m['Brand ID'] === id; });
  var step = toDate_(brand['Date Contacted']) ? Math.min(2, (Number(brand['Follow-up Stage']) || 0) + 1) : 0;
  var open = msgs.filter(function (m) { return Number(m.Step) === step && ['DRAFT', 'APPROVED', 'ERROR'].indexOf(m.Status) >= 0; }).pop() || null;
  return out_({ brand: brand, route: route, step: step, due: isFollowUpDue_(brand, now), open: open, history: msgs });
}
function deskGenerate(id, opts) {
  var brand = find_(table_(SHEETS.BRANDS), 'Brand ID', id), s = settings_(); opts = opts || {};
  opts.channel = contactRoute_(brand).kind === 'form' || opts.channel === 'form' ? 'form' : 'email';
  if (opts.step) {
    var first = table_(SHEETS.OUTBOX).rows.filter(function (m) { return m['Brand ID'] === id && Number(m.Step) === 0 && m.Status === 'SENT'; }).pop();
    opts.originalSubject = first ? str_(first.Subject).replace(/^re:\s*/i, '') : '';
  }
  return out_(generateMessage_(brand, s, opts));
}
function deskReply(id, kind) {
  var b = find_(table_(SHEETS.BRANDS), 'Brand ID', id), s = settings_(), d = toDate_(s['Follower counts checked on']);
  if (!REPLIES[kind]) throw new Error('Unknown reply: ' + kind);
  return fill_(REPLIES[kind], { brand: displayBrand_(b), igcount: count_(s['Instagram followers']), ttcount: count_(s['TikTok followers']), countdate: d ? isoDay_(d) : '[[date]]' }) + '\n\n' + str_(s['Your name']);
}
function context_(brands, outbox, channel) { var now = new Date(); return { now: now, brands: brands, sentToday: sentToday_(outbox, now), gmailRemaining: channel === 'form' ? undefined : MailApp.getRemainingDailyQuota(), channel: channel }; }
function deskCheck(id, step, to, subject, body, channel) {
  var t = table_(SHEETS.BRANDS), b = find_(t, 'Brand ID', id);
  return out_(checkMessage_(b, { Step: step, To: to, Subject: subject, Body: body }, settings_(), context_(t.rows, table_(SHEETS.OUTBOX).rows, channel)));
}

/* ---------- desk: writing ---------- */
function deskConfirmContact(id, email, page) {
  return locked_(function () {
    var t = table_(SHEETS.BRANDS), b = find_(t, 'Brand ID', id), patch = {}; email = str_(email); page = str_(page);
    if (email) {
      if (!isEmail_(email)) throw new Error('"' + email + '" is not a valid email address.');
      var known = ['Influencer Email', 'PR Email', 'General Email'].filter(function (c) { return str_(b[c]).toLowerCase() === email.toLowerCase(); })[0];
      if (!known) patch['Influencer Email'] = email;           // An address you copied yourself becomes the preferred one.
      if (!known || !str_(b['Contact Source URL'])) { if (!/^https?:\/\//.test(page)) throw new Error('Paste the page where you saw this address. That record is what keeps the database honest.'); patch['Contact Source URL'] = page; }
    }
    patch['Contact Status'] = 'Confirmed'; patch['Last Updated'] = new Date();
    patchRow_(t, b, patch); patchRow_(t, b, { 'Priority Score': scoreBrand_(b) });
    log_('CONTACT CONFIRMED', b, (email || 'form') + ' seen on ' + (str_(b['Contact Source URL']) || str_(b['Contact Page'])));
    return deskOpen(id);
  });
}
function deskSaveFields(id, fields) {
  var OK = ['Hook', 'Angle', 'Notes', 'Contact Name', 'Contact Title', 'Template', 'Recent Launch', 'Instagram', 'TikTok', 'LinkedIn', 'Website', 'Contact Page', 'Hook Source URL', 'Content Fit', 'Relationship Value'];
  return locked_(function () {
    var t = table_(SHEETS.BRANDS), b = find_(t, 'Brand ID', id), p = {};
    Object.keys(fields).forEach(function (k) { if (OK.indexOf(k) < 0) throw new Error(k + ' can\'t be edited here.'); p[k] = str_(fields[k]); });
    patchRow_(t, b, p); patchRow_(t, b, { 'Priority Score': scoreBrand_(b) });
    return deskOpen(id);
  });
}
/** Saves the text exactly as shown and, if nothing blocks it, approves that exact text. */
function deskApprove(id, step, to, subject, body) {
  return locked_(function () {
    var bt = table_(SHEETS.BRANDS), ot = table_(SHEETS.OUTBOX), b = find_(bt, 'Brand ID', id); step = Number(step) || 0; to = str_(to); subject = str_(subject); body = str_(body);
    var same = ot.rows.filter(function (m) { return m['Brand ID'] === id && Number(m.Step) === step; });
    if (same.some(function (m) { return ['SENT', 'SENDING', 'GMAIL DRAFT'].indexOf(m.Status) >= 0; })) throw new Error('This message was already sent or is waiting in your Gmail drafts.');
    var msg = same.filter(function (m) { return ['DRAFT', 'APPROVED', 'ERROR'].indexOf(m.Status) >= 0; }).pop();
    if (!msg) { msg = { 'Message ID': 'M' + Utilities.getUuid().slice(0, 8), 'Brand ID': id, Brand: b.Brand, Step: step, Created: new Date(), Status: 'DRAFT' }; appendRows_(ot, [msg]); }
    var check = checkMessage_(b, { Step: step, To: to, Subject: subject, Body: body }, settings_(), context_(bt.rows, ot.rows, 'email')), ok = !check.errors.length;
    patchRow_(ot, msg, { To: to, Subject: subject, Body: body, Error: '', Status: ok ? 'APPROVED' : 'DRAFT', 'Approved Hash': ok ? messageHash_(to, subject, body) : '', 'Approved At': ok ? new Date() : '' });
    if (ok) log_('APPROVED', b, 'Step ' + step + ' to ' + to + ': ' + subject);
    return out_({ messageId: msg['Message ID'], approved: ok, errors: check.errors, warnings: check.warnings });
  });
}
function deskSend(messageId) { return deliver_(messageId, false); }
function deskGmailDraft(messageId) { return deliver_(messageId, true); }

/** One message, one brand, one call. There is no function in this file that sends to a list. */
function deliver_(messageId, draftOnly) {
  return locked_(function () {
    var ot = table_(SHEETS.OUTBOX), bt = table_(SHEETS.BRANDS), msg = find_(ot, 'Message ID', messageId), b = find_(bt, 'Brand ID', msg['Brand ID']), s = settings_(), me = Session.getEffectiveUser().getEmail(), step = Number(msg.Step) || 0;
    if (msg.Status !== 'APPROVED') throw new Error(msg.Status === 'SENT' ? 'Already sent.' : msg.Status === 'SENDING' ? 'A send was interrupted. Look in your Gmail Sent folder before doing anything else.' : 'Not approved yet.');
    var problem = approvalError_(msg), check = checkMessage_(b, msg, s, context_(bt.rows, ot.rows, 'email'));
    if (problem) check.errors.unshift(problem);
    ot.rows.forEach(function (m) { if (m !== msg && ['GMAIL DRAFT', 'SENDING'].indexOf(m.Status) >= 0 && str_(m.To).toLowerCase() === str_(msg.To).toLowerCase()) check.errors.push('There is already an unsent draft to this address (' + m.Brand + ').'); });
    if (check.errors.length) { patchRow_(ot, msg, { Status: 'DRAFT', 'Approved Hash': '' }); log_('BLOCKED', b, check.errors.join(' | ')); throw new Error(check.errors.join('\n')); }

    if (isYes_(s['TEST MODE'])) {
      var td = GmailApp.createDraft(me, '[TEST, would go to ' + msg.To + '] ' + msg.Subject, String(msg.Body)); if (!draftOnly) td.send();
      log_('TEST', b, (draftOnly ? 'Draft to' : 'Sent to') + ' yourself only'); return out_({ test: true, draft: draftOnly });
    }
    patchRow_(ot, msg, { Status: 'SENDING' }); SpreadsheetApp.flush();   // If anything dies after this line, the message can't be sent twice.
    try {
      var draft = step ? followUpDraft_(b, msg, me) : GmailApp.createDraft(String(msg.To), String(msg.Subject), String(msg.Body), { name: str_(s['Your name']) + ' | ' + str_(s['Creator brand']) });
      if (draftOnly) {
        patchRow_(ot, msg, { Status: 'GMAIL DRAFT', 'Thread ID': 't_' + draft.getMessage().getThread().getId(), 'Gmail Draft ID': 'd_' + draft.getId() });
        log_('GMAIL DRAFT', b, 'Waiting in your Gmail drafts'); return out_({ draft: true });
      }
      var tid = 't_' + draft.send().getThread().getId(), when = new Date();
      patchRow_(ot, msg, { Status: 'SENT', 'Sent At': when, 'Thread ID': tid });
      patchRow_(bt, b, afterSend_(b, step, when, s, 'Email', tid));
      log_('SENT', b, 'Step ' + step + ' to ' + msg.To + ': ' + msg.Subject);
      return out_({ sent: true, next: b['Next Follow-up'] ? isoDay_(toDate_(b['Next Follow-up'])) : '' });
    } catch (e) {
      patchRow_(ot, msg, { Status: 'ERROR', 'Approved Hash': '', Error: str_(e.message || e) }); log_('SEND ERROR', b, e.message || e);
      throw new Error('Gmail reported a problem: ' + (e.message || e) + '\nCheck your Sent folder before trying again.');
    }
  });
}
/** Replies in the original thread, but only if Gmail addressed it to the brand and nobody else. */
function followUpDraft_(b, msg, me) {
  var ids = str_(b['Thread IDs']).split(',').filter(Boolean), th = ids.length ? GmailApp.getThreadById(ids[ids.length - 1].replace(/^t_/, '')) : null;
  if (th) {
    var d = th.createDraftReplyAll(String(msg.Body)), dm = d.getMessage();
    var people = [dm.getTo(), dm.getCc()].join(',').toLowerCase().match(/[^\s<>,;"]+@[^\s<>,;"]+/g) || [];
    if (people.length === 1 && people[0] === str_(msg.To).toLowerCase()) return d;
    d.deleteDraft();
  }
  return GmailApp.createDraft(String(msg.To), String(msg.Subject), String(msg.Body));
}
function deskMarkForm(id, body) {
  return locked_(function () {
    var bt = table_(SHEETS.BRANDS), ot = table_(SHEETS.OUTBOX), b = find_(bt, 'Brand ID', id), s = settings_(), when = new Date();
    if (contactRoute_(b).kind === 'none') throw new Error('No form or contact page on file for this brand.');
    var c = checkMessage_(b, { Step: 0, To: '', Subject: '', Body: body }, s, { now: when, brands: bt.rows, channel: 'form' });
    if (c.errors.length) throw new Error(c.errors.join('\n'));
    appendRows_(ot, [{ 'Message ID': 'M' + Utilities.getUuid().slice(0, 8), 'Brand ID': id, Brand: b.Brand, Step: 0, To: 'Form: ' + (contactRoute_(b).url || str_(b['Contact Page'])), Subject: '(web form)', Body: str_(body), Status: 'FORM SUBMITTED', Created: when, 'Sent At': when }]);
    patchRow_(bt, b, afterSend_(b, 0, when, s, 'Form', '')); log_('FORM SUBMITTED', b, 'You submitted it yourself on their site');
    return deskOpen(id);
  });
}
function deskOutcome(id, outcome, note) {
  return locked_(function () { var t = table_(SHEETS.BRANDS), b = find_(t, 'Brand ID', id); patchRow_(t, b, applyOutcome_(b, outcome, str_(note), new Date())); log_('OUTCOME', b, outcome + (note ? ': ' + note : '')); return deskOpen(id); });
}
function deskGift(id, g) {
  return locked_(function () {
    if (!str_(g.product)) throw new Error('What did they send?');
    if (!DISCLOSURES[g.type]) throw new Error('Choose how you got it. That decides the disclosure.');
    var t = table_(SHEETS.BRANDS), b = find_(t, 'Brand ID', id), when = toDate_(g.date) || new Date(), line = DISCLOSURES[g.type].replace(/\{brand\}/g, displayBrand_(b));
    appendRows_(table_(SHEETS.GIFTS), [{ 'Gift ID': 'G' + Utilities.getUuid().slice(0, 8), 'Brand ID': id, Brand: b.Brand, Product: str_(g.product), 'Date Received': when, 'Est. Retail Value (USD)': Number(g.value) || '', 'Relationship Type': g.type, 'Disclosure To Use': line, 'Content Status': 'Testing', 'Thank-you Sent': 'NO', Notes: str_(g.notes) }]);
    var paid = g.type === 'Paid sponsorship', p = applyOutcome_(b, paid ? STATUS.PAID : g.type === 'Affiliate' ? STATUS.INTERESTED : STATUS.GIFTED, '', when);
    if (!paid && g.type !== 'Affiliate') p['Gift Count'] = (Number(b['Gift Count']) || 0) + 1;
    patchRow_(t, b, p); log_('PRODUCT LOGGED', b, g.type + ': ' + g.product); return { disclosure: line };
  });
}
function deskImport(csv) { return locked_(function () { var rows = parseCsv_(csv); if (!rows.length) throw new Error('No rows found. The first line has to be the column names.'); if (!('Brand' in rows[0])) throw new Error('The file needs a column called Brand.'); return out_(importRows_(rows)); }); }
function deskExport() { return toCsv_(BRAND_COLS, table_(SHEETS.BRANDS).rows); }

/* ---------- inbox check (reads only, never sends) ---------- */
function checkReplies() {
  return locked_(function () {
    var bt = table_(SHEETS.BRANDS), ot = table_(SHEETS.OUTBOX), s = settings_(), now = new Date(), me = Session.getEffectiveUser().getEmail().toLowerCase();
    var mine = [me].concat(GmailApp.getAliases().map(function (a) { return a.toLowerCase(); })), isMine = function (from) { from = from.toLowerCase(); return mine.some(function (a) { return from.indexOf(a) >= 0; }); };
    var res = { replies: [], bounces: [], auto: [], optouts: [], draftsSent: [], closed: [] };

    ot.rows.filter(function (m) { return m.Status === 'GMAIL DRAFT'; }).forEach(function (m) {
      var th = GmailApp.getThreadById(str_(m['Thread ID']).replace(/^t_/, '')), b = find_(bt, 'Brand ID', m['Brand ID']), since = toDate_(m['Approved At']);
      var all = th ? th.getMessages() : [], sent = all.filter(function (x) { return !x.isDraft() && isMine(x.getFrom()) && x.getDate() >= new Date(since.getTime() - 6e4); }).pop();
      if (sent) { patchRow_(ot, m, { Status: 'SENT', 'Sent At': sent.getDate() }); patchRow_(bt, b, afterSend_(b, Number(m.Step) || 0, sent.getDate(), s, 'Email', str_(m['Thread ID']))); log_('SENT', b, 'You sent the draft from Gmail'); res.draftsSent.push(b.Brand); }
      else if (!all.some(function (x) { return x.isDraft(); })) { patchRow_(ot, m, { Status: 'DRAFT DELETED' }); log_('DRAFT DELETED', b, ''); }
    });

    var share = {}; bt.rows.forEach(function (b) { var to = contactRoute_(b).to; if (to) share[to.toLowerCase()] = (share[to.toLowerCase()] || 0) + 1; });
    bt.rows.filter(function (b) { return toDate_(b['Date Contacted']) && !toDate_(b['Date Replied']) && [STATUS.DNC, STATUS.BOUNCED].indexOf(str_(b['Outreach Status'])) < 0; }).forEach(function (b) {
      var start = toDate_(b['Date Contacted']), ids = str_(b['Thread IDs']).split(',').filter(Boolean).map(function (x) { return x.replace(/^t_/, ''); }), threads = ids.map(function (i) { return GmailApp.getThreadById(i); }).filter(Boolean), to = contactRoute_(b).to;
      if (to && share[to.toLowerCase()] === 1) GmailApp.search('from:(' + to + ') after:' + isoDay_(start).replace(/-/g, '/'), 0, 5).forEach(function (t) { if (ids.indexOf(t.getId()) < 0) threads.push(t); });
      var incoming = []; threads.forEach(function (t) { t.getMessages().forEach(function (m) { if (!m.isDraft() && !isMine(m.getFrom()) && m.getDate() >= new Date(start.getTime() - 6e4)) incoming.push({ kind: classifyIncoming_(m.getFrom(), m.getSubject(), m.getPlainBody()), date: m.getDate(), from: m.getFrom() }); }); });
      var first = function (k) { return incoming.filter(function (x) { return x.kind === k; }).sort(function (x, y) { return x.date - y.date; })[0]; }, hit;
      if ((hit = first('optout'))) { patchRow_(bt, b, { 'Date Replied': hit.date, 'Response Type': 'Negative' }); patchRow_(bt, b, applyOutcome_(b, STATUS.DNC, 'Asked not to be contacted', now)); res.optouts.push(b.Brand); log_('OPT-OUT', b, hit.from); }
      else if ((hit = first('reply'))) { patchRow_(bt, b, { 'Date Replied': hit.date, 'Outreach Status': STATUS.REPLIED, 'Response Type': 'Unread', 'Next Follow-up': '', 'Last Updated': now }); res.replies.push(b.Brand); log_('REPLY', b, hit.from); }
      else if ((hit = first('bounce'))) { patchRow_(bt, b, { 'Outreach Status': STATUS.BOUNCED, 'Contact Status': 'Needs research', 'Next Follow-up': '', 'Last Updated': now }); res.bounces.push(b.Brand); log_('BOUNCE', b, 'Address did not work. Find another.'); }
      else if ((hit = first('auto'))) { if (str_(b['Response Type']) !== 'Auto-reply') { patchRow_(bt, b, { 'Response Type': 'Auto-reply' }); res.auto.push(b.Brand); log_('AUTO-REPLY', b, 'Not counted as a reply'); } }
      if (isCloseOutDue_(b, now, s)) { patchRow_(bt, b, applyOutcome_(b, STATUS.NO_RESPONSE, '', now)); res.closed.push(b.Brand); log_('CLOSED OUT', b, 'No answer after the full sequence'); }
    });
    refreshDashboard(); return out_(res);
  });
}
function menuCheckReplies() {
  var r = checkReplies(), line = function (l, a) { return a.length ? l + ': ' + a.join(', ') + '\n' : ''; };
  SpreadsheetApp.getUi().alert('Inbox check', (line('New replies', r.replies) + line('Bounced', r.bounces) + line('Automatic replies (not counted)', r.auto) + line('Asked you to stop', r.optouts) + line('Drafts you sent', r.draftsSent) + line('Closed, no response', r.closed)) || 'Nothing new.', SpreadsheetApp.getUi().ButtonSet.OK);
}
/** Runs once a day if you turn it on. It emails only you. */
function dailyCheck() {
  var r = checkReplies(), due = table_(SHEETS.BRANDS).rows.filter(function (b) { return isFollowUpDue_(b, new Date()); });
  if (!r.replies.length && !due.length && !r.bounces.length) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Open Door: ' + r.replies.length + ' new replies, ' + due.length + ' follow-ups due',
    (r.replies.length ? 'New replies: ' + r.replies.join(', ') + '\n\n' : '') + (due.length ? 'Follow-ups due: ' + due.map(function (b) { return b.Brand; }).join(', ') + '\n\n' : '') + (r.bounces.length ? 'Bounced: ' + r.bounces.join(', ') + '\n\n' : '') + ss_().getUrl());
}
function removeDailyCheck() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyCheck') ScriptApp.deleteTrigger(t); }); }
function installDailyCheck() { removeDailyCheck(); ScriptApp.newTrigger('dailyCheck').timeBased().everyDays(1).atHour(8).create(); SpreadsheetApp.getUi().alert('Done. Around 8am each day it checks for replies and emails you if something needs attention. It never emails a brand.'); }

/* ---------- dashboard ---------- */
function refreshDashboard() {
  var brands = table_(SHEETS.BRANDS).rows, now = new Date(), s = computeStats_(brands, table_(SHEETS.OUTBOX).rows, table_(SHEETS.GIFTS).rows, now), sh = sheet_(SHEETS.DASH);
  var rows = [['OPERATION OPEN DOOR', '', ''], ['Updated', now, ''], ['', '', '']];
  Object.keys(s).forEach(function (k) { rows.push([k, s[k] === null ? 'n/a yet' : /rate$/.test(k) ? Math.round(s[k] * 1000) / 10 + '%' : s[k], '']); });
  rows.push(['', '', ''], ['WHAT\'S WORKING', 'Contacted', 'Replied / positive']);
  ['Template', 'Tier', 'Region'].forEach(function (dim) {
    var g = {}; brands.forEach(function (b) { if (!toDate_(b['Date Contacted']) || str_(b['Outreach Status']) === STATUS.BOUNCED) return; var k = dim + ': ' + (str_(b[dim]) || '?'); g[k] = g[k] || [0, 0, 0]; g[k][0]++; if (toDate_(b['Date Replied'])) g[k][1]++; if (str_(b['Response Type']) === 'Positive') g[k][2]++; });
    Object.keys(g).sort().forEach(function (k) { rows.push([k, g[k][0], g[k][1] + ' / ' + g[k][2]]); });
  });
  rows.push(['', '', ''], ['NUMBERS YOU CAN SAY ON CAMERA', '', '']); cameraLines_(s).forEach(function (l) { rows.push([l, '', '']); });
  sh.clearContents(); sh.getRange(1, 1, rows.length, 3).setValues(rows); sh.setColumnWidth(1, 300); sh.getRange(1, 1).setFontSize(16).setFontWeight('bold');
  return s;
}
