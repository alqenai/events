// Shared helpers for the e-invitation pages (host, guest, family helper, door scanner). Arabic only.
(function () {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (v) => String(v == null ? '' : v).replace(/\d/g, (d) => AR[d]);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IV = window.IV = {
    ar, esc,
    async api(path, body, q) {
      const url = '/api/inv/' + path + (q ? '?' + new URLSearchParams(q) : '');
      const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(d.message || (r.status === 429 ? 'طلبات كثيرة، جرب بعد شوي.' : 'صار خطأ، جرب مرة ثانية.')); e.status = r.status; e.code = d.error; throw e; }
      return d;
    },
    people: (n) => { n = Number(n) || 0; return n === 1 ? 'شخص واحد' : n === 2 ? 'شخصين' : n <= 10 ? ar(n) + ' أشخاص' : ar(n) + ' شخص'; },
    phone: (p) => { p = String(p || '').replace(/\D/g, ''); const l = p.slice(-8); return p.length > 8 && p.startsWith('965') ? '+965 ' + l.slice(0, 4) + ' ' + l.slice(4) : p.length === 8 ? l.slice(0, 4) + ' ' + l.slice(4) : '+' + p; },
    // guest state -> [label, pill class]
    STATE: { ready: ['بانتظار الإرسال', 'p-wait'], pending: ['بانتظار موافقتك', 'p-res'], reserve: ['احتياط', 'p-res'], invited: ['ما رد', 'p-wait'], yes: ['مؤكد', 'p-ok'], no: ['معتذر', 'p-no'] },
    pill(g) { const s = IV.STATE[g.state] || [g.state, 'p-wait']; return `<span class="pill ${s[1]}">${s[0]}${g.state === 'yes' && g.count ? ' · ' + ar(g.count) : ''}</span>`; },
    when(ts) {
      if (!ts) return '—';
      const d = new Date(Number(ts) + 3 * 3600000);
      const M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      let h = d.getUTCHours(); const pm = h >= 12; h = h % 12 || 12;
      return ar(d.getUTCDate()) + ' ' + M[d.getUTCMonth()] + ' · ' + ar(h + ':' + String(d.getUTCMinutes()).padStart(2, '0')) + (pm ? ' م' : ' ص');
    },
    // "8 digits" or "965XXXXXXXX" or "+..." -> what the dashboard accepts
    cleanPhone(v) { const d = String(v || '').replace(/[٠-٩]/g, (c) => AR.indexOf(c)).replace(/\D/g, ''); return d.length === 8 ? '965' + d : d.replace(/^00/, ''); },
    toast(msg, bad) {
      let t = document.getElementById('ivToast');
      if (!t) { t = document.createElement('div'); t.id = 'ivToast'; document.body.appendChild(t); }
      t.textContent = msg; t.className = bad ? 'bad on' : 'on';
      clearTimeout(t._t); t._t = setTimeout(() => { t.className = bad ? 'bad' : ''; }, bad ? 6000 : 2600);
    },
    // a pasted list: one guest per line, "name, phone, people" in any order
    parseList(text) {
      const out = [], errs = [];
      String(text || '').split(/\r?\n/).forEach((line, i) => {
        line = line.replace(/[٠-٩]/g, (c) => AR.indexOf(c)).trim();
        if (!line) return;
        const parts = line.split(/[,\t;،|]+/).map((x) => x.trim()).filter(Boolean);
        let phone = '', allowed = 1; const name = [];
        parts.forEach((p) => {
          const dg = p.replace(/[\s+()-]/g, '');
          if (/^\d{7,15}$/.test(dg) && !phone) phone = dg;
          else if (/^\d{1,2}$/.test(dg)) allowed = Number(dg);
          else name.push(p);
        });
        if (!phone) { const m = line.match(/(\+?\d[\d\s-]{6,16}\d)/); if (m) { phone = m[1].replace(/\D/g, ''); name.length = 0; name.push(line.replace(m[1], '').replace(/[,\t;،|]/g, ' ').trim()); } }
        if (!phone || !name.join(' ')) { if (i > 0 || !/name|اسم/i.test(line)) errs.push(i + 1); return; }
        out.push({ name: name.join(' '), phone: IV.cleanPhone(phone), allowed: Math.max(1, Math.min(20, allowed)) });
      });
      return { list: out, errs };
    },
  };
  const st = document.createElement('style');
  st.textContent = '#ivToast{position:fixed;bottom:24px;left:50%;transform:translate(-50%,30px);background:#0E0E0E;color:#fff;padding:11px 20px;border-radius:999px;font-size:14.5px;opacity:0;transition:.25s;z-index:99;pointer-events:none;max-width:90vw;text-align:center}#ivToast.on{opacity:1;transform:translate(-50%,0)}#ivToast.bad{background:#A4473B}';
  document.head.appendChild(st);
})();
