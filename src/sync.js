/* ============================================================================
 * Runs the desk as a private page on your Claude account. Saves one record per brand
 * (its details, emails and gifts together), so a change is saved whole or not at all
 * and two devices working on different brands can't overwrite each other.
 * Only brands you've touched are saved; the rest come from the list in this file.
 * ========================================================================== */
var BASE, docs = {}, db = null, dead = '', queue = Promise.resolve(), running = false, inbox = {}, logged = [], SESSION = Math.random().toString(36).slice(2, 10);
var READS = ['deskLoad', 'deskOpen', 'deskGenerate', 'deskReply', 'deskCheck', 'deskExport', 'deskInbox', 'deskNumbers', 'deskSettings'];
var opened, isOpen = new Promise(function (r) { opened = r; });

/* ---------- tables <-> records ---------- */
function plain_(o) { return JSON.parse(pack_(o)); }
/** Same text for the same content, whatever order the keys come back in. */
function same_(v) { return JSON.stringify(v, function (k, x) { return x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce(function (o, y) { o[y] = x[y]; return o; }, {}) : x; }); }
function objects_(name) { return table_(name).rows.map(function (r) { var o = {}; COLS[name].forEach(function (c) { if (r[c] !== '' && r[c] !== undefined && r[c] !== null) o[c] = r[c]; }); return o; }); }
function records_() {
  var out = {}, at = function (r) { return out['brands/' + r['Brand ID']]; };
  objects_(SHEETS.BRANDS).forEach(function (r) { out['brands/' + r['Brand ID']] = { row: r, messages: [], gifts: [] }; });
  objects_(SHEETS.OUTBOX).forEach(function (r) { if (at(r)) at(r).messages.push(r); });
  objects_(SHEETS.GIFTS).forEach(function (r) { if (at(r)) at(r).gifts.push(r); });
  var values = {}; DB.sheets.Settings.slice(1).forEach(function (r) { if (r[0] in DEFAULT_SETTINGS) values[r[0]] = r[1]; }); out['meta/settings'] = { values: values };
  Object.keys(out).forEach(function (k) { out[k] = plain_(out[k]); });
  return out;
}
function tables_(saved) {
  DB = { sheets: unpack_(BASE.sheets) };
  var all = Object.assign({}, BASE.records, saved), line = function (name, o) { return COLS[name].map(function (c) { return o[c] === undefined ? '' : o[c]; }); };
  var brands = Object.keys(all).filter(function (k) { return k.indexOf('brands/') === 0; }).sort(function (a, b) { return a.length - b.length || (a < b ? -1 : 1); }).map(function (k) { return unpack_(JSON.stringify(all[k])); });
  var when = function (c) { return function (a, b) { return (toDate_(a[c]) || 0) - (toDate_(b[c]) || 0); }; }, flat = function (f) { return brands.reduce(function (l, b) { return l.concat(b[f] || []); }, []); };
  DB.sheets.Brands = [COLS.Brands.slice()].concat(brands.map(function (b) { return line('Brands', b.row); }));
  DB.sheets.Outbox = [COLS.Outbox.slice()].concat(flat('messages').sort(when('Created')).map(function (r) { return line('Outbox', r); }));
  DB.sheets.Gifts = [COLS.Gifts.slice()].concat(flat('gifts').sort(when('Date Received')).map(function (r) { return line('Gifts', r); }));
  var v = unpack_(JSON.stringify(all['meta/settings'].values)); DB.sheets.Settings.forEach(function (r) { if (r[0] in v) r[1] = v[r[0]]; });
  DB.sheets.Log = [COLS.Log.slice()];
}

/* ---------- saving ---------- */
function pause_(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function status_(text, bad) { var e = document.getElementById('sync'); if (e) { e.hidden = false; e.textContent = text; e.className = bad ? 'bad' : ''; } }
function limit_(p, ms) { return Promise.race([p, pause_(ms).then(function () { throw { code: 'timeout' }; })]); }
function why_(e) {
  if (e && e.code === 'quota_exceeded') return 'That wasn\'t saved: your storage is full. Back up, then ask for help.';
  if (e && (e.code === 'revoked' || e.code === 'not_granted')) return 'That wasn\'t saved: this page lost its connection. Reload it.';
  return 'Couldn\'t confirm that was saved. Check your connection, then reload before trying again.';
}
/** Writing the same record twice is harmless, so a hiccup is simply retried. */
function put_(path, data, tries) {
  var ref = db.doc(path);
  return limit_(data ? ref.set(data) : ref.delete(), 20000).catch(function (e) {
    if ((tries || 0) < 4 && e && (e.code === 'unavailable' || e.code === 'resource_exhausted')) return pause_(700 * Math.pow(2, tries || 0) + Math.random() * 400).then(function () { return put_(path, data, (tries || 0) + 1); });
    throw e;
  });
}
function step_(list, f) { return list.reduce(function (p, x) { return p.then(function () { return f(x); }); }, Promise.resolve()); }
/** Your activity log: one record per day and visit. If it can't be saved, your work still is. */
function writeLog_() { if (!logged.length) return; var day = isoDay_(new Date()); db.doc('log/' + day + '-' + SESSION).set({ entries: plain_(logged.filter(function (r) { return isoDay_(r[0]) === day; })) }).catch(function () {}); }

/* ---------- running an action ---------- */
function brandOf_(id) { if (docs['brands/' + id] || BASE.records['brands/' + id]) return 'brands/' + id; return Object.keys(docs).filter(function (k) { return (docs[k].messages || []).some(function (m) { return m['Message ID'] === id; }); })[0]; }
/** Before changing a brand, get the newest copy in case the other device just did something. */
function newest_(id) {
  var path = brandOf_(id); if (!path) return Promise.resolve();
  return limit_(db.doc(path).get(), 12000).then(function (s) { if (s.metadata && s.metadata.fromCache) throw { code: 'unavailable' }; if (s.exists) docs[path] = JSON.parse(JSON.stringify(s.data())); else delete docs[path]; });
}
function run_(fn, args) {
  var reads = READS.indexOf(fn) >= 0;
  return isOpen.then(function () { if (dead) throw new Error(dead); if (reads) return; status_('Saving'); return newest_(args[0]).catch(function (e) { throw new Error('Nothing was changed: this page can\'t reach your saved data right now. Check your connection and try again.'); }); }).then(function () {
    tables_(docs); var before = records_(), out = PUBLIC[fn].apply(null, JSON.parse(JSON.stringify(args))); out = out === undefined ? null : out;
    if (reads) return out;
    var after = records_(), changed = Object.keys(after).filter(function (k) { return same_(after[k]) !== same_(before[k]); });
    logged = logged.concat(DB.sheets.Log.slice(1));
    return step_(changed, function (k) { return put_(k, after[k]).then(function () { docs[k] = after[k]; }); }).then(function () { writeLog_(); return out; }, function (e) { throw new Error(why_(e)); });
  }).then(function (x) { if (!reads) status_('Saved to your account'); return x; }, function (e) { if (!reads) status_(dead ? 'Not connected' : 'Saved to your account', !!dead); throw e; });
}
/** One action at a time. Changes from the other device wait until it's done. */
function next_(f) { var p = queue.then(function () { running = true; return f(); }); queue = p.catch(function () {}).then(function () { running = false; take_(); }); return p; }
function runner_(ok, bad) {
  var r = { withSuccessHandler: function (h) { return runner_(h, bad); }, withFailureHandler: function (h) { return runner_(ok, h); } };
  Object.keys(PUBLIC).forEach(function (fn) { r[fn] = function () { var args = [].slice.call(arguments); next_(function () { return run_(fn, args); }).then(function (x) { if (ok) ok(x); }, function (e) { if (bad) bad(e); }); }; });
  return r;
}

/* ---------- changes from your other devices ---------- */
function take_() {
  if (running) return; var hit = [];
  Object.keys(inbox).forEach(function (col) {
    var now = inbox[col]; delete inbox[col];
    Object.keys(docs).filter(function (k) { return k.indexOf(col + '/') === 0 && !now[k]; }).concat(Object.keys(now)).forEach(function (k) {
      if (same_(docs[k]) === same_(now[k])) return;
      if (now[k]) docs[k] = now[k]; else delete docs[k]; hit.push(k.split('/')[1]);
    });
  });
  if (hit.length && isLive && window.onRemote) window.onRemote(hit);
}
var isLive = false;
function listen_() {
  var got = {}, slow = setTimeout(function () { if (!isLive) { status_('Not connected', true); var w = document.getElementById('work'); if (w) w.innerHTML = '<p>Still trying to reach your saved data. Check your connection. This page will load by itself when it gets through.</p>'; } }, 10000);
  ['brands', 'meta'].forEach(function (col) {
    db.collection(col).limit(1000).onSnapshot(function (s) {
      if (s.metadata.fromCache || s.metadata.hasPendingWrites) return;   // Wait for the real, saved version.
      var now = {}; s.docs.forEach(function (d) { now[col + '/' + d.id] = JSON.parse(JSON.stringify(d.data())); }); inbox[col] = now; got[col] = true;
      take_(); if (got.brands && got.meta && !isLive) { clearTimeout(slow); status_('Saved to your account'); isLive = true; opened(); }
    }, function (e) { dead = 'This page lost its connection to your saved data. Reload it.'; status_('Not connected', true); clearTimeout(slow); opened(); });
  });
}

/* ---------- start ---------- */
DB = { sheets: {} }; setup(); BASE = { sheets: pack_(DB.sheets), records: records_() };
var use_ = function (name) { try { return Promise.resolve(window.claude && window.claude.use ? window.claude.use(name) : null).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } }, downloads = use_('downloads');
use_('db').then(function (d) { db = d; if (d) return listen_(); dead = 'Your saved data isn\'t available here. Open this page on claude.ai or in the Claude app while you\'re signed in.'; status_('Not connected', true); opened(); });
window.google = { script: { run: runner_() } };
window.LOCAL = {
  synced: true,
  status: function () { return { changes: 0 }; },
  backedUp: function () {},
  inspect: inspect_,
  save: function (name, text) { return downloads.then(function (d) { if (!d) throw new Error('Files can\'t be saved from here. Open this page in Chrome on your computer.'); return d.save({ filename: name, data: text }); }).catch(function (e) { throw new Error(e && e.code === 'declined' ? 'Not saved: you cancelled the download.' : e && e.code ? 'That couldn\'t be saved from here. Try this page in Chrome on your computer.' : e.message); }); },
  backup: function () {
    return next_(function () { return isOpen.then(function () { if (dead) throw new Error(dead); return db.collection('log').limit(1000).get(); }).then(function (s) {
      tables_(docs); var rows = []; s.docs.forEach(function (d) { rows = rows.concat(unpack_(JSON.stringify(d.data().entries || []))); }); rows.sort(function (a, b) { return a[0] - b[0]; });
      DB.sheets.Log = DB.sheets.Log.concat(rows); refreshDashboard(); return backup_(DB.sheets);
    }); });
  },
  /** Saves the backup's brands and settings, and clears anything here that isn't in it. */
  restore: function (text) {
    inspect_(text);
    return next_(function () { return isOpen.then(function () {
      if (dead) throw new Error(dead);
      DB = { sheets: unpack_(JSON.stringify(JSON.parse(text).sheets)) }; setup(); var want = records_(), log = DB.sheets.Log.slice(1), days = {};
      var sets = Object.keys(want).filter(function (k) { return same_(want[k]) !== same_(docs[k] || BASE.records[k]); }), gone = Object.keys(docs).filter(function (k) { return !want[k]; });
      log.forEach(function (r) { var d = toDate_(r[0]); if (d) (days[isoDay_(d)] = days[isoDay_(d)] || []).push(r); });
      return step_(sets, function (k) { return put_(k, want[k]).then(function () { docs[k] = want[k]; }); }).then(function () { return step_(gone, function (k) { return put_(k, null).then(function () { delete docs[k]; }); }); })
        .then(function () { return step_(Object.keys(days), function (d) { return put_('log/' + d + '-restored', { entries: plain_(days[d]) }); }); })
        .catch(function (e) { throw new Error(why_(e) + ' Part of the backup may be missing. It\'s safe to bring it in again.'); });
    }); });
  }
};
