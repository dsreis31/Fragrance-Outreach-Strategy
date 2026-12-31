/* ============================================================================
 * Runs the desk as one file in your browser. No Google sign-in, no permissions.
 * Keeps the tables in this browser's storage. Every action reads the saved data, works on a copy, and saves
 * only if the whole action succeeded.
 * ========================================================================== */
var KEY = 'opendoor.v1', ready = false;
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
  backup: function () { return backup_(readDb_().sheets); },
  backedUp: function () { var d = readDb_(); d.changes = 0; d.backedUp = new Date().toISOString(); writeDb_(d); },
  inspect: inspect_,
  restore: function (text) { inspect_(text); DB = { sheets: unpack_(JSON.stringify(JSON.parse(text).sheets)), changes: 0, backedUp: new Date().toISOString() }; setup(); writeDb_(DB); }
};
