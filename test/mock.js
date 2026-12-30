// A strict stand-in for the Google services dist/OpenDoor.gs uses. Loads the real built file.
// GmailApp, MailApp, Session, ScriptApp and UrlFetchApp are missing on purpose: touching any of them would crash here,
// and would make Google ask for permissions that get the script blocked.
const fs = require('fs'), path = require('path'), vm = require('vm');
function boot(opts = {}) {
  const w = { now: new Date(2027, 0, 5, 10).getTime(), locked: false };
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { a.length ? super(...a) : super(w.now); } static now() { return w.now; } }
  // What Sheets does to a typed value.
  const store = v => {
    if (typeof v !== 'string') { if (v === undefined || v === null) return ''; return v; }
    if (v[0] === "'") return v.slice(1);
    if (v[0] === '=') throw new Error('LIVE FORMULA WRITTEN: ' + v);
    if (/^[+-]?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(v)) return Number(v);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return m ? new FakeDate(+m[1], m[2] - 1, +m[3]) : v;
  };
  const mkSheet = name => {
    const g = []; const cell = (r, c) => (g[r] && g[r][c] !== undefined ? g[r][c] : '');
    const sh = { name, g,
      getLastRow: () => { for (let r = g.length; r > 0; r--) if ((g[r - 1] || []).some(x => x !== '' && x !== undefined)) return r; return 0; },
      getLastColumn: () => Math.max(0, ...g.map(r => { for (let c = (r || []).length; c > 0; c--) if (r[c - 1] !== '' && r[c - 1] !== undefined) return c; return 0; })),
      getRange: (r, c, h = 1, wd = 1) => {
        if (r < 1 || c < 1 || h < 1 || wd < 1) throw new Error('Bad range on ' + name);
        const range = { getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: wd }, (_, j) => cell(r - 1 + i, c - 1 + j))),
          setValues: v => { if (v.length !== h || v.some(x => x.length !== wd)) throw new Error('setValues size mismatch on ' + name); v.forEach((row, i) => row.forEach((x, j) => { (g[r - 1 + i] = g[r - 1 + i] || [])[c - 1 + j] = store(x); })); return range; },
          setValue: x => { (g[r - 1] = g[r - 1] || [])[c - 1] = store(x); return range; } };
        ['setFontWeight', 'setBackground', 'setFontColor', 'setFontSize'].forEach(k => range[k] = () => range); return range;
      },
      getDataRange: () => sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())),
      appendRow: row => { const r = sh.getLastRow(); g[r] = row.map(store); }, clearContents: () => { g.length = 0; } };
    ['setFrozenRows', 'setFrozenColumns', 'setColumnWidth'].forEach(k => sh[k] = () => sh); return sh;
  };
  const sheets = opts.sheets || {};
  const ss = opts.standalone ? null : { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mkSheet(n)), getUrl: () => 'https://sheet' };
  const ui = { alert: () => {}, ButtonSet: { OK: 1 }, createMenu: () => { const m = { addItem: () => m, addSeparator: () => m, addToUi: () => {} }; return m; }, showModelessDialog: () => {} };
  const ctx = { Date: FakeDate, console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ui, flush: () => {} },
    LockService: { getDocumentLock: () => ({ tryLock: () => (w.locked ? false : (w.locked = true)), releaseLock: () => { w.locked = false; } }) },
    Utilities: { getUuid: () => require('crypto').randomUUID() },
    HtmlService: { createHtmlOutput: h => ({ setWidth: () => ({ setHeight: () => h }) }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist/OpenDoor.gs'), 'utf8'), ctx);
  const hasDate = v => Object.prototype.toString.call(v) === '[object Date]' || (v && typeof v === 'object' && Object.values(v).some(hasDate));
  // google.script.run: private names are unreachable and Date return values arrive as null.
  const run = (fn, ...a) => { if (/_$/.test(fn)) throw new Error('private function'); const r = ctx[fn](...JSON.parse(JSON.stringify(a))); if (hasDate(r)) throw new Error(fn + ' returned a Date'); return r === undefined ? null : JSON.parse(JSON.stringify(r)); };
  const set = (k, v) => { const row = sheets.Settings.g.find(r => r[0] === k); if (!row) throw new Error('no setting ' + k); row[1] = v; };
  const brand = name => ctx.table_('Brands').rows.find(b => b.Brand === name);
  return { w, ctx, run, set, brand, sheets, days: n => { w.now += n * 864e5; } };
}
module.exports = { boot };
