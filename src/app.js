/* ============================================================================
 * Google Sheets layer. It reads and writes this one spreadsheet and nothing else.
 * It has no access to your email: it hands you links, and you press Send in Gmail.
 * ========================================================================== */
var SHEETS = { DASH: 'Dashboard', BRANDS: 'Brands', OUTBOX: 'Outbox', GIFTS: 'Gifts', SETTINGS: 'Settings', LOG: 'Log' };
var COLS = {}; COLS[SHEETS.BRANDS] = BRAND_COLS; COLS[SHEETS.OUTBOX] = OUTBOX_COLS; COLS[SHEETS.GIFTS] = GIFT_COLS; COLS[SHEETS.LOG] = LOG_COLS;
var SETTING_NOTES = {
  'Follower counts checked on':'Date you last checked, e.g. 2026-12-30', 'TikTok handle':'Fill this in if you want it in your signature',
  'Mailing address (footer)':'US CAN-SPAM asks for one in commercial email, B2B included. A PO box or registered private mailbox counts. Use one line.',
  'Require mailing address':'YES blocks sending without an address. Turning it off is your decision and your risk.',
  'TEST MODE':'ON = Gmail opens with the To line empty, so you can send it to yourself. Nothing is marked as contacted. Change to OFF to go live.',
  'Daily limit (first emails + follow-ups)':'Never goes above ' + HARD_DAILY_CAP + ', whatever you type here.',
  'Include follower counts in first email':'YES adds one plain line near the end. Never the opening.'
};

/* ---------- setup (first on purpose, so the editor's Run button picks it) ---------- */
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
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Open Door')
    .addItem('Open the outreach desk', 'openDesk').addItem('Refresh dashboard', 'refreshDashboard').addSeparator()
    .addItem('Set up / repair sheets', 'setup').addToUi();
}
function openDesk() {
  if (!ss_().getSheetByName(SHEETS.BRANDS)) setup();
  SpreadsheetApp.getUi().showModelessDialog(HtmlService.createHtmlOutput(DESK_HTML).setWidth(1180).setHeight(760), 'Operation Open Door');
}

/* ---------- storage ---------- */
function ss_() { var s = SpreadsheetApp.getActiveSpreadsheet(); if (!s) throw new Error('This script isn\'t attached to a spreadsheet. Open your Google Sheet, choose Extensions > Apps Script there, and paste the code into the editor that opens.'); return s; }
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

/* ---------- import ---------- */
function importRows_(rows) {
  var t = table_(SHEETS.BRANDS), plan = planImport_(t.rows.map(function (r) { return Object.assign({}, r); }), rows);
  appendRows_(t, plan.add);
  plan.fill.forEach(function (f) { patchRow_(t, find_(t, 'Brand ID', f.id), f.patch); });
  log_('IMPORT', null, plan.add.length + ' added, ' + plan.fill.length + ' filled in, ' + plan.skipped.length + ' duplicates skipped, ' + plan.errors.length + ' problems');
  return { added: plan.add.length, filled: plan.fill.map(function (f) { return f.brand; }), skipped: plan.skipped, flagged: plan.flagged, errors: plan.errors };
}

/* ---------- desk: reading ---------- */
/** Approved-but-not-marked emails count too, so you can't line up more than a day's worth. */
function sentToday_(outbox, now, except) {
  var today = dayKey_(now);
  return outbox.filter(function (m) {
    var d = toDate_(m.Status === 'SENT' ? m['Sent At'] : m['Approved At']);
    return m !== except && ['SENT', 'APPROVED'].indexOf(m.Status) >= 0 && d && dayKey_(d) === today;
  }).length;
}
function deskLoad() {
  var now = new Date(), brands = table_(SHEETS.BRANDS).rows, outbox = table_(SHEETS.OUTBOX).rows, s = settings_();
  var light = brands.map(function (b) {
    var r = contactRoute_(b);
    return { id: b['Brand ID'], name: b.Brand, country: b.Country, region: b.Region, gift: !!toDate_(b['Gifted Date']), tier: b.Tier, list: b.List, score: Number(b['Priority Score']) || 0, status: str_(b['Outreach Status']) || STATUS.NEW,
      contact: b['Contact Status'], route: r.kind, routeType: r.type, hook: !!str_(b.Hook), due: isFollowUpDue_(b, now), next: toDate_(b['Next Follow-up']) ? isoDay_(toDate_(b['Next Follow-up'])) : '' };
  }).sort(function (a, b) { return b.score - a.score; });
  var templates = {}; Object.keys(TEMPLATES).forEach(function (k) { templates[k] = TEMPLATES[k].label; });
  return out_({ brands: light, testMode: isYes_(s['TEST MODE']), sentToday: sentToday_(outbox, now), cap: Math.min(HARD_DAILY_CAP, Number(s['Daily limit (first emails + follow-ups)']) || 10),
    address: str_(s['Mailing address (footer)']), addressMissing: isYes_(s['Require mailing address']) && !str_(s['Mailing address (footer)']), outcomes: OUTCOMES, templates: templates, giftTypes: Object.keys(DISCLOSURES), replies: Object.keys(REPLIES),
    stats: computeStats_(brands, outbox, table_(SHEETS.GIFTS).rows, now) });
}
function deskOpen(id) {
  var brand = find_(table_(SHEETS.BRANDS), 'Brand ID', id), route = contactRoute_(brand), now = new Date();
  var msgs = table_(SHEETS.OUTBOX).rows.filter(function (m) { return m['Brand ID'] === id; });
  var step = toDate_(brand['Date Contacted']) ? Math.min(2, (Number(brand['Follow-up Stage']) || 0) + 1) : 0;
  var open = msgs.filter(function (m) { return Number(m.Step) === step && ['DRAFT', 'APPROVED', 'ERROR'].indexOf(m.Status) >= 0; }).pop() || null;
  var s = settings_(), pending = null, fresh = open && current_(open, s), refreshed = !!fresh && (fresh.body !== str_(open.Body) || fresh.subject !== str_(open.Subject));
  if (open && open.Status === 'APPROVED') {
    var bad = recheck_(brand, open, s);
    pending = { messageId: open['Message ID'], errors: bad, links: bad.length ? null : links_(open, s) };
  }
  if (refreshed) open = Object.assign({}, open, { Subject: fresh.subject, Body: fresh.body });   // Shown, not saved. You approve it first.
  return out_({ brand: brand, route: route, step: step, due: isFollowUpDue_(brand, now), open: open, refreshed: refreshed, pending: pending, history: msgs, lookLink: step ? searchLink_('in:anywhere from:(' + senders_(brand).join(' OR ') + ')') : '' });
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
function context_(brands, outbox, channel, except) { var now = new Date(); return { now: now, brands: brands, sentToday: sentToday_(outbox, now, except), channel: channel }; }
/** Everything that would stop this message from being sent right now. */
function problems_(b, msg, s, brands, outbox) {
  var c = checkMessage_(b, msg, s, context_(brands, outbox, 'email', msg._row ? msg : null));
  outbox.forEach(function (m) { if (m['Brand ID'] !== b['Brand ID'] && m.Status === 'APPROVED' && str_(m.To).toLowerCase() === str_(msg.To).toLowerCase()) c.errors.push('You already approved an email to this address for ' + m.Brand + ' and haven\'t marked it sent.'); });
  return c;
}
/** An unsent message as it would read with today's Settings. */
function current_(msg, s) {
  var used = null; try { used = JSON.parse(msg['Settings Used']); } catch (e) { /* saved before this was recorded */ }
  return refreshText_(str_(msg.Subject), str_(msg.Body), used, settingsText_(s, Number(msg.Step) || 0, false));
}
function recheck_(b, msg, s) {
  var why = approvalError_(msg) || (current_(msg, s).body !== str_(msg.Body) ? 'You changed Settings after approving this, so it has old details in it.' : ''), out = table_(SHEETS.OUTBOX).rows, me = out.filter(function (m) { return m['Message ID'] === msg['Message ID']; })[0];
  return (why ? [why] : []).concat(problems_(b, me, s, table_(SHEETS.BRANDS).rows, out).errors);
}
/** In test mode the To line is always empty, so a test can't reach a brand by accident. */
function links_(msg, s) {
  var test = isYes_(s['TEST MODE']);
  return { test: test, compose: composeLink_(test ? '' : str_(msg.To), (test ? '[TEST, would go to ' + msg.To + '] ' : '') + msg.Subject, msg.Body),
    thread: !test && Number(msg.Step) ? searchLink_('in:sent to:' + msg.To) : '' };
}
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
/** Saves the text exactly as shown. If nothing blocks it, approves that exact text and returns the Gmail link for it. */
function deskApprove(id, step, to, subject, body, looked) {
  return locked_(function () {
    var bt = table_(SHEETS.BRANDS), ot = table_(SHEETS.OUTBOX), s = settings_(), b = find_(bt, 'Brand ID', id); step = Number(step) || 0; to = str_(to); subject = str_(subject); body = str_(body);
    var same = ot.rows.filter(function (m) { return m['Brand ID'] === id && Number(m.Step) === step; });
    if (same.some(function (m) { return m.Status === 'SENT'; })) throw new Error('This message was already sent.');
    var msg = same.filter(function (m) { return ['DRAFT', 'APPROVED'].indexOf(m.Status) >= 0; }).pop();
    if (!msg) { msg = { 'Message ID': 'M' + Utilities.getUuid().slice(0, 8), 'Brand ID': id, Brand: b.Brand, Step: step, Created: new Date(), Status: 'DRAFT' }; appendRows_(ot, [msg]); }
    patchRow_(ot, msg, { To: to, Subject: subject, Body: body, Error: '', Status: 'DRAFT', 'Approved Hash': '', 'Approved At': '', 'Settings Used': JSON.stringify(settingsText_(s, step, false)) });
    var check = problems_(b, msg, s, bt.rows, ot.rows), test = isYes_(s['TEST MODE']);
    if (step && !looked) check.errors.push('Look for an answer in Gmail first, then tick the box above.');
    var ok = !check.errors.length;
    // A test never becomes a real approval. Going live means reading and approving again.
    if (ok && !test) patchRow_(ot, msg, { Status: 'APPROVED', 'Approved Hash': messageHash_(to, subject, body), 'Approved At': new Date() });
    if (ok) log_(test ? 'TEST' : 'APPROVED', b, 'Step ' + step + ' to ' + to + ': ' + subject);
    return out_({ messageId: msg['Message ID'], approved: ok, errors: check.errors, warnings: check.warnings, links: ok ? links_(msg, s) : null });
  });
}
/** You pressed Send in Gmail. One message, one brand, one call: nothing in this file handles a list of emails. */
function deskMarkSent(messageId) {
  return locked_(function () {
    var ot = table_(SHEETS.OUTBOX), bt = table_(SHEETS.BRANDS), msg = find_(ot, 'Message ID', messageId), b = find_(bt, 'Brand ID', msg['Brand ID']), step = Number(msg.Step) || 0, when = new Date();
    if (msg.Status !== 'APPROVED') throw new Error(msg.Status === 'SENT' ? 'Already marked as sent.' : 'Not approved yet.');
    patchRow_(ot, msg, { Status: 'SENT', 'Sent At': when });
    patchRow_(bt, b, afterSend_(b, step, when, settings_(), 'Email'));
    log_('SENT', b, 'You sent step ' + step + ' to ' + msg.To + ': ' + msg.Subject);
    return out_({ next: b['Next Follow-up'] ? isoDay_(toDate_(b['Next Follow-up'])) : '' });
  });
}
function deskNotSent(messageId) {
  return locked_(function () {
    var ot = table_(SHEETS.OUTBOX), msg = find_(ot, 'Message ID', messageId);
    if (msg.Status !== 'APPROVED') throw new Error('Only an approved, unsent email can be taken back.');
    patchRow_(ot, msg, { Status: 'DRAFT', 'Approved Hash': '', 'Approved At': '' }); log_('TAKEN BACK', find_(table_(SHEETS.BRANDS), 'Brand ID', msg['Brand ID']), 'You didn\'t send it'); return true;
  });
}
function deskMarkForm(id, body) {
  return locked_(function () {
    var bt = table_(SHEETS.BRANDS), ot = table_(SHEETS.OUTBOX), b = find_(bt, 'Brand ID', id), s = settings_(), when = new Date();
    if (contactRoute_(b).kind === 'none') throw new Error('No form or contact page on file for this brand.');
    var c = checkMessage_(b, { Step: 0, To: '', Subject: '', Body: body }, s, { now: when, brands: bt.rows, channel: 'form' });
    if (c.errors.length) throw new Error(c.errors.join('\n'));
    appendRows_(ot, [{ 'Message ID': 'M' + Utilities.getUuid().slice(0, 8), 'Brand ID': id, Brand: b.Brand, Step: 0, To: 'Form: ' + (contactRoute_(b).url || str_(b['Contact Page'])), Subject: '(web form)', Body: str_(body), Status: 'FORM SUBMITTED', Created: when, 'Sent At': when }]);
    patchRow_(bt, b, afterSend_(b, 0, when, s, 'Form')); log_('FORM SUBMITTED', b, 'You submitted it yourself on their site');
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

/* ---------- replies ---------- */
/** Who you're waiting on, and Gmail searches that would show their answers. You read them; the tool can't. */
function deskInbox() {
  var now = new Date(), s = settings_(), waiting = table_(SHEETS.BRANDS).rows.filter(function (b) { return AWAITING.indexOf(str_(b['Outreach Status'])) >= 0 && !toDate_(b['Date Replied']); });
  return out_({ searches: replySearches_(waiting), waiting: waiting.map(function (b) { return { id: b['Brand ID'], name: b.Brand, status: b['Outreach Status'], since: isoDay_(toDate_(b['Date Contacted'])), finished: isCloseOutDue_(b, now, s) }; }) });
}
/** Call this after you've read the inbox: brands whose sequence ran out become "No response". */
function deskCloseOut() {
  return locked_(function () {
    var t = table_(SHEETS.BRANDS), s = settings_(), now = new Date(), done = [];
    t.rows.forEach(function (b) { if (isCloseOutDue_(b, now, s)) { patchRow_(t, b, applyOutcome_(b, STATUS.NO_RESPONSE, '', now)); log_('CLOSED OUT', b, 'No answer after the full sequence'); done.push(b.Brand); } });
    return done;
  });
}

/* ---------- dashboard ---------- */
function dashboard_() {
  var brands = table_(SHEETS.BRANDS).rows, now = new Date(), s = computeStats_(brands, table_(SHEETS.OUTBOX).rows, table_(SHEETS.GIFTS).rows, now);
  var rows = [['OPERATION OPEN DOOR', '', ''], ['Updated', now, ''], ['', '', '']];
  Object.keys(s).forEach(function (k) { rows.push([k, s[k] === null ? 'n/a yet' : /rate$/.test(k) ? Math.round(s[k] * 1000) / 10 + '%' : s[k], '']); });
  rows.push(['', '', ''], ['WHAT\'S WORKING', 'Contacted', 'Replied / positive']);
  ['Template', 'Tier', 'Region'].forEach(function (dim) {
    var g = {}; brands.forEach(function (b) { if (!toDate_(b['Date Contacted']) || str_(b['Outreach Status']) === STATUS.BOUNCED) return; var k = dim + ': ' + (str_(b[dim]) || '?'); g[k] = g[k] || [0, 0, 0]; g[k][0]++; if (toDate_(b['Date Replied'])) g[k][1]++; if (str_(b['Response Type']) === 'Positive') g[k][2]++; });
    Object.keys(g).sort().forEach(function (k) { rows.push([k, g[k][0], g[k][1] + ' / ' + g[k][2]]); });
  });
  rows.push(['', '', ''], ['NUMBERS YOU CAN SAY ON CAMERA', '', '']); cameraLines_(s).forEach(function (l) { rows.push([l, '', '']); });
  return { rows: rows, stats: s };
}
function refreshDashboard() {
  var d = dashboard_(), sh = sheet_(SHEETS.DASH);
  sh.clearContents(); sh.getRange(1, 1, d.rows.length, 3).setValues(d.rows); sh.setColumnWidth(1, 300); sh.getRange(1, 1).setFontSize(16).setFontWeight('bold');
  return d.stats;
}
function deskNumbers() { return out_(dashboard_().rows.slice(3)); }

/* ---------- settings ---------- */
var SETTING_KIND = { 'TEST MODE': 'ON|OFF', 'Require mailing address': 'YES|NO', 'Include follower counts in first email': 'YES|NO', 'Follower counts checked on': 'date', 'Media kit or portfolio link': 'link',
  'Instagram followers': 'number', 'TikTok followers': 'number', 'Daily limit (first emails + follow-ups)': 'number', 'Follow-up 1 after (business days)': 'number', 'Follow-up 2 after (business days)': 'number', 'Close out after (business days)': 'number' };
function deskSettings() {
  var s = settings_();
  return out_(Object.keys(DEFAULT_SETTINGS).map(function (k) { var kind = SETTING_KIND[k] || 'text', v = s[k]; return { name: k, kind: kind, note: SETTING_NOTES[k] || '', value: kind === 'date' ? (toDate_(v) ? isoDay_(toDate_(v)) : '') : kind.indexOf('|') > 0 ? kind.split('|')[isYes_(v) ? 0 : 1] : str_(v) }; }));
}
function deskSaveSettings(values) {
  return locked_(function () {
    var clean = {}, sh = sheet_(SHEETS.SETTINGS), names = sh.getDataRange().getValues().map(function (r) { return str_(r[0]); });
    Object.keys(values).forEach(function (k) {
      if (!(k in DEFAULT_SETTINGS)) throw new Error('There is no setting called ' + k + '.');
      var kind = SETTING_KIND[k] || 'text', v = str_(values[k]).replace(/\s+/g, ' ');
      if (kind === 'number') { v = Number(v.replace(/,/g, '')); if (!str_(values[k]) || !(v >= 0) || v % 1) throw new Error(k + ' has to be a whole number.'); if (/limit|after/.test(k) && v < 1) throw new Error(k + ' has to be at least 1.'); if (/limit/.test(k) && v > HARD_DAILY_CAP) throw new Error('The daily limit can\'t go above ' + HARD_DAILY_CAP + '.'); }
      else if (kind === 'date') { if (v && !toDate_(v)) throw new Error(k + ' has to be a date.'); }
      else if (kind === 'link') { if (v && !/^https?:\/\//.test(v)) throw new Error(k + ' has to start with https://'); }
      else if (kind.indexOf('|') > 0) { if (kind.split('|').indexOf(v) < 0) throw new Error(k + ' has to be ' + kind.replace('|', ' or ') + '.'); }
      else if (!v && /^(Your name|Creator brand|Instagram handle)$/.test(k)) throw new Error(k + ' can\'t be empty.');
      clean[k] = v;
    });
    Object.keys(clean).forEach(function (k) { sh.getRange(names.indexOf(k) + 1, 2).setValue(safeCell_(clean[k])); });
    log_('SETTINGS', null, Object.keys(clean).join(', ')); return true;
  });
}
