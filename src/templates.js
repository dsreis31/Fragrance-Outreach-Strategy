/* ============================================================================
 * Templates. {{slots}} are filled from the brand record. A missing opener
 * becomes a [[blank]], and the send gate refuses anything with a [[blank]].
 * ========================================================================== */
var ME = 'I\'m {{name}}. I run {{creator}}, where I make short videos about fragrance and the people who wear it';
var TEMPLATES = {
  INDIE: { label: 'Independent niche house',
    subjects: ['{{brand}} on DiogoScents', 'A video idea for {{brand}}', 'Introducing {{brand}} to people here'],
    body: '{{hook}}\n\n' + ME + ': why we reach for what we reach for, what a smell brings back, and which houses more people should know. I\'m in the US with Brazilian roots, and finding houses my audience hasn\'t met yet is the part I like most.\n\n{{angle}}\n\nDo you send samples or a discovery set to creators? If so, I\'d like to spend real time with {{brand}} and make something out of it. {{terms}}',
    angle: 'The video I\'d make: one house most people here haven\'t heard of, one scent, and the story that made me stop on it.' },
  NICHE: { label: 'Established niche house',
    subjects: ['Creator introduction: {{creator}} x {{brand}}', '{{brand}}: a story I\'d like to tell', 'For your creator or press list'],
    body: '{{hook}}\n\n' + ME + '. Less "top five for date night," more why a scent says something about the person who picked it.\n\n{{angle}}\n\nYou already have plenty of reviews. What I can add is a reason for someone who has never heard of {{brand}} to care before they smell it. If you keep a press or creator list for samples and new releases, I\'d like to be on it. {{terms}}',
    angle: 'The video I\'d make: what choosing {{brand}} says about someone, using one scent as the example.' },
  GULF: { label: 'Middle Eastern house',
    subjects: ['{{brand}} for a US fragrance audience', 'US creator introduction: {{creator}}', 'Telling the {{brand}} story in the US'],
    body: '{{hook}}\n\n' + ME + '. I\'m based in the US. A lot of the conversation here about Middle Eastern perfume stops at price and what it smells similar to. I think that skips the interesting part: the houses, the way people layer, and how fragrance fits into hospitality and daily life.\n\n{{angle}}\n\nWho on your team handles creators in the US? I\'d like to feature {{brand}}, starting with whichever scent you think represents the house best. If you send PR or samples to creators, I\'m interested. {{terms}}',
    angle: 'The video I\'d make: {{brand}} on its own terms, with no "smells like" comparison anywhere in it.' },
  ASIA: { label: 'Emerging Asian house',
    subjects: ['Introducing {{brand}} to a US audience', '{{brand}} from {{country}}, for people here', 'A US creator who\'d like to cover {{brand}}'],
    body: '{{hook}}\n\n' + ME + '. I\'m in the US with Brazilian roots, and I look for houses outside the usual France and Italy conversation. Fragrance from {{country}} is still new to most people here.\n\n{{angle}}\n\nIf reaching people in the US matters to you, I\'d be glad to help introduce {{brand}}. Do you ship samples or a discovery set to creators here? If shipping perfume to the US is complicated, tell me what\'s easiest and I\'ll work around it. {{terms}}',
    angle: 'The video I\'d make: what perfume from {{country}} is doing that we aren\'t paying attention to, with {{brand}} as the way in.' },
  DESIGNER: { label: 'Designer / multinational',
    subjects: ['Creator introduction: fragrance, US', '{{brand}} fragrance: creator introduction', 'US fragrance creator for your list'],
    body: '{{hook}}\n\n' + ME + '. I\'m based in the US. For bigger names, I\'m interested in what people already believe about a scent, and whether it\'s true.\n\n{{angle}}\n\nI know creator work often runs through an agency or a platform. If that\'s how {{brand}} does it, where should I apply? If you keep a seeding list for fragrance launches, I\'d like to be on it. {{terms}}',
    angle: 'The video I\'d make: everyone has an opinion about {{brand}}. I\'d ask my audience for theirs, then go smell it again.' },
  PROGRAM: { label: 'Brand with a creator / PR program',
    subjects: ['Creator introduction: {{creator}}', '{{creator}} for your creator program', 'Fragrance creator, with a specific idea'],
    body: '{{hook}}\n\n' + ME + ': what we reach for, why, and what it says about us. I\'m based in the US. You invite creators to get in touch, so here\'s a real idea instead of a media kit.\n\n{{angle}}\n\nI\'d like to be part of your gifting or creator program. Tell me what you need from me and how you like to work. {{terms}}',
    angle: 'The video I\'d make: one {{brand}} scent, one specific kind of person it belongs to, and no list of notes.' },
  NOPROGRAM: { label: 'No visible creator program',
    subjects: ['Who handles creators at {{brand}}?', 'A quick question for {{brand}}', '{{creator}}, a fragrance creator with a question'],
    body: '{{hook}}\n\n' + ME + '. I\'m based in the US. I couldn\'t find a creator contact on your site, so I\'m starting here.\n\n{{angle}}\n\nCould you point me to whoever looks after press or creators? If that\'s you, here\'s the short version: I\'d like to feature {{brand}}, and a sample or discovery set would let me do it properly. {{terms}}',
    angle: 'The video I\'d make: a short, honest introduction to {{brand}} for people who have never heard the name.' },
  LAUNCH: { label: 'New launch',
    subjects: ['{{launch}}: a video idea', 'About {{launch}}', 'Covering {{launch}} on {{creator}}'],
    body: '{{hook}}\n\n' + ME + '. I\'m based in the US, and I like covering a launch through the story behind it, while people are still deciding whether to care.\n\n{{angle}}\n\nAre you sending samples of {{launch}} to creators? If the first round is already out, I\'d still like to be on the list for the next one. {{terms}}',
    angle: 'The video I\'d make: what {{launch}} is about, in under a minute, for someone who has never heard of {{brand}}.' },
  FOUNDER: { label: 'Founder-led / one perfumer',
    subjects: ['A note about {{brand}}', 'I\'d like to tell people about {{brand}}', 'The person behind {{brand}}'],
    body: '{{hook}}\n\n' + ME + ': memory, identity, why a smell can put you back in a room. Houses with a real person behind them are the ones I most want people to know about.\n\n{{angle}}\n\nIf you send samples to creators, I\'d like to try the scent you\'re proudest of, not the bestseller. If that\'s not in the budget right now, a few questions by email would still give me plenty to work with. {{terms}}',
    angle: 'The video I\'d make: the person behind {{brand}}, and the one decision in the perfume only they would have made.' },
  USEXPANSION: { label: 'Expanding in the US',
    subjects: ['{{brand}} in the US', 'A US creator for {{brand}}', 'Helping people here discover {{brand}}'],
    body: '{{hook}}\n\n' + ME + '. I live in the US, so I hear how people here talk about fragrance: what they know, what they assume, and which names they\'ve never come across.\n\n{{angle}}\n\nAre you working with US creators yet? I\'d like to be one of the early ones. A discovery set, or the one scent you want Americans to know first, would be a good start. {{terms}}',
    angle: 'The video I\'d make: your first {{brand}}, and where someone in the US should start.' }
};
var FOLLOWUPS = {
  1: { subjects: ['Re: {{original}}'],
    body: 'Following up on my note about {{brand}}. The idea was a short video, and it\'s still one I\'d like to make.\n\nIs there someone on your side who handles creators or samples? A name is all I need.' },
  2: { subjects: ['Re: {{original}}'],
    body: 'Last note from me on this. If the timing is off, no problem. I\'ll keep an eye on what {{brand}} does next.\n\nIf you do work with creators later on, I\'d be glad to hear from you.' }
};
var REPLIES = {
  'They\'re interested': 'Thanks for getting back to me. I\'m glad this landed with the right person.\n\nBefore we talk about products: what are you focused on over the next couple of months? A launch, a scent that deserves more attention, people in the US who don\'t know you yet? I\'d rather build the idea around that than guess.\n\nOn my side, everything gifted is disclosed and the opinion is mine. If that works for you, tell me how you usually like to do this.',
  'They declined': 'Thanks for telling me, I appreciate a straight answer. I\'ll leave it there. Good luck with what\'s coming next.',
  'They asked for my numbers': 'Sure. As of {{countdate}}, I\'m at {{igcount}} followers on Instagram and {{ttcount}} on TikTok. I\'ve attached screenshots from my insights so you\'re looking at the real thing: [[reach, views and audience location from your own analytics]].\n\nHappy to answer anything else.',
  'They want guaranteed or positive coverage': 'I\'d like to make this work, so here\'s how I handle it. I can commit to trying it properly and to telling people it was gifted. I can\'t promise a positive review, because then my recommendation isn\'t worth anything to you either.\n\nIf you need a guaranteed post, that\'s a paid project and I\'m open to it. It would be labeled as an ad. Want me to send over what that could look like?',
  'They offered paid work': 'I\'m interested, thank you. Could you send me the deliverables, the timeline, usage rights (where and for how long), any exclusivity, and the budget you have in mind? It would be labeled as a paid partnership.\n\nOnce I have that, I\'ll come back with a clear yes or a clear question.',
  'The product arrived': 'It got here safely, thank you. I\'m going to wear it for a while before I say anything, so I have something real to say. I\'ll send you the link when it\'s up.',
  'They only offer affiliate or a discount': 'Thanks for the offer. I only share links for things I\'ve spent time with, so I\'d want to try it first. Would a sample or discovery set be possible? If I like it, I\'m open to talking about an affiliate setup, disclosed as one.'
};

function fill_(text, map) { return text.replace(/\{\{(\w+)\}\}/g, function (m, k) { return map[k] === undefined || map[k] === '' ? m : map[k]; }); }
function count_(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function displayBrand_(b) { return str_(b.Brand).replace(/\s*\(.*\)\s*$/, ''); }

/** Every piece of a message that comes from Settings. Saved with each draft, so it can be swapped when Settings change. */
function settingsText_(settings, step, form) {
  var name = str_(settings['Your name']), creator = str_(settings['Creator brand']), ig = str_(settings['Instagram handle']), tt = str_(settings['TikTok handle']), counts = '';
  if (!step && isYes_(settings['Include follower counts in first email'])) {
    counts = 'For reference, I\'m at about ' + count_(settings['Instagram followers']) + ' followers on Instagram' + (Number(settings['TikTok followers']) ? ' and ' + count_(settings['TikTok followers']) + ' on TikTok' : '') + '.';
    if (ig) counts += ' The work is at instagram.com/' + ig.replace(/^@/, '') + '.';
  }
  var sign = [name, creator + (ig ? ' | Instagram ' + ig : '') + (tt ? ' | TikTok ' + tt : ''), str_(settings['Media kit or portfolio link']), form ? '' : str_(settings['Mailing address (footer)'])].filter(Boolean).join('\n');
  return { name: name, creator: creator, counts: counts, sign: sign };
}
/**
 * Brings an unsent email up to date with Settings and leaves everything else you wrote alone.
 * used = the settingsText_ it was saved with, or null for a draft saved before that was recorded.
 */
function refreshText_(subject, body, used, now) {
  if (used && JSON.stringify(used) === JSON.stringify(now)) return { subject: subject, body: body };
  var parts = body.split(/\n{2,}/), old = used || { name: now.name, creator: now.creator, counts: null, sign: null }, COUNTS = '\u0001', SIGN = '\u0002';
  if (old.counts !== now.counts) {
    var at = parts.findIndex(function (p) { return p === old.counts || /^For reference, I'm at about [\d,]+ followers on Instagram/.test(p); });
    if (at >= 0) parts[at] = parts[at].replace(/^For reference, I'm at about [\d,]+ followers on Instagram(?: and [\d,]+ on TikTok)?\.(?: The work is at instagram\.com\/[\w.]+\.)?/, COUNTS);
    else if (old.counts === '') { at = parts.findIndex(function (p) { return /won't write again/.test(p); }); parts.splice(at < 0 ? parts.length - 1 : at, 0, COUNTS); }   // Just switched on. If you deleted the line yourself, it stays deleted.
  }
  if (old.sign !== now.sign) for (var i = parts.length - 1; i > 0; i--) {
    var lines = parts[i].split('\n').map(function (l) { return l.trim(); });
    if (lines[0] !== old.name || !lines[1] || lines[1].indexOf(old.creator) !== 0) continue;
    var known = (old.sign || '').split('\n').concat(now.sign.split('\n'));
    parts[i] = [SIGN].concat(lines.slice(2).filter(function (l) { return l && known.indexOf(l) < 0; })).join('\n'); break;   // Lines you added stay.
  }
  var rename = function (t) {
    [['creator', old.creator, now.creator], ['name', old.name, now.name]].forEach(function (r) { if (r[1] && r[1] !== r[2]) t = t.replace(new RegExp('(^|[^\\w@/])' + r[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\w)', 'g'), function (m, before) { return before + r[2]; }); });
    return t;
  };
  var text = parts.map(function (p) { return rename(p).replace(COUNTS, function () { return now.counts; }).replace(SIGN, function () { return now.sign; }).trim(); }).filter(Boolean).join('\n\n');
  return { subject: rename(subject), body: text };
}

/** Returns {template, subjects:[...], body}. variant picks which subject goes first. */
function generateMessage_(brand, settings, opts) {
  opts = opts || {};
  var step = Number(opts.step) || 0, form = opts.channel === 'form', name = displayBrand_(brand);
  var key = opts.template || str_(brand.Template) || guessTemplate_(brand);
  if (!TEMPLATES[key]) throw new Error('Unknown template: ' + key);
  var t = TEMPLATES[key], person = str_(brand['Contact Name']).split(/\s+/)[0];
  var launch = str_(brand['Recent Launch']).split(/[(;,]/)[0].trim();
  var map = { brand: name, country: str_(brand.Country), launch: launch || 'your new release', name: str_(settings['Your name']), creator: str_(settings['Creator brand']),
    original: str_(opts.originalSubject) || 'my note about ' + name,
    terms: 'If something is gifted, I say so on camera, and the opinion stays mine.' };
  map.hook = str_(brand.Hook) || '[[Write one or two sentences only ' + name + ' could receive. Start here: ' + (str_(brand['Contact Page']) || str_(brand.Website) || 'their About page') + ']]';
  map.angle = str_(brand.Angle) || fill_(t.angle, map);
  var mine = settingsText_(settings, step, form);
  var src = step ? FOLLOWUPS[step] : t;
  if (!src) throw new Error('There is no follow-up number ' + step + '.');
  var parts = ['Hi ' + (person || name + ' team') + ',', fill_(src.body, map)];
  if (mine.counts) parts.push(mine.counts);
  // Only a general inbox needs this. A press desk is already the right person, and two templates ask it themselves.
  var close = !step && contactRoute_(brand).type === 'General inbox' && ['GULF', 'NOPROGRAM'].indexOf(key) < 0 ? 'If someone else handles this, I\'d appreciate being pointed their way. ' : '';
  if (!form) parts.push(close + 'If it\'s not for you, just say so and I won\'t write again.');
  parts.push(mine.sign);
  var subs = src.subjects.map(function (s) { return fill_(s, map); }), v = (Number(opts.variant) || 0) % subs.length;
  return { template: key, label: step ? 'Follow-up ' + step : t.label, subjects: subs.slice(v).concat(subs.slice(0, v)), body: parts.join('\n\n') };
}
