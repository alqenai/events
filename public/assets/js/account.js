// Helpers for the customer account pages (حسابي), Arabic and English. The login token lives in an HttpOnly cookie set by the server.
(function () {
  const EN = document.documentElement.lang === 'en';
  const t = (a, e) => (EN ? e : a);
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (v) => String(v); // English digits everywhere (Ali, 7 Dec 2026)
  const DAYS = EN ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const MONTHS = EN ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const day = (d) => { const x = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(x) ? null : x; };
  const A = window.ACC = {
    ar, esc, EN, t,
    // [colour, stored value (Arabic name), label]
    /* staff dress: black or white only (Ali, 7 Dec 2026); DRESS_ALL still names the older colours on bookings made before */
    DRESS: [['#0E0E0E', 'أسود', t('أسود', 'Black')], ['#FFFFFF', 'أبيض', t('أبيض', 'White')]],
    DRESS_ALL: [['#FFFFFF', 'أبيض', t('أبيض', 'White')], ['#0E0E0E', 'أسود', t('أسود', 'Black')], ['#F8F5EF', 'عاجي', t('عاجي', 'Ivory')], ['#B8924E', 'ذهبي', t('ذهبي', 'Gold')], ['#d7b7b2', 'وردي', t('وردي', 'Pink')], ['#8aa39b', 'زيتي', t('زيتي', 'Sage')], ['#7d8fb3', 'سماوي', t('سماوي', 'Sky blue')], ['#6b2737', 'عنابي', t('عنابي', 'Burgundy')]],
    kd: (n) => (n == null ? '—' : ar(Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 })) + t(' د.ك', ' KD')),
    dParts: (d) => { const x = day(d); return x ? { dd: ar(x.getUTCDate()), mon: MONTHS[x.getUTCMonth()], wd: DAYS[x.getUTCDay()], y: ar(x.getUTCFullYear()) } : { dd: '—', mon: '', wd: '', y: '' }; },
    longDate: (d) => { const p = A.dParts(d); return (EN ? `${p.wd}, ${p.dd} ${p.mon} ${p.y}` : `${p.wd} ${p.dd} ${p.mon} ${p.y}`).trim(); },
    shortDate: (d) => { const p = A.dParts(d); return (EN ? `${p.wd}, ${p.dd} ${p.mon}` : `${p.wd} ${p.dd} ${p.mon}`).trim(); },
    time: (v) => { const m = String(v || '19:30').match(/^(\d{1,2}):(\d{2})/); if (!m) return ar(v); let h = +m[1]; const pm = h >= 12; h = h % 12 || 12; return ar(`${h}:${m[2]}`) + (pm ? t(' مساءً', ' pm') : t(' صباحاً', ' am')); },
    daysTo: (d) => { const x = day(d); if (!x) return null; const t = new Date(Date.now() + 3 * 3600000); t.setUTCHours(12, 0, 0, 0); return Math.round((x - t) / 86400000); },
    staff: (b) => { const n = b.staff || 0, x = b.extraStaff || 0; const base = EN ? `${n} staff` : n === 2 ? 'بنتين' : ar(n) + ' بنات'; return x ? `${base} + ${ar(x)} ${t('إضافية', 'extra')}` : base; },
    venue: (b) => [b.venueType && !String(b.venue || '').includes(b.venueType) ? b.venueType : null, b.venue].filter(Boolean).join(' · ') || b.address || '—',
    past: (b) => ['done', 'returned', 'refunded', 'deposit_returned', 'closed', 'cancelled', 'canceled'].includes(b.status) || A.daysTo(b.date) < 0,
    // status chip + stepper index (0 tentative, 1 awaiting full payment, 2 confirmed, 3 done, 4 refunded)
    state: (b) => {
      const s = String(b.status || '').toLowerCase();
      if (s.startsWith('cancel')) return { t: t('ملغي', 'Cancelled'), c: 'x', i: -1 };
      if (['returned', 'refunded', 'deposit_returned', 'closed'].includes(s)) return { t: t('تم الاسترجاع', 'Deposit returned'), c: 'd', i: 4 };
      if (s === 'done') return { t: t('تم التنفيذ', 'Done'), c: 'd', i: 3 };
      if (s === 'confirmed') return { t: t('مؤكد', 'Confirmed'), c: 'c', i: 2 };
      if (b.service === 'invites') return { t: t('بانتظار الدفع', 'Awaiting payment'), c: 't', i: 0 };
      if (b.depositPaid) return { t: t('بانتظار الدفع الكامل', 'Awaiting full payment'), c: 't', i: 1 };
      return { t: t('حجز مبدئي', 'Tentative'), c: 't', i: 0 };
    },
    // exclusion entry is stored as "name · 9XXXXXXX" (plain string, so the dashboard needs no change)
    exParse: (x) => { const m = String(x || '').split(' · '); return { n: m[0].trim(), p: (m[1] || '').replace(/\D/g, '') }; },
    exPhone: (p) => (p ? (p.length === 8 ? '+965 ' + p.slice(0, 4) + ' ' + p.slice(4) : '+' + p) : ''),
    payLabel: (b) => (b.service === 'invites' ? t('ادفع ', 'Pay ') + A.kd(b.balance) : !b.depositPaid ? t('ادفع التأمين ', 'Pay deposit ') + A.kd(b.deposit) : t('ادفع الباقي ', 'Pay balance ') + A.kd(b.balance)),
    canPay: (b) => !!b.payUrl && (b.balance > 0 || (!b.depositPaid && b.service !== 'invites')) && !A.past(b) && A.state(b).i >= 0,
    // the dashboard answers in Arabic; English pages show their own text
    enError: (code, status) => ({ not_found: 'We couldn’t find a booking for this number.', too_many: 'Too many attempts. Please try again in an hour.', phone: 'Enter an 8-digit Kuwaiti mobile number.', code: 'Enter the full code.', input: 'Please check your details and try again.', off: 'The service is not available right now. Please try again shortly.', login: status === 401 ? 'Wrong code or details. Please try again.' : '', login_failed: 'Wrong email or password.', exists: 'You already have an account. Sign in with WhatsApp or your email and password, or reset your password.', demo: 'This is a demo account for viewing only. Changes are not saved.', upstream_error: 'We couldn’t check your details right now. Please try again shortly.' }[code] || (status === 409 ? 'This email already has an account. Sign in or reset your password.' : '')),
    async api(path, body) {
      const r = await fetch('/api/account/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && ['me', 'booking', 'odoo'].includes(path)) { location.href = (EN ? '/en' : '') + '/login?next=' + encodeURIComponent(location.pathname + location.search); throw new Error('login'); }
      if (!r.ok) { const e = new Error((EN ? A.enError(d.error, r.status) : d.message) || t('صار خطأ، جرب مرة ثانية.', 'Something went wrong. Please try again.')); e.status = r.status; e.code = d.error; throw e; }
      if (path === 'me' && d.demo && !document.getElementById('demoBar')) {
        const bar = document.createElement('div'); bar.id = 'demoBar';
        bar.style.cssText = 'background:#B8924E;color:#0E0E0E;text-align:center;padding:8px 12px;font-size:14px';
        bar.textContent = t('وضع العرض التجريبي: بيانات وهمية للمشاهدة فقط', 'Demo mode: sample data, view only');
        document.body.prepend(bar);
      }
      return d;
    },
    logout: () => fetch('/api/account/logout', { method: 'POST' }).finally(() => { location.href = EN ? '/en/' : '/'; }),
  };
})();

// demo account: pay buttons go nowhere
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href="#demo-pay"]');
  if (!a) return;
  e.preventDefault();
  const bar = document.getElementById('demoBar'); if (!bar) return;
  const en = document.documentElement.lang === 'en', old = bar.textContent;
  bar.textContent = en ? 'Demo account: payment opens the real payment page for customers.' : 'حساب تجريبي: عند العميل يفتح هالزر صفحة الدفع.';
  bar.scrollIntoView({ behavior: 'smooth' }); setTimeout(() => { bar.textContent = old; }, 3500);
});
