// A strict stand-in for the Google services dist/OpenDoor.gs uses. Loads the real built file.
const fs = require('fs'), path = require('path'), vm = require('vm');
function boot(opts = {}) {
  const w = { now: new Date(2027, 0, 5, 10).getTime(), me: 'diogo@example.com', quota: 100, threads: [], drafts: [], mail: [], triggers: [], failSend: false, replyAllTo: 'brand', seq: 0x18e1000000 };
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
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = mkSheet(n)), getUrl: () => 'https://sheet' };
  const mkMsg = (th, o) => ({ ...o, id: 'm' + (++w.seq), getThread: () => th, getFrom: () => o.from, getTo: () => o.to, getCc: () => o.cc || '', getSubject: () => o.subject, getPlainBody: () => o.body, getDate: () => new FakeDate(o.date), isDraft() { return this.draft; } });
  const mkThread = () => { const th = { id: (++w.seq).toString(16).replace(/[a-f]/, 'e'), msgs: [], getId: () => th.id, getMessages: () => th.msgs.filter(m => !m.gone),
    createDraftReplyAll: body => mkDraft(th, w.replyAllTo === 'brand' ? th.msgs[0].to : w.me + ', ' + th.msgs[0].to, 'Re: ' + th.msgs[0].subject, body) }; w.threads.push(th); return th; };
  const mkDraft = (th, to, subject, body) => {
    const m = mkMsg(th, { from: 'Diogo <' + w.me + '>', to, subject, body, date: w.now, draft: true }); th.msgs.push(m);
    const d = { getId: () => 'r-' + m.id, getMessage: () => m, deleteDraft: () => { m.gone = true; }, send: () => { if (w.failSend) throw new Error('Service invoked too many times'); m.draft = false; m.date = w.now; m.getDate = () => new FakeDate(m.date); w.mail.push({ to, subject, body }); w.quota--; return m; } };
    w.drafts.push(d); return d; };
  const ui = { alert: () => {}, ButtonSet: { OK: 1 }, createMenu: () => { const m = { addItem: () => m, addSeparator: () => m, addToUi: () => {} }; return m; }, showModelessDialog: () => {} };
  const ctx = { Date: FakeDate, console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ui, flush: () => {} },
    LockService: { getDocumentLock: () => ({ tryLock: () => (w.locked ? false : (w.locked = true)), releaseLock: () => { w.locked = false; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => w.me }) }, Utilities: { getUuid: () => require('crypto').randomUUID() },
    MailApp: { getRemainingDailyQuota: () => w.quota, sendEmail: (to, subject, body) => w.mail.push({ to, subject, body, notice: true }) },
    GmailApp: { createDraft: (to, s, b) => mkDraft(mkThread(), to, s, b), getThreadById: id => w.threads.find(t => t.id === id && t.getMessages().length) || null, getAliases: () => [],
      search: q => { const a = /from:\((.+?)\)/.exec(q)[1].toLowerCase(); return w.threads.filter(t => t.getMessages().some(m => m.from.toLowerCase().includes(a))); } },
    HtmlService: { createHtmlOutput: h => ({ setWidth: () => ({ setHeight: () => h }) }) },
    ScriptApp: { getProjectTriggers: () => w.triggers, deleteTrigger: t => w.triggers.splice(w.triggers.indexOf(t), 1), newTrigger: f => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => w.triggers.push({ getHandlerFunction: () => f }) }) }) }) }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist/OpenDoor.gs'), 'utf8'), ctx);
  const hasDate = v => Object.prototype.toString.call(v) === '[object Date]' || (v && typeof v === 'object' && Object.values(v).some(hasDate));
  // google.script.run: private names are unreachable and Date return values arrive as null.
  const run = (fn, ...a) => { if (/_$/.test(fn)) throw new Error('private function'); const r = ctx[fn](...JSON.parse(JSON.stringify(a))); if (hasDate(r)) throw new Error(fn + ' returned a Date'); return r === undefined ? null : JSON.parse(JSON.stringify(r)); };
  const set = (k, v) => { const row = sheets.Settings.g.find(r => r[0] === k); if (!row) throw new Error('no setting ' + k); row[1] = v; };
  const brand = name => ctx.table_('Brands').rows.find(b => b.Brand === name);
  const incoming = (th, from, subject, body) => { th.msgs.push(mkMsg(th, { from, to: w.me, subject, body, date: w.now, draft: false })); };
  return { w, ctx, run, set, brand, sheets, incoming, mkThread, days: n => { w.now += n * 864e5; } };
}
module.exports = { boot };
