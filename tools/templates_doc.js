// Writes docs/TEMPLATES.md from the real templates, so the doc can't drift from the tool.
const fs = require('fs'), path = require('path'), { boot } = require('../test/mock'), a = boot(), { TEMPLATES, FOLLOWUPS, REPLIES } = a.ctx;
const q = s => s.split('\n').map(l => '> ' + l).join('\n'), sub = s => s.replace(/\{\{(\w+)\}\}/g, '**{$1}**').replace(/\*\*\{name\}\*\*/g, 'Diogo').replace(/\*\*\{creator\}\*\*/g, 'DiogoScents').replace(/\*\*\{terms\}\*\*/g, 'If something is gifted, I say so on camera, and the opinion stays mine.');
let o = ['# Outreach templates', '', 'Generated from `src/templates.js` by `node tools/templates_doc.js`. **{hook}** is the personal opener, **{angle}** is the video idea. After the body, the tool adds one line with your follower counts (from Settings), the opt-out sentence, your signature and mailing address.', ''];
for (const t of Object.values(TEMPLATES)) o.push('## ' + t.label, '', '**Subjects:** ' + t.subjects.map(sub).join(' · '), '', q(sub(t.body)), '', '**If you have no idea written yet:** ' + sub(t.angle), '');
o.push('# Follow-ups', ''); for (const k of [1, 2]) o.push('## Follow-up ' + k, '', q(sub(FOLLOWUPS[k].body)), '');
o.push('# Answering replies', '', 'You send these yourself from Gmail.', ''); for (const [k, v] of Object.entries(REPLIES)) o.push('## ' + k, '', q(sub(v)), '');
fs.writeFileSync(path.join(__dirname, '../docs/TEMPLATES.md'), o.join('\n'));
