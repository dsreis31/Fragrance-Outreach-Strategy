/* ============================================================================
 * Stands in for the few spreadsheet calls app.js uses, so the same logic runs in
 * a web page. DB.sheets holds the tables; local.js and sync.js decide where they live.
 * ========================================================================== */
var DB = null;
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
/** Reads a backup without saving it, so you can see what you're about to replace. */
function inspect_(text) {
    var d; try { d = JSON.parse(text); } catch (e) { throw new Error('That isn\'t an Open Door backup file.'); }
    if (d.app !== 'Operation Open Door' || !d.sheets || ['Brands', 'Outbox', 'Gifts', 'Settings', 'Log'].some(function (n) { return !Array.isArray(d.sheets[n]) || !d.sheets[n].length || !d.sheets[n].every(Array.isArray); })) throw new Error('That isn\'t a complete Open Door backup file.');
    return { saved: String(d.saved).slice(0, 10), brands: d.sheets.Brands.length - 1, messages: d.sheets.Outbox.length - 1 };
}
function backup_(sheets) { return JSON.stringify({ app: 'Operation Open Door', version: 1, saved: new Date().toISOString(), sheets: JSON.parse(pack_(sheets)) }); }
