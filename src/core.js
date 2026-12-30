/* ============================================================================
 * OPERATION OPEN DOOR: core logic
 * No Google services in this file, so all of it runs under Node tests.
 * ========================================================================== */

var BRAND_COLS = ['Brand ID','List','Brand','Country','Region','Category','Tier','Size','Parent / Licensee','Website','Instagram','TikTok','LinkedIn',
  'Contact Page','General Email','PR Email','Influencer Email','Contact Name','Contact Title','Contact Source URL','Contact Status',
  'Program Status','Program URL','US Evidence','Positioning','Notable Fragrances','Recent Launch','Intl Distribution','Creator Evidence',
  'Content Fit','Relationship Value','Priority Score','Template','Hook','Hook Source URL','Angle','Notes',
  'Outreach Status','Date Contacted','Channel','Follow-up Stage','Next Follow-up','Date Replied','Response Type','Response Notes',
  'PR List Date','Gifted Date','Gift Count','Paid Date','Do Not Contact','Last Updated'];
var OUTBOX_COLS = ['Message ID','Brand ID','Brand','Step','To','Subject','Body','Status','Approved Hash','Created','Approved At','Sent At','Error','Settings Used'];
var LOG_COLS = ['When','Action','Brand ID','Brand','Detail'];
var GIFT_COLS = ['Gift ID','Brand ID','Brand','Product','Date Received','Est. Retail Value (USD)','Relationship Type','Disclosure To Use','Content Status','Content URL','Thank-you Sent','Notes'];

var STATUS = { NEW:'New', CONTACTED:'Contacted', FU1:'Follow-up 1 sent', FU2:'Follow-up 2 sent', REPLIED:'Replied - needs review', INTERESTED:'Interested',
  NOT_INTERESTED:'Not interested', NO_RESPONSE:'No response', PR_LIST:'PR list added', GIFTED:'Product gifted', PAID:'Paid collaboration',
  LONG_TERM:'Long-term relationship', DNC:'Do not contact', BOUNCED:'Bounced' };
var OUTCOMES = [STATUS.REPLIED, STATUS.INTERESTED, STATUS.NOT_INTERESTED, STATUS.NO_RESPONSE, STATUS.PR_LIST, STATUS.GIFTED, STATUS.PAID, STATUS.LONG_TERM, STATUS.BOUNCED, STATUS.DNC];
var AWAITING = [STATUS.CONTACTED, STATUS.FU1, STATUS.FU2];

var DEFAULT_SETTINGS = {
  'Your name':'Diogo', 'Creator brand':'DiogoScents', 'Instagram handle':'@DiogoScents', 'TikTok handle':'',
  'Instagram followers':4000, 'TikTok followers':1200, 'Follower counts checked on':'',
  'Include follower counts in first email':'YES', 'Media kit or portfolio link':'',
  'Mailing address (footer)':'', 'Require mailing address':'YES',
  'TEST MODE':'ON', 'Daily limit (first emails + follow-ups)':10,
  'Follow-up 1 after (business days)':7, 'Follow-up 2 after (business days)':8, 'Close out after (business days)':10
};
var HARD_DAILY_CAP = 20;   // Far under Gmail's own limit, on purpose.

var DISCLOSURES = {
  'Unsolicited gift':'Gifted by {brand}. I didn\'t ask for it, and they didn\'t ask me to post.',
  'Sent after my PR request':'Gifted by {brand} after I reached out to them. Not paid, and nothing was promised in return.',
  'Sent with coverage expected':'Ad. {brand} sent me this free in exchange for a post. The opinion is still mine.',
  'Paid sponsorship':'Ad. Paid partnership with {brand}. (Turn on the platform\'s paid partnership label too.)',
  'Affiliate':'I earn a commission from {brand} if you buy through my link.'
};

/* ---------- small helpers ---------- */
function str_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v); }
function toDate_(v) {
  if (isDate_(v)) return new Date(v.getTime());
  var s = str_(v); if (!s) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  var d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(s);
  return isNaN(d) ? null : d;
}
function dayKey_(d) { return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
function isoDay_(d) { var k = String(dayKey_(d)); return k.slice(0,4) + '-' + k.slice(4,6) + '-' + k.slice(6); }
function addBusinessDays_(date, n) {
  var d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
  return d;
}
function isYes_(v) { return v === true || /^(yes|y|true|on|1)$/i.test(str_(v)); }
function isEmail_(v) { return /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[a-z]{2,}$/i.test(str_(v)); }
/** Stops imported text from turning into a live formula. */
function safeCell_(v) { return typeof v === 'string' && /^\s*[=+\-@]/.test(v) && !/^@[\w.]+$/.test(v) ? "'" + v : v; }
function hash_(s) { var a = 5381, b = 52711; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return 'h' + (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length; }
function messageHash_(to, subject, body) { return hash_([str_(to).toLowerCase(), subject, body].join('\u0001')); }

/* ---------- duplicates ---------- */
function brandKey_(name) {
  var full = str_(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '');
  var tight = function (s) { return s.replace(/[^a-z0-9\u0080-\uffff]/g, ''); };
  var core = tight(full.replace(/\b(parfums?|perfumes?|perfumery|parfumeurs?|parfumerie|fragrances?|official|co|ltd|llc|inc)\b/g, ' '));
  return core.length >= 3 ? core : tight(full);
}
function siteKey_(url) {
  var h = str_(url).toLowerCase().replace(/^https?:\/\//, '').split(/[\/?#]/)[0];
  return h.replace(/^(www|us|usa|uk|eu|int|en|shop|global|uae|ae|sa|ksa|in)\./, '');
}

/* ---------- CSV ---------- */
function parseCsv_(text) {
  text = String(text).replace(/^\uFEFF/, '');
  var rows = [], row = [], cell = '', q = false;
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  rows = rows.filter(function (r) { return r.some(function (x) { return str_(x) !== ''; }); });
  if (!rows.length) return [];
  var head = rows[0].map(str_);
  return rows.slice(1).map(function (r) { var o = {}; head.forEach(function (h, j) { if (h) o[h] = str_(r[j]); }); return o; });
}
function toCsv_(cols, objs) {
  var q = function (v) { v = isDate_(v) ? isoDay_(v) : v === null || v === undefined ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [cols].concat(objs.map(function (o) { return cols.map(function (c) { return o[c]; }); })).map(function (r) { return r.map(q).join(','); }).join('\n') + '\n';
}

/**
 * Works out what an import would do. Never overwrites a filled cell.
 * Returns {add:[], fill:[{id,patch}], skipped:[], flagged:[], errors:[]}
 */
function planImport_(existing, incoming) {
  var out = { add: [], fill: [], skipped: [], flagged: [], errors: [] };
  var byName = {}, bySite = {}, maxId = 0;
  existing.forEach(function (b) {
    byName[brandKey_(b.Brand)] = b;
    if (siteKey_(b.Website)) bySite[siteKey_(b.Website)] = b;
    var m = /^B(\d+)$/.exec(str_(b['Brand ID'])); if (m) maxId = Math.max(maxId, +m[1]);
  });
  var PROTECTED = { 'Brand ID':1, 'Outreach Status':1, 'Date Contacted':1, 'Follow-up Stage':1, 'Next Follow-up':1, 'Date Replied':1, 'Response Type':1, 'Do Not Contact':1, 'Last Updated':1, 'Priority Score':1 };
  incoming.forEach(function (r, i) {
    var name = str_(r.Brand);
    if (!name) { out.errors.push('Row ' + (i + 2) + ': no Brand name'); return; }
    ['General Email','PR Email','Influencer Email'].forEach(function (f) {
      if (str_(r[f]) && !isEmail_(r[f])) { out.errors.push(name + ': "' + r[f] + '" in ' + f + ' is not an email address, left blank'); r[f] = ''; }
      if (str_(r[f]) && !str_(r['Contact Source URL'])) { out.errors.push(name + ': ' + f + ' has no Contact Source URL, left blank'); r[f] = ''; }
    });
    var hit = byName[brandKey_(name)];
    if (hit) {
      var patch = {};
      BRAND_COLS.forEach(function (c) { if (!PROTECTED[c] && str_(hit[c]) === '' && str_(r[c]) !== '') patch[c] = r[c]; });
      // A "Confirmed" tick only ever comes from a person using the desk.
      delete patch['Contact Status'];
      if (Object.keys(patch).length && hit['Brand ID']) { out.fill.push({ id: hit['Brand ID'], brand: hit.Brand, patch: patch }); Object.keys(patch).forEach(function (c) { hit[c] = patch[c]; }); }
      else out.skipped.push(name + ' (already listed as ' + hit.Brand + ')');
      return;
    }
    var rec = {}; BRAND_COLS.forEach(function (c) { rec[c] = PROTECTED[c] ? '' : str_(r[c]); });
    rec['Brand ID'] = 'B' + ('00' + (++maxId)).slice(-Math.max(3, String(maxId).length));
    rec['Outreach Status'] = STATUS.NEW;
    if (!rec.List) rec.List = 'Expansion';
    if (!rec.Template) rec.Template = guessTemplate_(rec);
    if (rec['Contact Status'] !== 'Closed') rec['Contact Status'] = contactRoute_(rec).kind === 'none' ? 'Needs research' : 'Found - confirm';
    if (!rec['Program Status']) rec['Program Status'] = 'Unknown';
    rec['Priority Score'] = scoreBrand_(rec);
    var site = siteKey_(rec.Website), twin = site && bySite[site];
    if (twin) { rec.Notes = (rec.Notes ? rec.Notes + ' ' : '') + 'Same website as ' + twin.Brand + ': check whether it is a sub-brand.'; out.flagged.push(name + ' shares a website with ' + twin.Brand); }
    out.add.push(rec); byName[brandKey_(name)] = rec; if (site && !twin) bySite[site] = rec;
  });
  return out;
}

/* ---------- contact route + scoring ---------- */
function contactRoute_(b) {
  if (str_(b['Influencer Email'])) return { kind: 'email', type: 'Influencer inbox', to: str_(b['Influencer Email']) };
  // If a brand runs a creator form, use the door it built for this before the press desk.
  if (str_(b['Program Status']) === 'Open' && str_(b['Program URL'])) return { kind: 'form', type: 'Creator program or form', url: str_(b['Program URL']) };
  if (str_(b['PR Email'])) return { kind: 'email', type: 'Press / PR inbox', to: str_(b['PR Email']) };
  if (str_(b['General Email'])) return { kind: 'email', type: 'General inbox', to: str_(b['General Email']) };
  if (str_(b['Contact Page'])) return { kind: 'form', type: 'Contact page', url: str_(b['Contact Page']) };
  return { kind: 'none', type: 'No route yet' };
}
function scoreBrand_(b) {
  var prog = str_(b['Program Status']) || 'Unknown';
  if (prog === 'Closed') return 0;
  var s = str_(b['Influencer Email']) ? 25 : str_(b['PR Email']) ? 20 : prog === 'Open' ? 18 : str_(b['General Email']) ? 12 : str_(b['Contact Page']) ? 8 : 0;
  s += { 'Open': 20, 'Mentions creators': 14, 'Not yet eligible': 4 }[prog] || 6;
  s += { 'Independent': 20, 'Established': 12, 'Multinational': 4 }[str_(b.Size)] || 8;
  s += str_(b['US Evidence']) ? 10 : 3;
  s += str_(b['Recent Launch']) || str_(b.Template) === 'USEXPANSION' ? 5 : 0;
  var n = function (v) { v = Number(v); return v >= 1 && v <= 5 ? v : 3; };
  return s + 2 * n(b['Content Fit']) + 2 * n(b['Relationship Value']);
}
function guessTemplate_(b) {
  if (str_(b['Program Status']) === 'Open' || str_(b['Influencer Email'])) return 'PROGRAM';
  if (str_(b.Category) === 'Designer') return 'DESIGNER';
  if (/gulf/i.test(str_(b.Region))) return 'GULF';
  if (/asia/i.test(str_(b.Region))) return 'ASIA';
  return str_(b.Size) === 'Independent' ? 'INDIE' : 'NICHE';
}

/* ---------- writing checks ---------- */
var BANNED = [
  [/small (creator|influencer|account|following|audience)|only have [\d.,k]+ followers/i, 'apologizes for your size'],
  [/so grateful if you/i, 'begs'], [/i deserve/i, 'sounds entitled'], [/please consider me/i, 'begs'], [/love all (of )?your (products|fragrances|perfumes)/i, 'generic flattery'],
  [/hope this (email|message) finds you/i, 'filler'], [/reaching out to express/i, 'filler'], [/aligns? perfectly with my/i, 'AI-sounding'], [/create amazing content/i, 'AI-sounding'],
  [/in exchange for a (positive|good|great|glowing) review|guarantee(d)? (a )?(positive|good|great) (review|coverage)/i, 'promises a positive review']
];
var SOFT = [
  [/\b(I own|I wear|I've worn|I've been wearing|I've tried|I tried|my signature|my favou?rite|I've loved|longtime fan|lifelong)\b/i, 'says you own, wear or love something. Keep it only if it is true.'],
  [/\b(elevate|unlock|leverage|synergy|passionate about|thrilled|delve|seamless|game.?changer)\b/i, 'uses a word people associate with AI pitches'],
  [/\bfree (product|perfume|bottle|fragrance|stuff)/i, 'says "free product". "Samples" or "discovery set" reads better.'],
  [/!.*!/s, 'has more than one exclamation mark']
];
/** Follower numbers in the text must not beat the ones in Settings. */
function followerClaims_(text, settings) {
  var max = Math.max(Number(settings['Instagram followers']) || 0, Number(settings['TikTok followers']) || 0);
  var total = (Number(settings['Instagram followers']) || 0) + (Number(settings['TikTok followers']) || 0), bad = [];
  var re = /(\d[\d,.]*)\s*(k|m)?\b(?=[^.\n]{0,25}\b(followers|people|audience|community)\b|\s+(?:on|people on)\s+(?:Instagram|TikTok))/gi, m;
  while ((m = re.exec(text))) {
    var n = parseFloat(m[1].replace(/,/g, '')) * (/k/i.test(m[2] || '') ? 1e3 : /m/i.test(m[2] || '') ? 1e6 : 1);
    var limit = /combined|together|total|across/i.test(text) ? total : max;
    if (n >= 500 && n > limit) bad.push(m[0]);
  }
  return bad;
}

/**
 * The single gate every message passes through. ctx:
 * {now, brands, sentToday, gmailRemaining, message:{Step,To,Subject,Body,Approved Hash}}
 * errors block sending; warnings are shown and left to you.
 */
function checkMessage_(brand, msg, settings, ctx) {
  var errors = [], warnings = [], step = Number(msg.Step) || 0, status = str_(brand['Outreach Status']) || STATUS.NEW;
  var subject = str_(msg.Subject), body = str_(msg.Body), all = subject + '\n' + body, to = str_(msg.To).toLowerCase();
  var now = ctx.now || new Date();

  // Who
  if (isYes_(brand['Do Not Contact']) || status === STATUS.DNC) errors.push('This brand is marked Do not contact.');
  if (str_(brand['Program Status']) === 'Closed') errors.push('This brand publicly says it does not take creator pitches.');
  if (/^germany$/i.test(str_(brand.Country)) && ctx.channel !== 'form') errors.push('German law generally requires consent before a promotional email, even to a business. Use their contact form instead.');
  if (ctx.channel !== 'form') {
    if (!to) errors.push('No email address on file.');
    else if (!isEmail_(to)) errors.push('"' + to + '" is not a valid single email address.');
    else if ([brand['Influencer Email'], brand['PR Email'], brand['General Email']].map(function (e) { return str_(e).toLowerCase(); }).indexOf(to) < 0) errors.push('The address does not match any address saved for this brand.');
    if (str_(brand['Contact Status']) !== 'Confirmed') errors.push('Contact not confirmed. Open the source page, check the address is there, then tick Confirm.');
  }

  // When
  if (step === 0) {
    if (toDate_(brand['Date Contacted'])) errors.push('You already sent this brand a first message.');
    if (ctx.channel !== 'form') (ctx.brands || []).forEach(function (o) {
      var d = toDate_(o['Date Contacted']);
      if (o['Brand ID'] !== brand['Brand ID'] && d && to && str_(o['Channel']) === 'Email' && contactRoute_(o).to && contactRoute_(o).to.toLowerCase() === to && now - d < 30 * 864e5)
        errors.push('Same inbox as ' + o.Brand + ', which you emailed on ' + isoDay_(d) + '. Wait 30 days, or mention both brands in that thread.');
    });
    if (/^\s*(re|fwd?)\s*:/i.test(subject)) errors.push('A first email can\'t start with "Re:" or "Fwd:". That pretends there was an earlier conversation.');
  } else {
    var due = toDate_(brand['Next Follow-up']), stage = Number(brand['Follow-up Stage']) || 0;
    if (toDate_(brand['Date Replied'])) errors.push('They already replied. Answer them in Gmail instead of sending a follow-up.');
    else if (AWAITING.indexOf(status) < 0) errors.push('Follow-ups only go to brands you are waiting on. Status is "' + status + '".');
    else if (stage >= 2) errors.push('Two follow-ups is the limit.');
    else if (step !== stage + 1) errors.push('The next follow-up for this brand is number ' + (stage + 1) + '.');
    else if (!due || dayKey_(due) > dayKey_(now)) errors.push('This follow-up isn\'t due until ' + (due ? isoDay_(due) : 'a date is set') + '.');
  }
  if (ctx.channel !== 'form') {
    var cap = Math.min(HARD_DAILY_CAP, Number(settings['Daily limit (first emails + follow-ups)']) || 10);
    if ((ctx.sentToday || 0) >= cap) errors.push('Daily limit reached (' + cap + '). Pick this up tomorrow.');
  }

  // What
  if (!subject && ctx.channel !== 'form') errors.push('Subject is empty.');
  if (body.length < 40) errors.push('Body is empty or too short.');
  if (/\[\[|\]\]|\{\{|\}\}/.test(all)) errors.push('There is still a [[blank]] to fill in.');
  BANNED.forEach(function (p) { var m = p[0].exec(all); if (m) errors.push('"' + m[0] + '" ' + p[1] + '. Rewrite it.'); });
  followerClaims_(all, settings).forEach(function (c) { errors.push('"' + c.trim() + '" is higher than the follower counts in Settings.'); });
  if (ctx.channel !== 'form') {
    if (!/(won't write again|won't email again|stop writing|not the right fit)/i.test(body)) errors.push('The opt-out sentence is missing. Keep "just say so and I won\'t write again."');
    if (isYes_(settings['Require mailing address'])) {
      var addr = str_(settings['Mailing address (footer)']);
      if (!addr && isYes_(settings['TEST MODE'])) warnings.push('No mailing address in Settings yet. Fine for a test. Real emails stay blocked until you add one or turn the requirement off.');
      else if (!addr) errors.push('Add a mailing address in Settings (US CAN-SPAM rule), or turn the requirement off there.');
      else if (body.indexOf(addr) < 0) errors.push('The mailing address from Settings is missing from the footer.');
    }
  }
  var said = /\b([\d,]+) followers on Instagram(?: and ([\d,]+) on TikTok)?/.exec(body), num = function (x) { return Number(str_(x).replace(/,/g, '')); };
  if (said && (num(said[1]) !== Number(settings['Instagram followers']) || (said[2] && num(said[2]) !== Number(settings['TikTok followers'])))) warnings.push('The follower counts here don\'t match Settings.');
  var kit = str_(settings['Media kit or portfolio link']), home = str_(settings['Mailing address (footer)']);
  if (kit && body.indexOf(kit) < 0) warnings.push('Your media kit link from Settings isn\'t in this message.');
  if (home && ctx.channel !== 'form' && !isYes_(settings['Require mailing address']) && body.indexOf(home) < 0) warnings.push('Your mailing address from Settings isn\'t in this message.');
  SOFT.forEach(function (p) { var m = p[0].exec(all); if (m) warnings.push('"' + (m[0].length > 40 ? '!' : m[0]) + '" ' + p[1]); });
  var words = body.split(/\s+/).length; if (words > 230) warnings.push(words + ' words. Aim for under 200.');
  if (subject.length > 70) warnings.push('The subject is ' + subject.length + ' characters and may get cut off on a phone.');
  if (subject && subject === subject.toUpperCase() && /[A-Z]{4}/.test(subject)) warnings.push('The subject is all caps.');
  if (step === 0 && str_(brand.Brand) && all.toLowerCase().indexOf(str_(brand.Brand).replace(/\s*\(.*\)$/, '').toLowerCase()) < 0) warnings.push('The brand name never appears. Is this the right draft?');
  if (step === 0 && isYes_(settings['Include follower counts in first email'])) {
    var chk = toDate_(settings['Follower counts checked on']);
    if (!chk || now - chk > 30 * 864e5) warnings.push('Follower counts in Settings are over 30 days old or undated. Update them.');
  }
  return { errors: errors, warnings: warnings };
}
function approvalError_(msg) {
  if (!str_(msg['Approved Hash'])) return 'Not approved yet.';
  if (str_(msg['Approved Hash']) !== messageHash_(msg.To, msg.Subject, msg.Body)) return 'The text changed after you approved it. Read it again and approve.';
  return '';
}

/* ---------- state changes (return a patch; the caller writes it) ---------- */
function afterSend_(brand, step, when, settings, channel) {
  var p = { 'Last Updated': when }, days = function (k, d) { return Math.max(1, Number(settings[k]) || d); };
  if (step === 0) {
    p['Date Contacted'] = when; p.Channel = channel; p['Outreach Status'] = STATUS.CONTACTED; p['Follow-up Stage'] = 0;
    // A form can't be followed up in-thread, so it only gets a close-out date.
    p['Next Follow-up'] = channel === 'Email' ? addBusinessDays_(when, days('Follow-up 1 after (business days)', 7)) : '';
  } else {
    p['Follow-up Stage'] = step; p['Outreach Status'] = step === 1 ? STATUS.FU1 : STATUS.FU2;
    p['Next Follow-up'] = step === 1 ? addBusinessDays_(when, days('Follow-up 2 after (business days)', 8)) : '';
  }
  return p;
}
function applyOutcome_(brand, outcome, note, when) {
  if (OUTCOMES.indexOf(outcome) < 0) throw new Error('Unknown outcome: ' + outcome);
  var p = { 'Outreach Status': outcome, 'Next Follow-up': '', 'Last Updated': when };
  if (note) p['Response Notes'] = (str_(brand['Response Notes']) ? str_(brand['Response Notes']) + '\n' : '') + isoDay_(when) + ': ' + note;
  if (outcome === STATUS.NO_RESPONSE) return p;
  if (outcome === STATUS.BOUNCED) { p['Contact Status'] = 'Needs research'; return p; }
  if (outcome === STATUS.DNC) { p['Do Not Contact'] = 'YES'; return p; }
  if (!toDate_(brand['Date Replied'])) p['Date Replied'] = when;
  p['Response Type'] = outcome === STATUS.NOT_INTERESTED ? 'Negative' : outcome === STATUS.REPLIED ? 'Unread' : 'Positive';
  if (outcome === STATUS.PR_LIST && !toDate_(brand['PR List Date'])) p['PR List Date'] = when;
  if (outcome === STATUS.GIFTED && !toDate_(brand['Gifted Date'])) p['Gifted Date'] = when;
  if (outcome === STATUS.PAID && !toDate_(brand['Paid Date'])) p['Paid Date'] = when;
  return p;
}
/* ---------- Gmail links (the tool never touches your mailbox; you open these yourself) ---------- */
function composeLink_(to, subject, body) {
  return 'https://mail.google.com/mail/?view=cm&fs=1&tf=1' + (to ? '&to=' + encodeURIComponent(to) : '') + '&su=' + encodeURIComponent(str_(subject)) + '&body=' + encodeURIComponent(str_(body));
}
function searchLink_(q) { return 'https://mail.google.com/mail/#search/' + encodeURIComponent(q); }
/** Where an answer could come from: the address you wrote to, or anyone at the brand's own domain. */
function senders_(brand) {
  var to = (contactRoute_(brand).to || '').toLowerCase(), host = to.split('@')[1] || '', out = [];
  if (to) out.push(/^(gmail|googlemail|outlook|hotmail|yahoo|icloud|me|aol|proton|protonmail|qq|163|naver)\./.test(host) ? to : host);
  var site = siteKey_(brand.Website); if (site && out.indexOf(site) < 0) out.push(site);
  return out;
}
/** Gmail searches that together cover every brand you're waiting on, 20 at a time so no search gets too long. */
function replySearches_(brands) {
  var out = [];
  for (var i = 0; i < brands.length; i += 20) {
    var from = []; brands.slice(i, i + 20).forEach(function (b) { senders_(b).forEach(function (x) { if (from.indexOf(x) < 0) from.push(x); }); });
    out.push(searchLink_('in:anywhere newer_than:90d from:(' + from.concat('mailer-daemon').join(' OR ') + ')'));
  }
  return out;
}
/** Two unanswered follow-ups, then enough quiet time, becomes "No response". */
function isCloseOutDue_(brand, now, settings) {
  var wait = Number(settings['Close out after (business days)']) || 10, st = str_(brand['Outreach Status']), last = toDate_(brand['Last Updated']);
  if (toDate_(brand['Date Replied']) || !last) return false;
  if (st === STATUS.FU2) return dayKey_(addBusinessDays_(last, wait)) <= dayKey_(now);
  if (st === STATUS.CONTACTED && str_(brand.Channel) === 'Form') return dayKey_(addBusinessDays_(toDate_(brand['Date Contacted']), wait * 2)) <= dayKey_(now);
  return false;
}
function isFollowUpDue_(b, now) {
  var d = toDate_(b['Next Follow-up']);
  return !!d && dayKey_(d) <= dayKey_(now) && AWAITING.indexOf(str_(b['Outreach Status'])) >= 0 && !toDate_(b['Date Replied']) && !isYes_(b['Do Not Contact']) && (Number(b['Follow-up Stage']) || 0) < 2;
}

/* ---------- dashboard ---------- */
function computeStats_(brands, outbox, gifts, now) {
  var has = function (c) { return function (b) { return !!toDate_(b[c]); }; }, n = function (f) { return brands.filter(f).length; };
  var bounced = function (b) { return str_(b['Outreach Status']) === STATUS.BOUNCED; };
  var reached = brands.filter(function (b) { return has('Date Contacted')(b) && !bounced(b); });
  var r = function (f) { return reached.filter(f).length; };
  var positive = function (b) { return str_(b['Response Type']) === 'Positive'; };
  var pr = function (b) { return has('PR List Date')(b) || has('Gifted Date')(b) || (positive(b) && [STATUS.INTERESTED, STATUS.LONG_TERM].indexOf(str_(b['Outreach Status'])) >= 0); };
  var rate = function (x) { return reached.length ? x / reached.length : null; };
  var s = {
    'Brands researched': n(function (b) { return ['Found - confirm','Confirmed','Closed'].indexOf(str_(b['Contact Status'])) >= 0; }),
    'Brands still needing research': n(function (b) { return ['Found - confirm','Confirmed','Closed'].indexOf(str_(b['Contact Status'])) < 0; }),
    'Contacts you confirmed': n(function (b) { return str_(b['Contact Status']) === 'Confirmed'; }),
    'Brands contacted': reached.length,
    'Bounced': n(bounced),
    'Emails awaiting approval': outbox.filter(function (m) { return m.Status === 'DRAFT'; }).length,
    'Approved, waiting for you to send': outbox.filter(function (m) { return m.Status === 'APPROVED'; }).length,
    'Emails sent': outbox.filter(function (m) { return m.Status === 'SENT'; }).length,
    'Replies received': r(has('Date Replied')),
    'Replies you still need to read': r(function (b) { return str_(b['Outreach Status']) === STATUS.REPLIED; }),
    'Positive replies': r(positive),
    'Negative replies': r(function (b) { return str_(b['Response Type']) === 'Negative'; }),
    'PR opportunities': r(pr),
    'Paid opportunities': r(has('Paid Date')),
    'Brands that sent products': n(has('Gifted Date')),
    'Gifted products received': gifts.filter(function (g) { return ['Paid sponsorship','Affiliate'].indexOf(str_(g['Relationship Type'])) < 0; }).length,
    'Follow-ups due': n(function (b) { return isFollowUpDue_(b, now); })
  };
  s['Response rate'] = rate(s['Replies received']);
  s['Positive response rate'] = rate(s['Positive replies']);
  s['Gift conversion rate'] = rate(r(has('Gifted Date')));
  return s;
}
function cameraLines_(s) {
  var c = s['Brands contacted'], pct = function (x) { return Math.round(x * 100) + '%'; }, one = function (n, a, b) { return n + ' ' + (n === 1 ? a : b); };
  if (!c) return ['I haven\'t contacted a single brand yet. That changes this week.'];
  var out = ['I\'ve contacted ' + one(c, 'brand', 'brands') + '. ' + s['Replies received'] + ' answered, ' + s['Positive replies'] + ' said yes to something, ' + s['Negative replies'] + ' said no.'];
  out.push(one(s['Brands that sent products'], 'brand has', 'brands have') + ' sent me fragrance: ' + one(s['Gifted products received'], 'product', 'products') + ' in total.');
  out.push(c < 30 ? 'That\'s too few to talk about percentages honestly, so I won\'t yet.' : 'That\'s a ' + pct(s['Response rate']) + ' response rate and a ' + pct(s['Positive response rate']) + ' yes rate. It\'s my account and my emails, not a rule for everyone.');
  return out;
}
