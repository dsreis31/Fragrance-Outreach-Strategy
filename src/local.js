/* ============================================================================
 * Runs the desk as one file in your browser. No Google sign-in, no permissions.
 * It gives app.js the few spreadsheet calls it uses, and keeps the tables in this
 * browser's storage. Every action reads the saved data, works on a copy, and saves
 * only if the whole action succeeded.
 * ========================================================================== */
var KEY = 'opendoor.v1', DB = null, ready = false;
var SpreadsheetApp = { getActiveSpreadsheet: function () { return { getSheetByName: function (n) { return DB.sheets[n] ? localSheet_(DB.sheets[n]) : null; }, insertSheet: function (n) { return localSheet_(DB.sheets[n] = []); } }; }, flush: function () {} };
var LockService = { getDocumentLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };   // One action runs start to finish before the next.
var Utilities = { getUuid: function () { return Array.from(crypto.getRandomValues(new Uint8Array(8)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); } };
function localSheet_(g) {
  var filled = function (x) { return x !== '' && x !== undefined && x !== null; }, chain = {};
  ['setFontWeight', 'setBackground', 'setFontColor', 'setFontSize'].forEach(function (k) { chain[k] = function () { return this; }; });
  var put = function (r, c, v) { while (g.length < r) g.push([]); g[r - 1][c - 1] = v === undefined || v === null ? '' : typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; };
  var sh = {
    getLastRow: function () { for (var r = g.length; r > 0; r--) if ((g[r - 1] || []).some(filled)) return r; return 0; },
    getLastColumn: function () { return g.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 0); },
    getRange: function (r, c, h, w) {
      h = h || 1; w = w || 1; var range = Object.create(chain);
      range.getValues = function () { var out = []; for (var i = 0; i < h; i++) { var row = g[r - 1 + i] || [], o = []; for (var j = 0; j < w; j++) { var x = row[c - 1 + j]; o.push(x === undefined || x === null ? '' : x); } out.push(o); } return out; };
      range.setValues = function (v) { v.forEach(function (row, i) { row.forEach(function (x, j) { put(r + i, c + j, x); }); }); return range; };
      range.setValue = function (x) { put(r, c, x); return range; };
      return range;
    },
    getDataRange: function () { return sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())); },
    appendRow: function (row) { var r = sh.getLastRow() + 1; row.forEach(function (x, j) { put(r, j + 1, x); }); },
    clearContents: function () { g.length = 0; }
  };
  ['setFrozenRows', 'setFrozenColumns', 'setColumnWidth'].forEach(function (k) { sh[k] = function () { return sh; }; });
  return sh;
}
function pack_(sheets) { return JSON.stringify(sheets, function (k, v) { return isDate_(this[k]) ? { $date: this[k].getTime() } : v; }); }
function unpack_(text) { return JSON.parse(text, function (k, v) { return v && typeof v === 'object' && typeof v.$date === 'number' ? new Date(v.$date) : v; }); }
function store_() { try { return window.localStorage; } catch (e) { throw new Error('This page can\'t save anything here. Download the file to your computer and open it in Chrome.'); } }
function readDb_() {
  var raw = store_().getItem(KEY); if (!raw) return { sheets: {}, changes: 0, backedUp: null };
  try { var d = JSON.parse(raw); return { sheets: unpack_(d.sheets), changes: Number(d.changes) || 0, backedUp: d.backedUp || null }; }
  catch (e) { throw new Error('Your saved data can\'t be read. Nothing has been deleted. Click Back up and restore your latest backup.'); }
}
function writeDb_(d) {
  try { store_().setItem(KEY, JSON.stringify({ sheets: pack_(d.sheets), changes: d.changes, backedUp: d.backedUp })); }
  catch (e) { throw new Error('That wasn\'t saved: the browser\'s storage is full or turned off. Back up now.'); }
}
function runLocal_(fn, args) {
  DB = readDb_();
  var first = !ready; if (first) setup();   // Also adds any columns a newer version of this file needs.
  // The dashboard is recalculated from the other tables, so it doesn't count as a change.
  var look = function () { var s = Object.assign({}, DB.sheets); delete s.Dashboard; return pack_(s); }, before = look();
  var out = PUBLIC[fn].apply(null, JSON.parse(JSON.stringify(args)));
  var changed = look() !== before; if (changed) DB.changes++;
  if (changed || first) { writeDb_(DB); ready = true; }
  return out === undefined ? null : out;
}
function runner_(ok, bad) {
  var r = { withSuccessHandler: function (h) { return runner_(h, bad); }, withFailureHandler: function (h) { return runner_(ok, h); } };
  Object.keys(PUBLIC).forEach(function (fn) { r[fn] = function () { var args = [].slice.call(arguments); setTimeout(function () { var x; try { x = runLocal_(fn, args); } catch (e) { return bad && bad(e); } if (ok) ok(x); }, 0); }; });
  return r;
}
window.google = { script: { run: runner_() } };
window.LOCAL = {
  status: function () { var d = readDb_(); return { changes: d.changes, backedUp: d.backedUp }; },
  backup: function () { return JSON.stringify({ app: 'Operation Open Door', version: 1, saved: new Date().toISOString(), sheets: JSON.parse(pack_(readDb_().sheets)) }); },
  backedUp: function () { var d = readDb_(); d.changes = 0; d.backedUp = new Date().toISOString(); writeDb_(d); },
  /** Reads a backup without saving it, so you can see what you're about to replace. */
  inspect: function (text) {
    var d; try { d = JSON.parse(text); } catch (e) { throw new Error('That isn\'t an Open Door backup file.'); }
    if (d.app !== 'Operation Open Door' || !d.sheets || ['Brands', 'Outbox', 'Gifts', 'Settings', 'Log'].some(function (n) { return !Array.isArray(d.sheets[n]) || !d.sheets[n].length || !d.sheets[n].every(Array.isArray); })) throw new Error('That isn\'t a complete Open Door backup file.');
    return { saved: String(d.saved).slice(0, 10), brands: d.sheets.Brands.length - 1, messages: d.sheets.Outbox.length - 1 };
  },
  restore: function (text) { LOCAL.inspect(text); DB = { sheets: unpack_(JSON.stringify(JSON.parse(text).sheets)), changes: 0, backedUp: new Date().toISOString() }; setup(); writeDb_(DB); }
};
