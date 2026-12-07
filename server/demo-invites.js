'use strict';
/* Made-up e-invitations for the demo account (mobile 00000000): read-only, same shape as the dashboard's hostView
   (cavaraty server/invites.js), so /invitations?id=DEMO-1 and DEMO-5 show a full page to customers. */
const DAY = 86400000, KW = 3 * 3600000;
const kwTs = (day, hm) => { const [h, m] = hm.split(':').map(Number); return Date.parse(day + 'T00:00:00Z') + h * 3600000 + m * 60000 - KW; };
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const arNum = (n) => String(n); // English digits (Ali)
const arDate = (day) => { const x = new Date(day + 'T00:00:00Z'); return AR_DAYS[x.getUTCDay()] + ' ' + arNum(x.getUTCDate()) + ' ' + AR_MONTHS[x.getUTCMonth()] + ' ' + arNum(x.getUTCFullYear()); };

const FIRST = ['أم خالد', 'نورة', 'مريم', 'دانة', 'سارة', 'هيا', 'فاطمة', 'شيخة', 'لولوة', 'منيرة', 'العنود', 'غدير', 'بشاير', 'دلال', 'أم فهد', 'جود', 'رهف', 'ريم', 'حصة', 'نوف', 'أم ناصر', 'شهد', 'لطيفة', 'مها', 'أم يوسف', 'بدور', 'عائشة', 'أسماء', 'وضحة', 'أم سالم'];
const LAST = ['العلي', 'الصالح', 'الكندري', 'الرشيد', 'المطيري', 'العنزي', 'الفهد', 'العتيبي', 'الشمري', 'الهاجري', 'العجمي', 'الرومي', 'البدر', 'الغانم', 'السعد', 'الخالد', 'الحمد', 'الدوسري', 'المري', 'الصباح'];
const PRE = ['99', '66', '55', '50', '97', '65', '69', '51', '60', '94'];

function rng(seed) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; }

function guestsFor(cfg) {
  const r = rng(cfg.seed), out = [], used = new Set();
  const name = () => { for (;;) { const n = FIRST[Math.floor(r() * FIRST.length)] + ' ' + LAST[Math.floor(r() * LAST.length)]; if (!used.has(n)) { used.add(n); return n; } } };
  const phone = () => '965' + PRE[Math.floor(r() * PRE.length)] + String(100000 + Math.floor(r() * 899999));
  let i = 0;
  cfg.groups.forEach(([state, count, by, side]) => {
    for (let k = 0; k < count; k++) {
      const allowed = 1 + Math.floor(r() * 4), g = { id: 'g' + (++i), name: name(), phone: phone(), allowed, side: side || '', by: by || '', state, count: 0, sent: {}, read: false, inside: 0, replaces: '', replacedBy: '', at: cfg.addedAt - Math.floor(r() * 5 * DAY) };
      if (['invited', 'yes', 'no'].includes(state)) { g.sent.invite = cfg.inviteAt; g.read = state !== 'invited' || r() > 0.4; }
      if (state === 'yes') { g.count = Math.max(1, allowed - (r() > 0.7 ? 1 : 0)); if (cfg.passAt) g.sent.pass = cfg.passAt; }
      if (state === 'invited' && cfg.r1At) g.sent.r1 = cfg.r1At;
      out.push(g);
    }
  });
  if (cfg.replaced && out.length > 3) { const a = out.find((g) => g.state === 'no'), b = out.find((g) => g.state === 'yes' && g.by === ''); if (a && b) { b.replaces = a.id; a.replacedBy = b.id; } }
  return out;
}

function stats(gs) {
  const yes = gs.filter((g) => g.state === 'yes');
  const live = (g) => g.state !== 'no' && g.state !== 'reserve';
  return {
    guests: gs.filter((g) => g.state !== 'reserve').length, invited: gs.filter((g) => g.sent.invite).length,
    yes: yes.length, yesPeople: yes.reduce((n, g) => n + (g.count || g.allowed), 0), no: gs.filter((g) => g.state === 'no').length,
    waiting: gs.filter((g) => g.state === 'invited').length, reserve: gs.filter((g) => g.state === 'reserve').length,
    pending: gs.filter((g) => g.state === 'pending').length, replaced: gs.filter((g) => g.replaces).length,
    inside: gs.reduce((n, g) => n + (g.inside || 0), 0), people: gs.filter(live).reduce((n, g) => n + g.allowed, 0),
  };
}

/* booking: { id, date, time, venue, invitesTier }; d = the day helper from demoMe */
function build(b, now) {
  const tier = b.invitesTier, date = b.date;
  const started = b.id === 'DEMO-1';
  const rsvpBy = addDays(date, -7);
  const plan = { invite: kwTs(addDays(date, -12), '19:00'), r2: kwTs(rsvpBy, '19:00'), pass: kwTs(addDays(date, -5), '19:00'), dayBefore: kwTs(addDays(date, -1), '18:00'), thanks: kwTs(addDays(date, 1), '13:00') };
  const delegates = started
    ? [{ id: 'd1', name: 'أم العروس', phone: '96599001122', side: 'أهل العروس', quota: 100, review: true, sent: 1, opened: 1 },
       { id: 'd2', name: 'أم المعرس', phone: '96566112233', side: 'أهل المعرس', quota: 80, review: false, sent: 1, opened: 1 }]
    : [{ id: 'd1', name: 'أخت المعرس', phone: '96555443322', side: 'أهل المعرس', quota: 40, review: false, sent: 1, opened: 0 }];
  const gs = guestsFor(started
    ? { seed: 7, addedAt: plan.invite, inviteAt: plan.invite + 3600000, r1At: plan.invite + 2 * DAY, passAt: plan.pass < now ? plan.pass : 0, replaced: true,
        groups: [['yes', 14, '', ''], ['no', 3, '', ''], ['invited', 4, '', ''], ['reserve', 3, '', ''],
                 ['yes', 18, 'd1', 'أهل العروس'], ['invited', 5, 'd1', 'أهل العروس'], ['no', 2, 'd1', 'أهل العروس'], ['pending', 3, 'd1', 'أهل العروس'],
                 ['yes', 15, 'd2', 'أهل المعرس'], ['invited', 4, 'd2', 'أهل المعرس'], ['no', 2, 'd2', 'أهل المعرس']] }
    : { seed: 11, addedAt: now - DAY, inviteAt: 0, groups: [['ready', 22, '', ''], ['ready', 6, 'd1', 'أهل المعرس'], ['reserve', 2, '', '']] });
  const s = stats(gs);
  const usedBy = (id) => gs.filter((g) => g.state !== 'no' && g.state !== 'reserve' && g.by === id).reduce((n, g) => n + g.allowed, 0);
  const n = (fn) => gs.filter(fn).length;
  const doneIf = (t, fn) => (t < now ? n(fn) : 0);
  return {
    demo: true, bookingId: b.id, tier, price: { 100: 45, 200: 70, 300: 95, 400: 120, 500: 145 }[tier],
    event: { title: started ? 'زفاف سارة ومحمد' : 'ملكة نورة وعبدالله', date, time: b.time, dateAr: arDate(date), timeAr: '7:30 مساءً', venue: b.venue, address: '', mapUrl: '' },
    card: { mode: 'design', template: started ? 'rings' : 'garden', photo: '', image: '', approved: true, approvedAt: now - 3 * DAY,
      fields: started
        ? { kind: 'wedding', bride: 'سارة', groom: 'محمد', inviters: 'عائلة العلي وعائلة الصالح', opening: 'love', verse: 'وَخَلَقْنَاكُمْ أَزْوَاجًا', font: 'messiri', photoPlace: 'none', showInviters: true, showNoPhoto: true }
        : { kind: 'milka', bride: 'نورة', groom: 'عبدالله', inviters: 'عائلة الكندري', opening: 'honor', font: 'messiri', photoPlace: 'none', showInviters: true, showNoPhoto: true } },
    stats: s,
    room: tier - delegates.reduce((t, x) => t + x.quota, 0) - usedBy(''),
    schedule: {
      rsvpBy, rsvpDays: 7, lateMode: 'now', reserveAuto: true, summary: true, started: started ? plan.invite - DAY : 0,
      steps: [
        { key: 'invite', notify: true, at: plan.invite, on: true, done: n((g) => g.sent.invite), to: n((g) => g.state === 'ready') },
        { key: 'r1', after: 2, on: true, done: n((g) => g.sent.r1), to: 0 },
        { key: 'r2', at: plan.r2, on: true, done: doneIf(plan.r2, (g) => g.state === 'invited'), to: plan.r2 < now ? 0 : n((g) => g.state === 'invited') },
        { key: 'pass', at: plan.pass, on: true, done: n((g) => g.sent.pass), to: n((g) => g.state === 'yes' && !g.sent.pass) },
        { key: 'dayBefore', at: plan.dayBefore, on: true, done: 0, to: s.yes },
        { key: 'thanks', at: plan.thanks, on: true, done: 0, to: null },
      ],
    },
    guests: gs,
    delegates: delegates.map((x) => Object.assign({}, x, { used: usedBy(x.id), pending: gs.filter((g) => g.by === x.id && g.state === 'pending').length })),
    scanUrl: 'https://events.cavaraty.com/scan?k=DEMO',
    scans: [],
    log: logFor(gs, delegates.map((x) => Object.assign({ sentAt: started ? plan.invite - DAY : now - 20 * 3600000 }, x)), now, started ? 3 : 5,
      { title: started ? 'زفاف سارة ومحمد' : 'ملكة نورة وعبدالله', dateAr: arDate(date), venue: b.venue, rsvpAr: arDate(rsvpBy) }),
    editable: false,
    sending: started ? { sent: 62, failed: 2, left: 36, total: 100, done: false, lastAt: now - 8000, lastName: 'أم خالد', gapSec: 10, quiet: false, resumeAt: 0, etaMin: 7 } : null,
  };
}

/* the WhatsApp log: one row per message (with the message as WhatsApp shows it), delivered a minute or two later,
   read by most, two that did not arrive, and the guests' replies */
const FOOT = 'كفراتي إيفنتس CAVARATY EVENTS';
function msgOf(step, g, ev) {
  const n = g.name, ppl = (k) => (k === 1 ? 'شخص واحد' : k === 2 ? 'شخصين' : arNum(k) + ' أشخاص');
  if (step === 'invite') return { image: '/assets/img/invite-sample.jpg', text: `مرحبا ${n}،\nيسعدنا دعوتكم لحضور ${ev.title} يوم ${ev.dateAr} في ${ev.venue}.\nالدعوة لـ ${ppl(g.allowed)}.\nنرجو تأكيد الحضور أو الاعتذار من الأزرار تحت 🤍`, footer: FOOT, buttons: ['تأكيد الحضور', 'اعتذار', 'عرض الدعوة والموقع'] };
  if (step === 'r1') return { text: `مرحبا ${n}،\nنذكركم بدعوة ${ev.title} يوم ${ev.dateAr}.\nنرجو تأكيد الحضور أو الاعتذار قبل ${ev.rsvpAr} حتى نرتب لاستقبالكم 🤍`, footer: FOOT, buttons: ['تأكيد الحضور', 'اعتذار', 'عرض الدعوة'] };
  if (step === 'pass') return { text: `مرحبا ${n}،\nهذي بطاقة دخولكم إلى ${ev.title} يوم ${ev.dateAr}، وهي لـ ${ppl(g.count || g.allowed)}.\nاضغطوا الزر لعرض الباركود وإبرازه عند الدخول. البطاقة شخصية وتنمسح مرة وحدة.`, footer: FOOT, buttons: ['بطاقة الدخول'] };
  if (step === 'delegate') return { text: `مرحبا ${n}،\nصاحب حجز ${ev.title} يوم ${ev.dateAr} أضافكم لإدارة دعوات ${g.side}.\nتقدرون تعزمون إلى ${arNum(g.quota)} شخص. اضغطوا الزر وأضيفوا أرقام ضيوفكم، واحنا نرسل لهم الدعوات.`, footer: FOOT, buttons: ['إضافة ضيوفي'] };
  if (step === 'thanksYes') return { text: `شكراً لتأكيدكم 🤍 تم تسجيل حضور ${ppl(g.count || g.allowed)}. بطاقة الدخول بتوصلكم قبل المناسبة، وتقدرون تعدلون ردكم من رابط الدعوة.` };
  if (step === 'thanksNo') return { text: 'شكراً لإبلاغنا 🤍 تم تسجيل اعتذاركم. إذا تغيرت الظروف تقدرون تأكدون الحضور من رابط الدعوة.' };
  return { text: '' };
}
const CHAT = ['إن شاء الله جايين 🤍', 'ألف مبروك، الله يتمم على خير', 'ممكن أجيب بنتي معاي؟', 'مبروك مقدماً 🌸', 'الموقع وين بالضبط؟'];
function logFor(gs, delegates, now, seed, ev) {
  const r = rng(seed), out = [];
  const row = (at, step, kind, x, readP) => {
    if (!at || at > now) return;
    const msg = msgOf(step, x, ev);
    if (r() < 0.025) return out.push({ at, dir: 'out', step, kind, name: x.name, phone: x.phone, status: 'failed', error: 'الرقم ما عنده واتساب', delAt: 0, readAt: 0, msg, ref: 'demo.' + step + '.' + at,
      wa: [msg.text, 'https://events.cavaraty.com/i/demo' + String(at).slice(-6)].filter(Boolean).join('\n\n') });
    const delAt = at + 20000 + Math.floor(r() * 180000), read = r() < readP, readAt = read ? delAt + Math.floor(r() * 6 * 3600000) : 0;
    out.push({ at, dir: 'out', step, kind, name: x.name, phone: x.phone, status: read && readAt <= now ? 'read' : delAt <= now ? 'delivered' : 'sent', error: '', delAt: delAt <= now ? delAt : 0, readAt: read && readAt <= now ? readAt : 0, msg });
  };
  const reply = (at, x, text) => { if (at && at <= now) out.push({ at, dir: 'in', step: 'reply', kind: 'guest', name: x.name, phone: x.phone, status: 'in', error: '', delAt: 0, readAt: 0, msg: { text } }); };
  delegates.forEach((d) => row(d.sentAt, 'delegate', 'delegate', d, 1));
  gs.forEach((g, i) => {
    const s = g.sent, base = (k) => s[k] && s[k] + i * 4000;
    row(base('invite'), 'invite', 'guest', g, g.state === 'invited' ? 0.5 : 0.97);
    if (g.state === 'yes' || g.state === 'no') {
      const t = base('invite') + 3 * 3600000 + Math.floor(r() * DAY);
      reply(t, g, g.state === 'yes' ? 'تأكيد الحضور' : 'اعتذار');
      row(t + 2000, g.state === 'yes' ? 'thanksYes' : 'thanksNo', 'guest', g, 0.9);
      if (r() < 0.18) reply(t + 60000 + Math.floor(r() * 3600000), g, CHAT[Math.floor(r() * CHAT.length)]);
    }
    row(base('r1'), 'r1', 'guest', g, 0.4);
    row(base('pass'), 'pass', 'guest', g, 0.8);
  });
  return out.sort((a, b) => b.at - a.at);
}

function summary(v) { const s = v.stats; if (!v.schedule.started) return null; return { yes: s.yes, yesPeople: s.yesPeople, no: s.no, waiting: s.waiting, guests: s.guests, started: !!v.schedule.started }; }

module.exports = { build, summary };
