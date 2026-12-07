// Helpers for the customer account pages (حجزي). The login token lives in an HttpOnly cookie set by the server.
(function () {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (v) => String(v).replace(/\d/g, (d) => AR[d]);
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const day = (d) => { const x = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); return isNaN(x) ? null : x; };
  const A = window.ACC = {
    ar, esc,
    DRESS: [['#0E0E0E', 'أسود'], ['#F8F5EF', 'عاجي'], ['#B8924E', 'ذهبي'], ['#d7b7b2', 'وردي'], ['#8aa39b', 'زيتي'], ['#7d8fb3', 'سماوي'], ['#6b2737', 'عنابي']],
    kd: (n) => (n == null ? '—' : ar(Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 })) + ' د.ك'),
    dParts: (d) => { const x = day(d); return x ? { dd: ar(x.getUTCDate()), mon: MONTHS[x.getUTCMonth()], wd: DAYS[x.getUTCDay()], y: ar(x.getUTCFullYear()) } : { dd: '—', mon: '', wd: '', y: '' }; },
    longDate: (d) => { const p = A.dParts(d); return `${p.wd} ${p.dd} ${p.mon} ${p.y}`.trim(); },
    shortDate: (d) => { const p = A.dParts(d); return `${p.wd} ${p.dd} ${p.mon}`.trim(); },
    time: (t) => { const m = String(t || '19:30').match(/^(\d{1,2}):(\d{2})/); if (!m) return ar(t); let h = +m[1]; const pm = h >= 12; h = h % 12 || 12; return ar(`${h}:${m[2]}`) + (pm ? ' مساءً' : ' صباحاً'); },
    daysTo: (d) => { const x = day(d); if (!x) return null; const t = new Date(Date.now() + 3 * 3600000); t.setUTCHours(12, 0, 0, 0); return Math.round((x - t) / 86400000); },
    staff: (b) => { const n = b.staff || 0, x = b.extraStaff || 0; const base = n === 2 ? 'بنتين' : ar(n) + ' بنات'; return x ? `${base} + ${ar(x)} إضافية` : base; },
    venue: (b) => [b.venueType && !String(b.venue || '').includes(b.venueType) ? b.venueType : null, b.venue].filter(Boolean).join(' · ') || b.address || '—',
    past: (b) => ['done', 'returned', 'refunded', 'deposit_returned', 'closed', 'cancelled', 'canceled'].includes(b.status) || A.daysTo(b.date) < 0,
    // status chip + stepper index (0 tentative, 1 awaiting full payment, 2 confirmed, 3 done, 4 refunded)
    state: (b) => {
      const s = String(b.status || '').toLowerCase();
      if (s.startsWith('cancel')) return { t: 'ملغي', c: 'x', i: -1 };
      if (['returned', 'refunded', 'deposit_returned', 'closed'].includes(s)) return { t: 'تم الاسترجاع', c: 'd', i: 4 };
      if (s === 'done') return { t: 'تم التنفيذ', c: 'd', i: 3 };
      if (s === 'confirmed') return { t: 'مؤكد', c: 'c', i: 2 };
      if (b.depositPaid) return { t: 'بانتظار الدفع الكامل', c: 't', i: 1 };
      return { t: 'حجز مبدئي', c: 't', i: 0 };
    },
    payLabel: (b) => (!b.depositPaid ? 'ادفع التأمين ' + A.kd(b.deposit) : 'ادفع الباقي ' + A.kd(b.balance)),
    canPay: (b) => !!b.payUrl && (b.balance > 0 || !b.depositPaid) && !A.past(b) && A.state(b).i >= 0,
    async api(path, body) {
      const r = await fetch('/api/account/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && ['me', 'booking', 'odoo'].includes(path)) { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); throw new Error('login'); }
      if (!r.ok) { const e = new Error(d.message || 'صار خطأ، جرب مرة ثانية.'); e.status = r.status; e.code = d.error; throw e; }
      return d;
    },
    logout: () => fetch('/api/account/logout', { method: 'POST' }).finally(() => { location.href = '/'; }),
  };
})();
