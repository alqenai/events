// Shared helpers for the e-invitation pages (host, guest, family helper, door scanner). Arabic only.
(function () {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const ar = (v) => String(v == null ? '' : v); // English digits everywhere (Ali, 7 Dec 2026)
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
    // a guest list file -> lines "name, phone, people" for parseList: Excel (.xlsx), CSV/TXT, or contacts (.vcf)
    async readFile(file) {
      const n = (file.name || '').toLowerCase();
      if (n.endsWith('.xls')) throw new Error('ملف إكسل قديم (xls). احفظه xlsx أو CSV وارفعه مرة ثانية.');
      if (n.endsWith('.xlsx')) return IV.xlsx(await file.arrayBuffer());
      const t = await file.text();
      if (n.endsWith('.vcf') || /BEGIN:VCARD/i.test(t)) return IV.vcf(t);
      return t;
    },
    vcf(t) {
      return t.split(/END:VCARD/i).map((c) => {
        c = c.replace(/\r?\n[ \t]/g, '');
        const fn = (c.match(/^FN[^:]*:(.*)$/mi) || [])[1] || ((c.match(/^N[^:]*:(.*)$/mi) || [])[1] || '').split(';').filter(Boolean).reverse().join(' ');
        const tel = (c.match(/^TEL[^:]*:(.*)$/mi) || [])[1] || '';
        return fn && tel ? fn.trim() + '\t' + tel.trim() : '';
      }).filter(Boolean).join('\n');
    },
    // first sheet of an .xlsx (a zip) without any library: rows -> tab separated lines
    async xlsx(buf) {
      const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
      let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
      if (e < 0) throw new Error('الملف مو إكسل صالح.');
      const files = {}; let p = v.getUint32(e + 16, true);
      for (let i = 0, cnt = v.getUint16(e + 10, true); i < cnt; i++) {
        const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
        files[dec.decode(u8.subarray(p + 46, p + 46 + nl))] = { m, cs, lo };
        p += 46 + nl + xl + cl;
      }
      const read = async (name) => {
        const f = files[name]; if (!f) return '';
        const s = f.lo + 30 + v.getUint16(f.lo + 26, true) + v.getUint16(f.lo + 28, true), raw = u8.subarray(s, s + f.cs);
        if (f.m === 0) return dec.decode(raw);
        return await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      };
      const sheet = Object.keys(files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
      if (!sheet) throw new Error('ما لقينا ورقة بالملف.');
      const P = new DOMParser(), ss = P.parseFromString((await read('xl/sharedStrings.xml')) || '<sst/>', 'application/xml');
      const strs = [...ss.getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((x) => x.textContent).join(''));
      const doc = P.parseFromString(await read(sheet), 'application/xml');
      return [...doc.getElementsByTagName('row')].map((r) => [...r.getElementsByTagName('c')].map((c) => {
        const t = c.getAttribute('t'), val = (c.getElementsByTagName('v')[0] || {}).textContent || '';
        if (t === 's') return strs[+val] || '';
        if (t === 'inlineStr') return [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
        return /E\+/i.test(val) ? String(Math.round(Number(val))) : val;
      }).filter((x) => String(x).trim()).join('\t')).join('\n');
    },
    // a photo of a guest list -> lines "name, phone, people" read by Claude on the server (send = (image) => api call)
    async readPhoto(file, send) {
      if (!/^image\//.test(file.type || '')) throw new Error('اختر صورة (JPG أو PNG).');
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('ما قدرنا نفتح الصورة.')); i.src = URL.createObjectURL(file); });
      const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const r = await send(c.toDataURL('image/jpeg', 0.85));
      const g = (r && r.guests) || [];
      return { text: g.map((y) => y.name + '، ' + y.phone + '، ' + y.count).join('\n'), n: g.length, unsure: g.filter((y) => y.unsure).map((y) => y.name) };
    },
    // a phone that looks right: Kuwait 965 + 8 digits starting 4/5/6/9, or another country's full number
    phoneOk(p) { p = String(p || ''); return /^965[4569]\d{7}$/.test(p) || (!p.startsWith('965') && /^[1-9]\d{9,14}$/.test(p)); },
    // review before adding (Ali): one row per guest to fix the name, number and count or drop it; unclear numbers in red
    review(box, list, unsure, onConfirm) {
      const U = new Set(unsure || []);
      let rows = list.map((g) => Object.assign({ unsure: U.has(g.name) }, g));
      const draw = () => {
        const bad = rows.filter((g) => !IV.phoneOk(IV.cleanPhone(g.phone)) || g.unsure).length;
        box.innerHTML = `<div class="rv"><h4>راجع القائمة قبل الإضافة <small>${ar(rows.length)} ضيف · ${IV.people(rows.reduce((n, g) => n + (+g.allowed || 1), 0))}${bad ? ` · <b class="rv-bad">${ar(bad)} تحتاج تتأكد منها</b>` : ''}</small></h4>
        <table class="ivt rv-t"><thead><tr><th>#</th><th>الاسم</th><th>رقم الواتساب</th><th>العدد</th><th></th></tr></thead><tbody>${rows.map((g, i) => {
          const ok = IV.phoneOk(IV.cleanPhone(g.phone)) && !g.unsure;
          return `<tr class="${ok ? '' : 'rv-x'}"><td class="muted">${ar(i + 1)}</td><td><input class="in" data-rv="${i}" data-k="name" value="${esc(g.name)}"></td>
          <td><input class="in" dir="ltr" data-rv="${i}" data-k="phone" value="${esc(String(g.phone).replace(/^965(?=\d{8}$)/, ''))}">${ok ? '' : `<small class="rv-bad">${g.unsure ? 'الرقم مو واضح بالصورة، تأكد منه' : 'الرقم ناقص أو غلط'}</small>`}</td>
          <td><input class="in" type="number" min="1" max="20" data-rv="${i}" data-k="allowed" value="${esc(g.allowed)}" style="width:70px"></td><td><button type="button" class="rv-del" data-rvdel="${i}" title="حذف">✕</button></td></tr>`;
        }).join('')}</tbody></table>
        <div class="rv-b"><button type="button" class="btn k sm" data-rvok>تأكيد الإضافة (${ar(rows.length)})</button><button type="button" class="btn o sm" data-rvno>رجوع</button></div></div>`;
      };
      box.oninput = (e) => { const t = e.target, i = t.dataset.rv; if (i === undefined) return; rows[i][t.dataset.k] = t.dataset.k === 'allowed' ? Math.max(1, Math.min(20, +t.value || 1)) : t.value; if (t.dataset.k === 'phone') rows[i].unsure = false; };
      box.onchange = (e) => { if (e.target.dataset.k === 'phone') { const pos = e.target.dataset.rv; draw(); const n = box.querySelector(`[data-rv="${pos}"][data-k="phone"]`); if (n) n.focus(); } };
      box.onclick = (e) => {
        const t = e.target.closest('button'); if (!t) return;
        if (t.dataset.rvdel !== undefined) { rows.splice(+t.dataset.rvdel, 1); if (!rows.length) { box.innerHTML = ''; return; } draw(); return; }
        if (t.dataset.rvno !== undefined) { box.innerHTML = ''; return; }
        if (t.dataset.rvok !== undefined) {
          const out = rows.map((g) => ({ name: String(g.name).trim(), phone: IV.cleanPhone(g.phone), allowed: +g.allowed || 1, reserve: !!g.reserve })).filter((g) => g.name);
          const wrong = out.filter((g) => !IV.phoneOk(g.phone)).length;
          if (wrong && !window.confirm(ar(wrong) + ' رقم شكله غلط. نضيفهم كذا؟')) return;
          onConfirm(out);
        }
      };
      draw(); box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    // phone contacts (Android Chrome); null where the browser has no contact picker
    canContacts: () => !!(navigator.contacts && navigator.contacts.select),
    async contacts() {
      const list = await navigator.contacts.select(['name', 'tel'], { multiple: true });
      return list.filter((c) => c.tel && c.tel[0]).map((c) => (c.name && c.name[0] ? c.name[0] : 'ضيف') + '\t' + c.tel[0]).join('\n');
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
