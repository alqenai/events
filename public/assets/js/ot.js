// «موعدي · Mawidi»: the app at /on-time/app (Ali, 8 Dec 2026, approved mockups 02-04, 09, 12-15).
// Sign in with a WhatsApp code -> first time: personal or company account -> calendar (month / week / day), new
// appointment (a reminder for me, or an appointment with up to N people), people, messages archive, reports, settings.
// The server is the dashboard (server/ontime.js) through /api/ot/*. Free at launch; points are shown as counted.
(function () {
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const D = OTD, app = $('#app');
  const kwNow = () => new Date(Date.now() + 3 * 3600000);
  const today = () => kwNow().toISOString().slice(0, 10);
  const nowHM = () => kwNow().toISOString().slice(11, 16);
  const S = { me: null, view: 'cal', cal: 'month', day: today(), rep: 'week', msgs: null, people: null, who: '' };
  const REM = [[0, 'وقت الموعد'], [15, 'قبل 15 دقيقة'], [30, 'قبل 30 دقيقة'], [60, 'قبل ساعة'], [120, 'قبل ساعتين'], [180, 'قبل 3 ساعات'], [1440, 'قبل يوم'], [2880, 'قبل يومين']];
  const LBL = [['دعوة', 'INVITATION'], ['موعد', 'APPOINTMENT'], ['اجتماع', 'MEETING'], ['تذكير', 'REMINDER']];
  const remName = (m) => (REM.find((r) => r[0] === m) || [0, m >= 1440 ? 'قبل ' + Math.round(m / 1440) + ' يوم' : m >= 60 ? 'قبل ' + Math.round(m / 60 * 10) / 10 + ' ساعة' : 'قبل ' + m + ' دقيقة'])[1];
  const STATE = { yes: ['ok', 'أكد الموعد'], no: ['no', 'اعتذر'], wait: ['wait', 'بانتظار الرد'], prop: ['wait', 'اقترح وقت ثاني'], stop: ['stop', 'أوقف الرسائل'] };

  async function api(method, path, body) {
    const r = await fetch('/api/ot/' + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.message || 'صار خطأ، جرب مرة ثانية.'); e.status = r.status; e.code = j.error; throw e; }
    return j;
  }
  const act = (action, data) => api('POST', 'app', { action, data });
  function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.style.opacity = on ? 0.6 : ''; }
  const icons = (root) => window.fillIcons && window.fillIcons(root || app);
  const lock = '<div class="lock"><img src="/assets/img/on-time-icon.svg" alt=""><i></i><div><b>موعدي</b><small>MAWIDI</small></div></div>';
  /* choose what shows inside the circle (photo) or the square (logo) before saving: drag to move, slider / pinch-free zoom (Ali, 8 Dec) */
  function cropPic(file, round) {
    return new Promise((ok, no) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return no(new Error('اختر صورة JPG أو PNG.'));
      const im = new Image(), u = URL.createObjectURL(file);
      im.onerror = () => no(new Error('ما قدرنا نقرا الصورة.'));
      im.onload = () => {
        const V = Math.min(300, window.innerWidth - 80), base = Math.max(V / im.width, V / im.height);
        let z = 1, ox = 0, oy = 0;
        const bg = document.createElement('div'); bg.className = 'crop-bg';
        bg.innerHTML = `<div class="crop"><b>حرّك الصورة وكبّرها لين تطلع مثل ما تبي</b><div class="crop-v ${round ? 'c' : ''}" style="width:${V}px;height:${V}px"><img alt="" draggable="false"></div>
          <div class="crop-z" dir="ltr"><span>−</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="تكبير"><span>+</span></div>
          <div class="row" style="justify-content:center;gap:10px"><button class="btn" type="button" data-ok>اعتمد الصورة</button><button class="btn ow" type="button" data-no>إلغاء</button></div></div>`;
        document.body.appendChild(bg);
        const img = bg.querySelector('img'), view = bg.querySelector('.crop-v'), rg = bg.querySelector('input');
        img.src = u;
        const clamp = () => { const w = im.width * base * z, h = im.height * base * z; ox = Math.min(0, Math.max(V - w, ox)); oy = Math.min(0, Math.max(V - h, oy)); };
        const draw = () => { clamp(); img.style.width = im.width * base * z + 'px'; img.style.height = im.height * base * z + 'px'; img.style.transform = `translate(${ox}px,${oy}px)`; };
        ox = (V - im.width * base) / 2; oy = (V - im.height * base) / 2; draw();
        rg.oninput = () => { const nz = Number(rg.value), cx = V / 2 - ox, cy = V / 2 - oy; ox = V / 2 - cx * nz / z; oy = V / 2 - cy * nz / z; z = nz; draw(); };
        let drag = null;
        view.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY, ox, oy }; view.setPointerCapture(e.pointerId); };
        view.onpointermove = (e) => { if (!drag) return; ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; draw(); };
        view.onpointerup = view.onpointercancel = () => { drag = null; };
        view.onwheel = (e) => { e.preventDefault(); rg.value = Math.min(4, Math.max(1, z * (e.deltaY < 0 ? 1.08 : 0.92))); rg.oninput(); };
        const end = () => { bg.remove(); URL.revokeObjectURL(u); };
        bg.querySelector('[data-no]').onclick = () => { end(); no(new Error('')); };
        bg.querySelector('[data-ok]').onclick = () => {
          const S = 600, k = S / V, c = document.createElement('canvas'); c.width = S; c.height = S;
          const x = c.getContext('2d'); const png = file.type === 'image/png' && !round;
          if (!png) { x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); }
          x.drawImage(im, ox * k, oy * k, im.width * base * z * k, im.height * base * z * k);
          end(); ok(c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9));
        };
      };
      im.src = u;
    });
  }
  /* a picture made smaller in the browser (logo / photo) */
  function shrink(file, max) {
    return new Promise((ok, no) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return no(new Error('اختر صورة JPG أو PNG.'));
      const i = new Image(), u = URL.createObjectURL(file);
      i.onload = () => { const r = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * r); c.height = Math.round(i.height * r); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.88)); };
      i.onerror = () => no(new Error('ما قدرنا نقرا الصورة.'));
      i.src = u;
    });
  }

  /* ---------- sign in ---------- */
  /* one sign-in for the whole site (Ali, 8 Dec 2026): the events site's login page (WhatsApp code, or the
     www.cavaraty.com e-mail and password, or sign-up), then back here; the server turns that sign-in into Mawidi's */
  function login(msg) {
    if (msg) { app.innerHTML = `<div class="box" style="max-width:560px;margin:10px auto">${lock}<p style="margin-top:16px">${esc(msg)}</p><a class="btn g" href="/login?next=/on-time/app">تسجيل الدخول برقم الواتساب</a></div>`; return; }
    location.replace((location.pathname.startsWith('/en/') ? '/en' : '') + '/login?next=' + encodeURIComponent(location.pathname.replace(/^\/en/, '') + location.search));
  }
  function profileForm(a, cfg, isNew) {
    a = a || { type: '' };
    const fields = (cfg.fields || []).map((f) => `<option${a.field === f ? ' selected' : ''}>${esc(f)}</option>`).join('');
    return `<div class="typ" id="typ"><button type="button" data-t="personal" class="${a.type === 'personal' ? 'on' : ''}"><div class="ic"><span data-i="users"></span></div><b>حساب شخصي</b><small>مواعيدك الخاصة ومواعيدك مع الأهل والربع. صورتك اختيارية.</small></button>
      <button type="button" data-t="company" class="${a.type === 'company' ? 'on' : ''}"><div class="ic"><span data-i="dash"></span></div><b>حساب شركة</b><small>عيادة، صالون، مدرب، مكتب… شعارك يطلع على بطاقة الموعد والتقارير.</small></button></div>
      <div id="pf" class="${a.type ? '' : 'hide'}">
      <div class="g2"><label class="f"><span id="nmL">${a.type === 'company' ? 'اسم الشركة' : 'الاسم'}</span><input id="nm" maxlength="60" value="${esc(a.name || '')}"></label>
      <label class="f">وصف قصير<input id="ds" maxlength="120" value="${esc(a.desc || '')}" placeholder="مثال: طب أسنان وتجميل"></label></div>
      <div class="g2 pe ${a.type === 'personal' ? '' : 'hide'}"><label class="f">ذكر / أنثى<select id="sx"><option value="">اختر</option><option value="m"${a.sex === 'm' ? ' selected' : ''}>ذكر</option><option value="f"${a.sex === 'f' ? ' selected' : ''}>أنثى</option></select></label><span></span></div>
      <div class="g2"><label class="f">لغة المساعد على الواتساب · Language<select id="lg"><option value="ar"${a.lang !== 'en' ? ' selected' : ''}>العربية</option><option value="en"${a.lang === 'en' ? ' selected' : ''}>English</option></select></label><span></span></div>
      <div class="g2 co ${a.type === 'company' ? '' : 'hide'}"><label class="f">المجال<select id="fd"><option value="">اختر</option>${fields}</select></label>
      <label class="f">العنوان<input id="ad" maxlength="160" value="${esc(a.address || '')}"></label></div>
      <div class="picup"><div class="pv ${a.type === 'company' ? '' : 'c'}" id="pv">${a.pic ? `<img src="${esc(a.pic)}" alt="">` : '+'}</div><div><b id="pL">${a.type === 'company' ? 'شعار الشركة' : 'صورتك الشخصية (اختياري)'}</b>
      <p class="sm muted" style="margin:2px 0 6px">تطلع على بطاقة الموعد اللي توصل بالواتساب وعلى صور تقاريرك.</p><label class="btn ow sm" style="cursor:pointer">اختر صورة<input type="file" id="pic" accept="image/jpeg,image/png,image/webp" hidden></label>${a.pic && !isNew ? ' <button class="btn ow sm" type="button" id="dp">إزالة</button>' : ''}</div></div></div>`;
  }
  function bindProfile(root, st) {
    $$('#typ button', root).forEach((b) => { b.onclick = () => {
      st.type = b.dataset.t; $$('#typ button', root).forEach((x) => x.classList.toggle('on', x === b));
      $('#pf', root).classList.remove('hide'); $('.co', root).classList.toggle('hide', st.type !== 'company'); $('.pe', root).classList.toggle('hide', st.type !== 'personal');
      $('#nmL', root).textContent = st.type === 'company' ? 'اسم الشركة' : 'الاسم'; $('#pL', root).textContent = st.type === 'company' ? 'شعار الشركة' : 'صورتك الشخصية (اختياري)';
      $('#pv', root).classList.toggle('c', st.type !== 'company');
    }; });
    $('#pic', root).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; try { st.pic = await cropPic(f, st.type !== 'company'); $('#pv', root).innerHTML = `<img src="${st.pic}" alt="">`; st.dropPic = false; } catch (er) { if (er.message) alert(er.message); } };
    const dp = $('#dp', root); if (dp) dp.onclick = () => { st.dropPic = true; st.pic = ''; $('#pv', root).textContent = '+'; };
    return () => ({ type: st.type, sex: st.type === 'personal' ? $('#sx', root).value : undefined, lang: $('#lg', root) ? $('#lg', root).value : undefined, name: $('#nm', root).value, desc: $('#ds', root).value, field: $('#fd', root).value, address: $('#ad', root).value, pic: st.pic || undefined, dropPic: st.dropPic || undefined });
  }
  function signup(cfg) {
    app.innerHTML = `<div class="box" style="max-width:720px;margin:10px auto">${lock}<h1 style="margin:18px 0 4px">أهلاً فيك في موعدي</h1>
      <p class="muted">اختر نوع حسابك. تبدأ <span class="free">مجاناً</span>: أول ما تسجل تاخذ <b>500 نقطة</b> هدية، تكفي 50 موعد مع أشخاص.</p>
      ${profileForm(null, cfg, true)}<p class="err" id="er"></p><button class="btn g" id="sv">ابدأ <span data-i="arrow"></span></button></div>`;
    icons();
    const st = { type: '' }, get = bindProfile(app, st);
    $('#sv').onclick = async () => {
      if (!st.type) { $('#er').textContent = 'اختر حساب شخصي أو حساب شركة.'; return; }
      if (st.type === 'personal' && !$('#sx').value) { $('#er').textContent = 'اختر ذكر أو أنثى.'; return; }
      busy($('#sv'), true); $('#er').textContent = '';
      try { S.me = await act('signup', get()); main(); } catch (e) { $('#er').textContent = e.message; } finally { busy($('#sv'), false); }
    };
  }

  /* ---------- the app ---------- */
  async function load() {
    try {
      S.me = await api('GET', 'app');
      if (!S.me.account) return signup(S.me.cfg);
      const v = new URLSearchParams(location.search).get('v');
      if (/^(day|week|month)$/.test(v || '')) { S.view = 'rep'; S.rep = v; } else if (v === 'pts') S.view = 'pts'; else if (v === 'occ') S.view = 'occ';
      main();
    } catch (e) { if (e.status === 401) login(); else if (e.status === 409) login(e.message); else app.innerHTML = `<div class="box empty">${esc(e.message)}</div>`; }
  }
  const all = () => (S.me.appts || []).concat((S.me.invited || []).map((x) => Object.assign({ kind: 'with', status: 'on', guest: true, people: [] }, x)));
  function cls(a) { if (a.status === 'cancelled') return 'cx ' + (a.kind === 'me' ? 'me' : 'wait'); if (a.guest) return 'gst'; if (a.kind === 'me') return 'me'; const c = D.chip(a); return c.fg === '#2f8a4c' ? 'ok' : c.fg === '#b77a0a' ? 'wait' : 'no'; }
  function badge(a) { const c = D.chip(a); const k = a.guest ? 'gst' : a.kind === 'me' ? 'me' : cls(a).replace('cx ', ''); return `<span class="st ${k}">${esc(c.t)}</span>`; }
  function main() {
    const a = S.me.account;
    app.innerHTML = `<div class="top"><div class="who">${a.pic ? `<img class="${a.type === 'company' ? 's' : 'c'}" src="${esc(a.pic)}" alt="">` : '<img src="/assets/img/on-time-icon.svg" alt="" style="border:0">'}
      <div><h1 style="font-size:24px">${esc(a.name)}</h1><span class="sm muted">${a.type === 'company' ? 'حساب شركة' : 'حساب شخصي'} · <span dir="ltr">${esc('+' + a.phone)}</span></span></div></div>
      <div class="row"><button type="button" class="free ptsb" id="ptb" title="نقاطي">${S.me.cfg.free ? 'مجاناً · ' : ''}${a.points.balance} نقطة</button></div></div>
      <div class="tabs" id="tb">${[['cal', 'calendar', 'تقويمي'], ['add', 'plus', 'موعد جديد'], ['ppl', 'users', 'الأشخاص'], ['occ', 'gift', 'المناسبات'], ['msg', 'chat', 'الرسائل'], ['rep', 'star', 'تقاريري'], ['pts', 'gift', 'نقاطي'], ['set', 'dash', 'الإعدادات']]
        .map(([k, i, t]) => `<button data-v="${k}" class="${S.view === k ? 'on' : ''} ${k === 'add' ? 'add' : ''}"><span data-i="${i}"></span>${t}</button>`).join('')}</div><div id="vw"></div>`;
    $$('#tb button').forEach((b) => { b.onclick = () => go(b.dataset.v); });

    $('#ptb').onclick = () => go('pts');
    icons(); go(S.view);
  }
  function go(v, extra) { S.view = v; $$('#tb button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); const vw = $('#vw'); vw.innerHTML = ''; ({ cal, add, ppl, occ, msg, rep, pts, set })[v](vw, extra); icons(vw); }

  /* ---------- calendar ---------- */
  function cal(vw) {
    const d0 = S.day, y = +d0.slice(0, 4), m = +d0.slice(5, 7) - 1;
    const title = S.cal === 'month' ? D.MONTHS[m] + ' ' + y : S.cal === 'week' ? D.arDate(weekStart(d0)) + ' - ' + D.arDate(D.addDays(weekStart(d0), 6)) : D.arDate(d0);
    vw.innerHTML = `<div class="cal-h"><div class="seg" id="cv">${[['month', 'شهر'], ['week', 'أسبوع'], ['day', 'يوم']].map(([k, t]) => `<button data-k="${k}" class="${S.cal === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="nav"><button id="pv" aria-label="السابق">‹</button><h2>${esc(title)}</h2><button id="nx" aria-label="التالي">›</button></div><button class="btn ow sm" id="td">اليوم</button></div><div id="cb"></div>
      <div class="legend"><span class="st me">◆ التزامي</span><span class="st ok">مؤكد</span><span class="st wait">بانتظار الرد</span><span class="st no">اعتذر</span><span class="st gst">دعوة مقبولة</span></div>`;
    $$('#cv button', vw).forEach((b) => { b.onclick = () => { S.cal = b.dataset.k; go('cal'); }; });
    const step = (n) => { S.day = S.cal === 'month' ? new Date(Date.UTC(y, m + n, 1)).toISOString().slice(0, 10) : D.addDays(S.day, n * (S.cal === 'week' ? 7 : 1)); go('cal'); };
    $('#nx', vw).onclick = () => step(1); $('#pv', vw).onclick = () => step(-1); $('#td', vw).onclick = () => { S.day = today(); go('cal'); };
    const cb = $('#cb', vw), list = all(), on = (d) => list.filter((a) => a.date === d).sort((p, q) => (p.time < q.time ? -1 : 1));
    const perH = (d, big) => perOn(d).map((x) => big
      ? `<div class="it" data-per="${esc(x.id)}" style="background:${PC[x.color][1]};border:1px solid ${PC[x.color][0]}"><span class="tm" style="font-size:22px">${x.icon}</span><span class="tt"><b>${esc(x.name)}</b><span class="sm muted">اليوم ${dayNo(x, d)} من ${x.days} · ${D.arDate(x.from)} إلى ${D.arDate(x.to)}${x.place ? ' · 📍 ' + esc(x.place) : ''}</span></span></div>`
      : `<span data-per="${esc(x.id)}" title="${esc(x.name)}" style="display:block;height:6px;border-radius:3px;margin:2px 0;background:${PC[x.color][0]}"></span>${d === x.from || new Date(d + 'T00:00:00Z').getUTCDay() === 0 ? `<span class="sm" data-per="${esc(x.id)}" style="display:block;font-size:10px;line-height:1.2;color:${PC[x.color][0]};white-space:nowrap;overflow:hidden">${x.icon} ${esc(x.name)}</span>` : ''}`).join('');
    const occH = (d, big) => occOn(d).map((o) => big ? `<div class="it" data-occ="${esc(o.id)}" style="background:#fbf0f3;border:1px dashed #d99aac"><span class="tm" style="font-size:22px">${o.icon}</span><span class="tt"><b style="color:#7d2e45">${esc(o.title)}</b><span class="sm" style="color:#a3445f">${o.ageText ? esc(o.ageText) + ' · ' : ''}طول اليوم</span></span>${o.link ? `<a class="btn sm" style="background:#a3445f;color:#fff;margin-inline-start:auto" href="${esc(o.link)}" target="_blank" rel="noopener">💬 هنّئ</a>` : ''}</div>` : `<span class="ev" data-occ="${esc(o.id)}" style="background:#fbf0f3;color:#a3445f;border-color:#efcbd6">${o.icon} ${esc(o.name || o.title)}</span>`).join('');
    const evH = (a) => `<span class="ev ${cls(a)}" data-id="${esc(a.id)}">${D.arTime(a.time)} ${esc(a.title)}</span>`;
    if (S.cal === 'month') {
      const first = new Date(Date.UTC(y, m, 1)), st = first.getUTCDay(), n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      let h = D.DAYS.map((d) => `<div class="h">${d}</div>`).join('');
      for (let i = 0; i < st; i++) h += '<div></div>';
      for (let d = 1; d <= n; d++) { const day = d0.slice(0, 8) + String(d).padStart(2, '0'), l = on(day); h += `<div class="d ${day === today() ? 't' : ''}" data-day="${day}"><span class="n">${d}</span>${perH(day)}${occH(day)}${l.slice(0, 3).map(evH).join('')}${l.length > 3 ? `<span class="sm muted">+${l.length - 3}</span>` : ''}</div>`; }
      cb.innerHTML = `<div class="mgrid">${h}</div>`;
    } else if (S.cal === 'week') {
      const ws = weekStart(d0);
      cb.innerHTML = '<div class="wgrid">' + [0, 1, 2, 3, 4, 5, 6].map((i) => { const day = D.addDays(ws, i), l = on(day); return `<div class="c ${day === today() ? 't' : ''}" data-day="${day}"><h4>${D.DAYS[i]} ${+day.slice(8)}</h4>${perH(day)}${occH(day)}${l.map(evH).join('') || '<p class="sm muted" style="text-align:center">—</p>'}</div>`; }).join('') + '</div>';
    } else {
      const l = on(d0), oh = perH(d0, true) + occH(d0, true);
      cb.innerHTML = (oh ? '<div class="dlist" style="margin-bottom:8px">' + oh + '</div>' : '') + (l.length ? '<div class="dlist">' + l.map((a) => `<div class="it ${a.kind === 'me' ? 'me' : ''} ${a.guest ? 'gst' : ''}" data-id="${esc(a.id)}"><span class="tm">${D.arTime(a.time)}</span><span class="tt"><b>${esc(a.title)}</b><span class="sm muted">${a.ref ? '<span dir="ltr" style="font-family:monospace;letter-spacing:1px">#' + esc(a.ref) + '</span> ' : ''}${a.place ? '📍 ' + esc(a.place) : ''}${a.guest ? ' · من ' + esc(a.from) : (a.people || []).length ? ' · ' + a.people.length + ' أشخاص' : ''}</span></span>${badge(a)}</div>`).join('') + '</div>'
        : `<div class="empty">ما عندك مواعيد في هذا اليوم.<br><button class="btn g sm" id="ad1" style="margin-top:12px">+ أضف موعد</button></div>`);
      const ad1 = $('#ad1', cb); if (ad1) ad1.onclick = () => go('add', { date: d0 });
    }
    $$('[data-id]', cb).forEach((e) => { e.onclick = (ev) => { ev.stopPropagation(); detail(e.dataset.id); }; });
    $$('[data-day]', cb).forEach((e) => { e.onclick = () => { S.day = e.dataset.day; S.cal = 'day'; go('cal'); }; });
    $$('[data-per]', cb).forEach((e) => { e.onclick = (ev) => { ev.stopPropagation(); perForm((S.me.per || []).find((x) => x.id === e.dataset.per)); }; });
    $$('[data-occ]', cb).forEach((e) => { e.onclick = (ev) => { if (ev.target.closest('a')) return; ev.stopPropagation(); go('occ'); }; });
  }
  const weekStart = (d) => D.addDays(d, -new Date(d + 'T00:00:00Z').getUTCDay());

  /* ---------- one appointment ---------- */
  // the place as a Google Maps link: the map link when given, else a search for the place (Ali 8 Dec)
  const mapA = (a) => (a.place || a.map ? '<br>📍 <a href="' + esc(a.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.place)) + '" target="_blank" rel="noopener" style="color:var(--gold);text-decoration:underline">' + esc(a.place || 'الموقع') + '</a>' : '');
  function modal(html) {
    const m = document.createElement('div'); m.className = 'mod'; m.innerHTML = `<div class="in"><button class="x" aria-label="إغلاق">×</button>${html}</div>`;
    document.body.appendChild(m); m.onclick = (e) => { if (e.target === m) m.remove(); }; $('.x', m).onclick = () => m.remove(); icons(m); return m;
  }
  async function detail(id) {
    const a = all().find((x) => x.id === id); if (!a) return;
    if (a.guest) { modal(`<h2>${esc(a.title)}</h2><p><span class="st gst">دعوة مقبولة</span> دعوة من <b>${esc(a.from)}</b> وقبلتها</p><p>🗓 ${D.arDate(a.date)} · ⏰ ${D.arTime(a.time)}${mapA(a)}</p><p class="sm muted">هذا الموعد انضاف لتقويمك لأنك قبلته. أي تغيير يسويه صاحب الموعد يوصلك بالواتساب.</p>`); return; }
    const live = a.status === 'on' && a.date + a.time >= today() + nowHM();
    const ppl = (a.people || []).map((p) => { const s = STATE[p.state] || ['wait', p.state]; return `<div class="pp"><div><b>${esc(p.name)}</b> <span class="sm muted" dir="ltr">+${esc(p.phone)}</span>${p.busy ? ' <span class="st wait">مشغول بهالوقت</span>' : ''}<br><span class="sm muted">${p.invited ? 'وصلته الدعوة' : a.sendAt > Date.now() ? 'الدعوة تنرسل ' + tstamp(a.sendAt) : 'الدعوة بتنرسل قريب'}${p.nudged ? ' · ذكّرناه بالرد' : ''}</span></div><span class="st ${s[0]}">${s[1]}</span>
      ${p.prop && p.prop.state === 'wait' ? `<div class="prop">اقترح: <b>${D.arDate(p.prop.date)} الساعة ${D.arTime(p.prop.time)}</b>${p.prop.note ? '<br>ملاحظته: ' + esc(p.prop.note) : ''}<div class="row" style="margin-top:8px"><button class="btn g sm" data-ok="${esc(p.id)}">أوافق</button><button class="btn ow sm" data-no="${esc(p.id)}">ما أوافق</button></div></div>` : ''}</div>`; }).join('');
    const m = modal(`<p class="sm muted">${a.kind === 'me' ? '<span class="st me">◆ التزامي</span> تذكير لي' : 'موعد مع ' + a.people.length + (a.people.length > 1 ? ' أشخاص' : ' شخص')}${a.series ? ' · موعد متكرر' : ''}${a.status === 'cancelled' ? ' · <span class="st no">ملغي</span>' : ''}${a.ref ? ' · رقم الموعد <b dir="ltr" style="font-family:monospace;letter-spacing:2px;color:var(--gold)">' + esc(a.ref) + '</b>' : ''}</p>
      <h2>${esc(a.title)}</h2><p>🗓 ${D.arDate(a.date)} · ⏰ ${D.arTime(a.time)}${mapA(a)}${a.note ? '<br><span class="muted">' + esc(a.note) + '</span>' : ''}</p>${a.gnote ? `<div style="margin:8px 0;padding:10px 14px;background:#fdf3dc;border-inline-start:4px solid var(--gold);border-radius:10px"><b class="sm" style="color:#8a6a2c">📌 ملاحظات للمدعوين</b><div style="white-space:pre-line">${esc(a.gnote)}</div></div>` : ''}
      <p class="sm muted">التذكير: ${(a.rem || []).map(remName).join(' و ') || '—'}${a.kind === 'with' ? (a.remindMe ? ' · يذكرني أنا بعد' : '') : ''}</p>
      ${a.card ? `<img src="${esc(a.card)}" alt="بطاقة الموعد" style="width:100%;border-radius:12px;border:1px solid var(--sand);margin-bottom:10px">` : ''}
      ${ppl ? `<h3 style="margin-top:6px">الحضور</h3>${ppl}` : ''}
      ${live ? `<div id="tm" class="hide box" style="margin:12px 0 0;padding:14px"><div class="g2"><label class="f">التاريخ<input type="date" id="nd" value="${a.date}" min="${today()}"></label><label class="f">الوقت<input type="time" id="nt" value="${a.time}"></label></div><button class="btn g sm" id="svt">احفظ الوقت الجديد${a.kind === 'with' ? ' وبلّغهم' : ''}</button></div>
      <div class="row" style="margin-top:14px"><button class="btn ow sm" id="ch">تغيير الوقت</button>${a.sendAt > Date.now() ? '<button class="btn g sm" id="snow">أرسل الدعوة الحين</button>' : '<button class="btn ow sm" id="rn">ذكّر الحين</button>'}<button class="btn red sm" id="cx">إلغاء الموعد</button>${a.series ? '<button class="btn red sm" id="cxa">إلغاء كل التكرارات الجاية</button>' : ''}</div>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn ow sm" id="rm" style="color:#b3261e">🗑 احذف الموعد</button></div>
      <p class="err" id="er"></p><div id="lg"></div>`);
    const run = async (fn, btn, keep) => { $('#er', m).textContent = ''; busy(btn, true); try { S.me = await fn(); if (!keep) m.remove(); go(S.view); if (keep) detail(id); } catch (e) { $('#er', m).textContent = e.message; } finally { busy(btn, false); } };
    $$('[data-ok]', m).forEach((b) => { b.onclick = () => { m.remove(); run(() => act('decide', { id, pid: b.dataset.ok, ok: true }), b, true); }; });
    $$('[data-no]', m).forEach((b) => { b.onclick = () => { m.remove(); run(() => act('decide', { id, pid: b.dataset.no, ok: false }), b, true); }; });
    /* «احذف» (Ali 8 Dec): gone from the calendar for good, even an old one; a coming one is cancelled first */
    $('#rm', m).onclick = () => { if (confirm(live && a.kind === 'with' ? 'نحذف الموعد؟ بنبلغ الأشخاص إنه انلغى، وما راح تشوفه في رزنامتك بعدها.' : live ? 'نحذف الموعد؟ ينلغى وما راح تشوفه في رزنامتك بعدها.' : 'نحذف هذا الموعد من رزنامتك نهائياً؟')) run(() => act('remove', { id }), $('#rm', m)); };
    if (live) {
      $('#ch', m).onclick = () => $('#tm', m).classList.toggle('hide');
      $('#svt', m).onclick = () => run(() => act('time', { id, date: $('#nd', m).value, time: $('#nt', m).value }), $('#svt', m));
      const snow = $('#snow', m); if (snow) snow.onclick = () => { m.remove(); run(() => act('sendNow', { id }), snow, true); };
      if ($('#rn', m)) $('#rn', m).onclick = () => run(async () => { const r = await act('remind', { id }); $('#er', m).className = 'okm'; return r; }, $('#rn', m), true);
      $('#cx', m).onclick = () => { if (confirm(a.kind === 'with' ? 'نلغي الموعد ونبلغ الأشخاص؟' : 'نلغي هذا الموعد؟')) run(() => act('cancel', { id }), $('#cx', m)); };
      const cxa = $('#cxa', m); if (cxa) cxa.onclick = () => { if (confirm('نلغي هذا الموعد وكل تكراراته الجاية؟')) run(() => act('cancel', { id, all: true }), cxa); };
    }
    if (a.kind === 'with') { try { const r = await act('messages', {}); const l = r.msgs.filter((x) => x.appt === id); if (l.length) $('#lg', m).innerHTML = '<h3 style="margin:14px 0 8px">سجل الرسائل</h3><div class="msgs">' + l.slice().reverse().map(bubble).join('') + '</div>'; } catch (e) { /* no log */ } }
  }
  const tstamp = (t) => { const d = new Date(t + 3 * 3600000).toISOString(); return D.arDate(d.slice(0, 10)) + ' ' + D.arTime(d.slice(11, 16)); };
  const KIND = { invite: 'الدعوة', nudge: 'تذكير بالرد', rem: 'تذكير', me: 'تذكير لك', status: 'رد وصلك', prop: 'اقتراح وقت', busy: 'تنبيه انشغال', change: 'تغيير الوقت', cancel: 'إلغاء', daily: 'ملخص الصبح', week: 'ملخص الأسبوع', month: 'ملخص الشهر', reply: 'رد', answer: 'ردنا', team: 'رد كفراتي إيفنتس' };
  function bubble(x) {
    const tick = x.dir === 'in' ? '' : x.status === 'read' ? ' · ✓✓ قرأها' : x.status === 'delivered' ? ' · ✓✓ وصلت' : x.status === 'failed' ? ' · ما وصلت' : ' · ✓ انرسلت';
    return `<div class="m ${x.dir === 'in' ? 'in' : 'out'}"><div class="b">${esc(x.text || '')}${(x.buttons || []).length ? '<div class="btns">' + x.buttons.map((b) => `<span>${esc(b)}</span>`).join('') + '</div>' : ''}</div><small>${x.dir === 'in' ? esc(x.name) + ' · ' : 'إلى ' + esc(x.name) + ' · '}${KIND[x.kind] || ''} · ${tstamp(x.at)}${tick}</small></div>`;
  }

  /* ---------- new appointment ---------- */
  function add(vw, pre) {
    const cfg = S.me.cfg, set = S.me.account.set, F = { kind: 'with', rem: (set.rem || [60]).slice(0, 2), days: [], people: [{ name: '', phone: '' }], label: { ar: 'دعوة', en: 'INVITATION' } };
    vw.innerHTML = `<div class="box"><div class="typ t3" id="kd"><button type="button" data-k="me"><div class="ic"><span data-i="clock"></span></div><b>تذكير لي</b><small>«تذكيراتي»: نذكرك بالواتساب مرة أو مرتين بالوقت اللي تختاره.</small></button>
      <button type="button" data-k="with" class="on"><div class="ic"><span data-i="users"></span></div><b>موعد مع شخص</b><small>«موعد مع»: نرسل له دعوة يقبلها أو يعتذر، ونذكره، ونبلغك بالرد. إلى ${cfg.groupMax} أشخاص.</small></button>
      <button type="button" data-per="1"><div class="ic"><span data-i="calendar"></span></div><b>فترة</b><small>إجازة، سفر، دورة… من تاريخ إلى تاريخ. تطلع في رزنامتك ونذكرك قبلها.</small></button></div>
      <label class="f">عنوان الموعد<input id="tt" maxlength="80" placeholder="مثال: جلسة متابعة"></label>
      <div class="g3"><label class="f">التاريخ<input type="date" id="dt" min="${today()}" value="${(pre && pre.date) || today()}"></label><label class="f">الوقت<input type="time" id="tm" value="${D.addDays ? '17:00' : ''}"></label>
      <label class="f">المدة<select id="du"><option value="30">30 دقيقة</option><option value="60" selected>ساعة</option><option value="90">ساعة ونص</option><option value="120">ساعتين</option><option value="180">3 ساعات</option></select></label></div>
      <div class="g2"><label class="f">المكان (اختياري)<input id="pl" maxlength="120" placeholder="مثال: عيادة النخبة، السالمية"></label><label class="f">رابط الخريطة (اختياري)<input id="mp" dir="ltr" placeholder="https://maps.app.goo.gl/..."></label></div>
      <label class="f">ملاحظة لك (ما تنرسل)<input id="nt" maxlength="200"></label>
      <label class="f" id="gnw">ملاحظات للمدعوين (اختياري) <span class="sm muted">تطلع لهم في صفحة الدعوة بلون مميز، وما تنرسل بالواتساب</span><textarea id="gn" maxlength="400" rows="3" placeholder="مثال: تعال قبل الموعد بـ 10 دقايق. الموقف من الباب الخلفي."></textarea></label>
      <div id="pw"><h3 style="margin:8px 0">الأشخاص <span class="sm muted">(إلى ${cfg.groupMax})</span></h3>
      <div id="pk" class="hide" style="margin-bottom:10px"><div id="pkgw" class="hide" style="margin-bottom:10px"><p class="sm muted" style="margin-bottom:6px">اختر مجموعة:</p><div class="chips" id="pkg" style="flex-wrap:wrap"></div></div><p class="sm muted" style="margin-bottom:6px">اختر من أشخاصك:</p><input id="pks" placeholder="ابحث بالاسم أو الرقم" style="max-width:280px;margin-bottom:8px"><div class="chips" id="pkl" style="flex-wrap:wrap"></div></div><div id="pr"></div><button class="btn ow sm" id="ap" type="button">+ شخص</button>
      <div id="cf"></div>
      <label class="chk"><input type="checkbox" id="rm" checked>ذكرني أنا بعد بنفس أوقات التذكير</label>
      <label class="chk hide" id="snw"><input type="checkbox" id="sn">اعرض أسماء المدعوين لبعض (موعد جماعي)</label>
      <h3 style="margin:14px 0 8px">إرسال الدعوة</h3><div class="chips" id="sw"><button type="button" data-s="now" class="on">أرسل الحين</button><button type="button" data-s="at">حدد وقت الإرسال</button></div>
      <div id="sww" class="hide" style="margin-top:8px"><div class="g2"><label class="f">يوم الإرسال<input type="date" id="sd" min="${today()}" value="${today()}"></label><label class="f">ساعة الإرسال<input type="time" id="sh" value="10:00"></label></div>
      <p class="sm muted" style="margin:0">الدعوة تنرسل لهم بهالوقت، ولازم يكون قبل الموعد بنص ساعة على الأقل. إذا اخترت وقت بين ${esc(cfg.quietFrom)} و${esc(cfg.quietTo)} تنرسل الساعة ${esc(cfg.quietTo)}.</p></div></div>
      <h3 style="margin:14px 0 8px">التذكير <span class="sm muted">(اختياري، مرة أو مرتين)</span></h3><div class="chips" id="rc"><button type="button" id="rc0">بدون تذكير</button>${REM.map(([m, t]) => `<button type="button" data-m="${m}">${t}</button>`).join('')}<button type="button" id="rcu">وقت ثاني…</button></div>
      <div id="rcw" class="hide row" style="margin-top:8px"><input type="number" id="rcn" min="1" max="10080" style="width:120px" placeholder="كم"><select id="rcs" style="width:130px"><option value="1">دقيقة قبل</option><option value="60">ساعة قبل</option><option value="1440">يوم قبل</option></select><button class="btn ow sm" id="rca" type="button">أضف</button></div>
      <h3 style="margin:16px 0 8px">التكرار <span class="sm muted">(اختياري، مثل: الأحد والثلاثاء لمدة 8 أسابيع)</span></h3>
      <div class="chips" id="rp"><button type="button" id="rp0" class="on">بدون تكرار</button>${D.DAYS.map((d, i) => `<button type="button" data-d="${i}">${d}</button>`).join('')}</div>
      <div id="rpw" class="hide" style="margin-top:8px"><label class="f" style="max-width:220px">لمدة<select id="wk">${[1, 2, 3, 4, 6, 8, 10, 12].map((n) => `<option value="${n}"${n === 4 ? ' selected' : ''}>${n} ${n > 2 ? 'أسابيع' : n === 2 ? 'أسبوعين' : 'أسبوع'}</option>`).join('')}</select></label></div>
      <div id="cw"><h3 style="margin:16px 0 8px">بطاقة الموعد <span class="sm muted">(تطلع مع الدعوة بالواتساب)</span></h3><p class="sm muted" style="margin-bottom:6px">الكلمة اللي فوق البطاقة:</p><div class="chips" id="lb" style="flex-wrap:wrap">${LBL.map(([a, e], i) => `<button type="button" data-l="${i}" class="${i ? '' : 'on'}">${a} · ${e}</button>`).join('')}<button type="button" data-l="c">كلمة ثانية…</button></div><div id="lbw" class="hide row" style="margin:8px 0"><input id="lba" maxlength="20" placeholder="بالعربي، مثال: حفل تخرج" style="max-width:200px"><input id="lbe" maxlength="20" dir="ltr" placeholder="English (optional)" style="max-width:200px"></div><p class="sm muted" style="margin:6px 0">كل شخص توصله بطاقة باسمه.</p><canvas class="prev" id="cv"></canvas></div>
      <p class="sm muted" style="margin-top:12px">تنرسل الرسائل بقوالب ثابتة من رقم كفراتي إيفنتس الرسمي، وفيها زر «إيقاف الرسائل». ما نرسل للأشخاص من ${esc(cfg.quietFrom)} إلى ${esc(cfg.quietTo)}، ونذكّر اللي ما رد مرة وحدة بس.</p>
      <p class="err" id="er"></p><button class="btn g" id="sv">اعتمد الموعد <span data-i="arrow"></span></button>
      <span class="sm muted" id="cost" style="margin-inline-start:10px"></span></div>`;
    const kd = (k) => { F.kind = k; $$('#kd button', vw).forEach((b) => b.classList.toggle('on', b.dataset.k === k)); $('#pw', vw).classList.toggle('hide', k !== 'with'); $('#cw', vw).classList.toggle('hide', k !== 'with'); $('#gnw', vw).classList.toggle('hide', k !== 'with'); cost(); draw(); };
    $$('#lb button', vw).forEach((b) => { b.onclick = () => { $$('#lb button', vw).forEach((x) => x.classList.toggle('on', x === b)); const c = b.dataset.l === 'c'; $('#lbw', vw).classList.toggle('hide', !c); if (c) { $('#lba', vw).focus(); F.label = { ar: $('#lba', vw).value.trim(), en: $('#lbe', vw).value.trim() }; } else { const [a, e] = LBL[+b.dataset.l]; F.label = { ar: a, en: e }; } draw(); }; });
    ['#lba', '#lbe'].forEach((q) => { $(q, vw).oninput = () => { F.label = { ar: $('#lba', vw).value.trim(), en: $('#lbe', vw).value.trim() }; draw(); }; });
    $$('#kd button', vw).forEach((b) => { b.onclick = () => (b.dataset.per ? perForm() : kd(b.dataset.k)); });
    const rows = () => {
      $('#pr', vw).innerHTML = F.people.map((p, i) => `<div class="prow"><input data-n="${i}" placeholder="الاسم" maxlength="50" value="${esc(p.name)}"><input data-p="${i}" placeholder="رقم الواتساب" inputmode="tel" dir="ltr" value="${esc(p.phone)}"><button type="button" data-x="${i}" aria-label="حذف">×</button></div>`).join('');
      $$('[data-n]', vw).forEach((e) => { e.oninput = () => { F.people[+e.dataset.n].name = e.value; draw(); }; });
      $$('[data-p]', vw).forEach((e) => { e.oninput = () => { F.people[+e.dataset.p].phone = e.value; }; e.onchange = check; });
      $$('[data-x]', vw).forEach((e) => { e.onclick = () => { F.people.splice(+e.dataset.x, 1); if (!F.people.length) F.people.push({ name: '', phone: '' }); rows(); check(); }; });
      $('#ap', vw).classList.toggle('hide', F.people.length >= cfg.groupMax); $('#snw', vw).classList.toggle('hide', F.people.length < 2); cost();
    };
    F.send = 'now';
    $$('#sw [data-s]', vw).forEach((b) => { b.onclick = () => { F.send = b.dataset.s; $$('#sw [data-s]', vw).forEach((x) => x.classList.toggle('on', x === b)); $('#sww', vw).classList.toggle('hide', F.send !== 'at'); }; });
    $('#ap', vw).onclick = () => { if (F.people.length < cfg.groupMax) { F.people.push({ name: '', phone: '' }); rows(); } };
    rows();
    /* people already invited before: pick them (favourites first, hidden ones left out) (Ali 8 Dec) */
    let book = [], groups = [];
    const l8 = (v) => String(v || '').replace(/\D/g, '').slice(-8);
    const pkDraw = () => {
      const q = $('#pks', vw).value.trim(), chosen = F.people.map((p) => l8(p.phone));
      const l = book.filter((p) => !p.hide && !p.stop && (!q || p.name.includes(q) || String(p.phone).includes(q.replace(/\D/g, '') || '§'))).slice(0, 24);
      $('#pkl', vw).innerHTML = l.map((p) => `<button type="button" data-ph="${esc(p.phone)}" class="${chosen.includes(l8(p.phone)) ? 'on' : ''}">${p.fav ? '★ ' : ''}${esc(p.name)}</button>`).join('') || '<span class="sm muted">ما فيه أحد بهالاسم.</span>';
      $$('#pkl [data-ph]', vw).forEach((b) => { b.onclick = () => {
        const p = book.find((x) => x.phone === b.dataset.ph), k = l8(p.phone), i = F.people.findIndex((x) => l8(x.phone) === k);
        if (i >= 0) { F.people.splice(i, 1); if (!F.people.length) F.people.push({ name: '', phone: '' }); }
        else {
          const e = F.people.findIndex((x) => !x.name.trim() && !x.phone.trim());
          if (e >= 0) F.people[e] = { name: p.name, phone: k }; else if (F.people.length < cfg.groupMax) F.people.push({ name: p.name, phone: k }); else return toast('الحد ' + cfg.groupMax + ' شخص للموعد');
        }
        rows(); pkDraw(); check();
      }; });
      $('#pkgw', vw).classList.toggle('hide', !groups.length);
      $('#pkg', vw).innerHTML = groups.map((g) => { const on = g.people.length && g.people.every((p) => chosen.includes(l8(p.phone))); return `<button type="button" data-g="${g.id}" class="${on ? 'on' : ''}">👥 ${esc(g.name)} <span class="sm">(${g.people.length})</span></button>`; }).join('');
      $$('#pkg [data-g]', vw).forEach((b) => { b.onclick = () => {
        const g = groups.find((x) => x.id === b.dataset.g), ks = g.people.map((p) => l8(p.phone));
        if (b.classList.contains('on')) F.people = F.people.filter((x) => !ks.includes(l8(x.phone)));
        else {
          F.people = F.people.filter((x) => x.name.trim() || x.phone.trim());
          let cut = 0;
          g.people.forEach((p) => { if (F.people.some((x) => l8(x.phone) === l8(p.phone))) return; if (F.people.length >= cfg.groupMax) { cut++; return; } F.people.push({ name: p.name, phone: l8(p.phone) }); });
          if (cut) toast('الحد ' + cfg.groupMax + ' شخص للموعد، ما انضاف ' + cut);
        }
        if (!F.people.length) F.people.push({ name: '', phone: '' });
        rows(); pkDraw(); check();
      }; });
    };
    act('people', {}).then((r) => { book = r.people || []; groups = (r.groups || []).filter((g) => g.people.length); if ((groups.length || book.some((p) => !p.hide && !p.stop)) && $('#pk', vw)) { $('#pk', vw).classList.remove('hide'); $('#pks', vw).oninput = pkDraw; pkDraw(); } }).catch(() => {});
    // only reminders that can still happen before the appointment (Ali 8 Dec); with repeat days later dates can use any
    const minsLeft = () => { const d = $('#dt', vw).value, t = $('#tm', vw).value; if (!d || !t || F.days.length) return Infinity; return (Date.parse(d + 'T' + t + ':00Z') - kwNow().getTime()) / 60000; };
    const remFit = () => {
      const left = minsLeft();
      $$('#rc [data-m]', vw).forEach((b) => b.classList.toggle('hide', +b.dataset.m > 0 && +b.dataset.m >= left));
      const keep = F.rem.filter((m) => m === 0 || m < left);
      if (keep.length !== F.rem.length) { F.rem = keep; remDraw(); cost(); }
    };
    const remDraw = () => { $('#rc0', vw).classList.toggle('on', !F.rem.length); $$('#rc [data-m]', vw).forEach((b) => b.classList.toggle('on', F.rem.includes(+b.dataset.m))); const ex = F.rem.filter((m) => !REM.some((r) => r[0] === m)); $('#rcu', vw).textContent = ex.length ? remName(ex[0]) + ' ✓' : 'وقت ثاني…'; $('#rcu', vw).classList.toggle('on', ex.length > 0); };
    $$('#rc [data-m]', vw).forEach((b) => { b.onclick = () => { const m = +b.dataset.m; F.rem = F.rem.includes(m) ? F.rem.filter((x) => x !== m) : F.rem.concat([m]).slice(-2); remDraw(); cost(); }; });
    $('#rc0', vw).onclick = () => { F.rem = []; remDraw(); cost(); };
    $('#rcu', vw).onclick = () => $('#rcw', vw).classList.toggle('hide');
    $('#rca', vw).onclick = () => { const m = Math.round(+$('#rcn', vw).value * +$('#rcs', vw).value); if (m > 0 && m <= 10080 && m < minsLeft()) { F.rem = F.rem.filter((x) => REM.some((r) => r[0] === x)).concat([m]).slice(-2); remDraw(); $('#rcw', vw).classList.add('hide'); } };
    remDraw(); remFit();
    ['#dt', '#tm'].forEach((q) => { ['input', 'change'].forEach((ev) => $(q, vw).addEventListener(ev, remFit)); });
    const rpDraw = () => { $('#rp0', vw).classList.toggle('on', !F.days.length); $$('#rp [data-d]', vw).forEach((b) => b.classList.toggle('on', F.days.includes(+b.dataset.d))); $('#rpw', vw).classList.toggle('hide', !F.days.length); remFit(); cost(); };
    $('#rp0', vw).onclick = () => { F.days = []; rpDraw(); };
    $$('#rp [data-d]', vw).forEach((b) => { b.onclick = () => { const d = +b.dataset.d; F.days = F.days.includes(d) ? F.days.filter((x) => x !== d) : F.days.concat([d]); rpDraw(); }; });
    $('#wk', vw).onchange = cost;
    function count() { if (!F.days.length) return 1; let n = 0; const d0 = $('#dt', vw).value, w = +$('#wk', vw).value; for (let i = 0; i < w * 7; i++) if (F.days.includes(new Date(D.addDays(d0, i) + 'T00:00:00Z').getUTCDay())) n++; return Math.max(1, n); }
    function cost() { const n = count(), per = F.kind === 'with' ? cfg.cost.with : F.rem.length ? cfg.cost.me : 0; $('#cost', vw).textContent = (n > 1 ? n + ' مواعيد · ' : '') + (n * per ? (n * per) + ' نقطة' : 'بدون نقاط') + (cfg.free ? ' (مجاناً حالياً)' : ''); }
    cost();
    let ct = 0;
    async function check() {
      clearTimeout(ct); ct = setTimeout(async () => {
        if (F.kind !== 'with' || !$('#tm', vw)) return;
        const ppl = F.people.filter((p) => p.phone.replace(/\D/g, '').length >= 8);
        if (!ppl.length || !$('#tm', vw).value) { $('#cf', vw).innerHTML = ''; return; }
        try {
          const r = await act('check', { date: $('#dt', vw).value, time: $('#tm', vw).value, dur: $('#du', vw).value, people: ppl.map((p) => ({ name: p.name || '-', phone: p.phone })) });
          $('#cf', vw).innerHTML = (r.busy || []).map((b) => `<div class="warn">⚠️ <b>${esc(b.name)}</b> عنده ارتباط في هذا الوقت، واحتمال يعتذر. إذا غيرت الوقت يكون أحسن.${b.free.length ? `<div class="slots"><span class="sm">أوقات فاضية عنده ذاك اليوم:</span>${b.free.map((t) => `<button type="button" class="btn ow sm" data-t="${t}">${D.arTime(t)}</button>`).join('')}</div>` : ''}</div>`).join('');
          $$('#cf [data-t]', vw).forEach((b) => { b.onclick = () => { $('#tm', vw).value = b.dataset.t; check(); draw(); }; });
        } catch (e) { $('#cf', vw).innerHTML = ''; }
      }, 400);
    }
    let dt = 0;
    function draw() { clearTimeout(dt); dt = setTimeout(async () => { if (F.kind !== 'with' || !$('#cv', vw)) return; const fp = F.people.find((p) => p.name.trim()); const c = await D.card(val(), S.me.account, { to: fp ? fp.name.trim() : '' }); const cv = $('#cv', vw); if (!cv) return; cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); }, 250); }
    // card follows the form live: typing, pickers (Safari fires only change), chips
    ['#tt', '#dt', '#tm', '#pl', '#mp'].forEach((s) => { ['input', 'change', 'keyup'].forEach((ev) => $(s, vw).addEventListener(ev, draw)); });
    ['#dt', '#tm', '#du'].forEach((s) => { $(s, vw).addEventListener('change', () => { check(); cost(); }); });
    const val = () => ({ kind: F.kind, title: $('#tt', vw).value.trim() || 'عنوان الموعد', date: $('#dt', vw).value, time: $('#tm', vw).value || '17:00', place: $('#pl', vw).value.trim(), map: $('#mp', vw).value.trim(), label: F.label });
    kd('with');
    $('#sv', vw).onclick = async () => {
      $('#er', vw).textContent = ''; const btn = $('#sv', vw); busy(btn, true);
      try {
        const data = { kind: F.kind, title: $('#tt', vw).value, date: $('#dt', vw).value, time: $('#tm', vw).value, dur: +$('#du', vw).value, place: $('#pl', vw).value, map: $('#mp', vw).value, note: $('#nt', vw).value, gnote: F.kind === 'with' ? $('#gn', vw).value : '',
          rem: F.rem, remindMe: $('#rm', vw).checked, showNames: $('#sn', vw).checked, repeat: F.days.length ? { days: F.days, weeks: +$('#wk', vw).value } : null };
        if (F.kind === 'with' && F.send === 'at') { data.sendDate = $('#sd', vw).value; data.sendTime = $('#sh', vw).value; if (!data.sendDate || !data.sendTime) throw new Error('اختر يوم وساعة إرسال الدعوة.'); }
        if (F.kind === 'with') { data.people = F.people.filter((p) => p.name.trim() || p.phone.trim()); data.label = F.label; if (data.title.trim()) { data.card = (await D.card(data, S.me.account)).toDataURL('image/jpeg', 0.86); data.cards = {}; for (const p of data.people) { const k = l8(p.phone); if (k.length === 8 && p.name.trim()) data.cards[k] = (await D.card(data, S.me.account, { to: p.name.trim() })).toDataURL('image/jpeg', 0.84); } } }
        const r = await act('add', data);
        S.me = r; S.day = data.date; S.cal = 'day'; go('cal');
        const n = (r.made || []).length;
        toast(F.kind === 'with' ? (data.sendDate ? 'اعتمدنا الموعد ✅ الدعوة تنرسل ' + D.arDate(data.sendDate) + ' الساعة ' + D.arTime(data.sendTime) + '.' : 'اعتمدنا الموعد ✅ الدعوة بتوصلهم على الواتساب خلال دقيقة.') : 'انحفظ ✅ بنذكرك بالواتساب' + (n > 1 ? ' (' + n + ' مواعيد)' : '') + '.');
      } catch (e) { $('#er', vw).textContent = e.message; } finally { busy(btn, false); }
    };
  }
  function toast(t) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#0E0E0E;color:#fff;padding:12px 20px;border-radius:999px;z-index:90;font-size:15px;max-width:92%'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 4500); }

  /* ---------- people ---------- */
  async function ppl(vw) {
    vw.innerHTML = '<div class="box"><div class="row" style="justify-content:space-between"><h2>الأشخاص</h2><div class="row" style="gap:14px"><label class="chk" style="margin:0"><input type="checkbox" id="shh">أظهر المخفيين</label><button class="btn g sm" id="adp">+ إضافة شخص</button></div></div><p class="muted sm">كل اللي دزيت لهم مواعيد أو أضفتهم، ونسبة الحضور. ★ المفضلين يطلعون أول شي في «موعد جديد»، والمخفيين ما يطلعون فيه.</p><div id="pl" class="empty">جاري التحميل…</div></div><div class="box" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2>المجموعات</h2><button class="btn g sm" id="adg">+ مجموعة جديدة</button></div><p class="muted sm">سوّ مجموعة (إلى ' + S.me.cfg.groupMax + ' شخص) وبعدين في «موعد جديد» اختر المجموعة كلها بضغطة وحدة.</p><div id="gl" class="empty">جاري التحميل…</div></div>';
    let list = [], groups = [];
    const gdraw = () => {
      $('#gl', vw).outerHTML = `<div id="gl">${groups.length ? `<div class="grps">${groups.map((g) => `<div class="grp"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><b>${esc(g.name)}</b> <span class="sm muted">· ${g.people.length} ${g.people.length === 1 ? 'شخص' : 'أشخاص'}</span></div><div class="row" style="gap:6px"><button class="btn ow sm" data-ge="${g.id}">تعديل</button><button class="btn ow sm" data-gd="${g.id}">حذف</button></div></div><p class="sm muted" style="margin-top:6px">${g.people.map((p) => esc(p.name)).join('، ')}</p></div>`).join('')}</div>` : '<div class="empty">ما عندك مجموعات بعد.</div>'}</div>`;
      $$('[data-ge]', vw).forEach((b) => { b.onclick = () => gform(groups.find((g) => g.id === b.dataset.ge)); });
      $$('[data-gd]', vw).forEach((b) => { b.onclick = async () => { const g = groups.find((x) => x.id === b.dataset.gd); if (!confirm('تحذف مجموعة «' + g.name + '»؟ الأشخاص يبقون عندك.')) return; b.disabled = true; try { const r = await act('group', { id: g.id, del: true }); groups = r.groups; list = r.people; gdraw(); } catch (e) { toast(e.message); b.disabled = false; } }; });
    };
    const gform = (g) => {
      const max = S.me.cfg.groupMax, l8 = (v) => String(v || '').replace(/\D/g, '').slice(-8);
      const sel = new Map((g ? g.people : []).map((p) => [l8(p.phone), { name: p.name, phone: p.phone }]));
      const m = modal(`<h3 style="margin-bottom:10px">${g ? 'تعديل المجموعة' : 'مجموعة جديدة'}</h3><label class="f">اسم المجموعة<input id="gnm" maxlength="40" placeholder="مثال: العائلة، فريق العمل" value="${g ? esc(g.name) : ''}"></label><p class="sm" style="margin:8px 0 6px">اختر الأشخاص <span class="sm muted" id="gct"></span></p><input id="gsq" placeholder="ابحث بالاسم أو الرقم" style="margin-bottom:8px"><div class="chips" id="gpk" style="flex-wrap:wrap;max-height:220px;overflow:auto"></div><p class="sm" style="margin:12px 0 6px">أو أضف رقم جديد:</p><div style="display:flex;gap:6px;align-items:center"><input id="gan" maxlength="50" placeholder="الاسم" style="flex:1;min-width:0;margin:0"><input id="gap" inputmode="tel" dir="ltr" placeholder="9XXXXXXX" style="flex:1;min-width:0;margin:0"><button class="btn ow sm" id="gad" type="button">أضف</button></div><p class="err" id="ger"></p><button class="btn g sm" id="gsv">احفظ المجموعة</button>`);
      const pdraw = () => {
        const q = $('#gsq', m).value.trim(), all = list.filter((p) => !p.hide || sel.has(l8(p.phone)));
        sel.forEach((v, k) => { if (!all.some((p) => l8(p.phone) === k)) all.unshift(v); });
        const l = all.filter((p) => !q || p.name.includes(q) || String(p.phone).includes(q.replace(/\D/g, '') || '§'));
        $('#gpk', m).innerHTML = l.map((p) => `<button type="button" data-k="${l8(p.phone)}" class="${sel.has(l8(p.phone)) ? 'on' : ''}">${sel.has(l8(p.phone)) ? '✓ ' : ''}${esc(p.name)}</button>`).join('') || '<span class="sm muted">ما فيه أحد. أضف رقم جديد تحت.</span>';
        $('#gct', m).textContent = '(' + sel.size + ' من ' + max + ')';
        $$('#gpk [data-k]', m).forEach((b) => { b.onclick = () => { const k = b.dataset.k; if (sel.has(k)) sel.delete(k); else { if (sel.size >= max) return toast('المجموعة إلى ' + max + ' شخص'); const p = all.find((x) => l8(x.phone) === k); sel.set(k, { name: p.name, phone: p.phone }); } pdraw(); }; });
      };
      $('#gsq', m).oninput = pdraw;
      $('#gad', m).onclick = () => { const n = $('#gan', m).value.trim(), ph = $('#gap', m).value.replace(/\D/g, ''), k = ph.slice(-8); $('#ger', m).textContent = ''; if (!n) return ($('#ger', m).textContent = 'اكتب الاسم.'); if (k.length < 8) return ($('#ger', m).textContent = 'اكتب رقم واتساب صحيح (8 أرقام).'); if (sel.size >= max && !sel.has(k)) return ($('#ger', m).textContent = 'المجموعة إلى ' + max + ' شخص.'); sel.set(k, { name: n, phone: ph }); $('#gan', m).value = ''; $('#gap', m).value = ''; pdraw(); };
      $('#gsv', m).onclick = async () => { const btn = $('#gsv', m); busy(btn, true); $('#ger', m).textContent = ''; try { const r = await act('group', { id: g ? g.id : '', name: $('#gnm', m).value, people: Array.from(sel.values()) }); groups = r.groups; list = r.people; m.remove(); draw(); gdraw(); toast('انحفظت المجموعة ✅'); } catch (e) { $('#ger', m).textContent = e.message; } finally { busy(btn, false); } };
      pdraw(); $('#gnm', m).focus();
    };
    $('#adg', vw).onclick = () => gform(null);
    const draw = () => {
      const sh = $('#shh', vw).checked, l = list.filter((p) => sh || !p.hide), hid = list.filter((p) => p.hide).length;
      $('#pl', vw).outerHTML = `<div id="pl">${list.length ? `<div style="overflow:auto"><table class="tbl"><tr><th></th><th>الاسم</th><th>الرقم</th><th>المواعيد</th><th>أكد</th><th>اعتذر</th><th>نسبة الحضور</th><th></th></tr>${l.map((p) => `<tr style="${p.hide ? 'opacity:.5' : ''}"><td><button class="btn ow sm" data-fav="${esc(p.phone)}" title="${p.fav ? 'شيله من المفضلة' : 'خله مفضل'}" style="padding:4px 10px;color:var(--gold)">${p.fav ? '★' : '☆'}</button></td><td><b>${esc(p.name)}</b>${p.hide ? ' <span class="sm muted">(مخفي)</span>' : ''}</td><td dir="ltr" style="text-align:right">+${esc(p.phone)}</td><td>${p.total}</td><td>${p.yes}</td><td>${p.no}</td><td>${p.rate == null ? '—' : p.rate + '%'}</td><td style="white-space:nowrap">${p.stop ? '<span class="st stop">أوقف الرسائل</span> ' : ''}<button class="btn ow sm" data-ed="${esc(p.phone)}">تعديل</button> <button class="btn ow sm" data-hd="${esc(p.phone)}">${p.hide ? 'أظهره' : 'أخفيه'}</button></td></tr>`).join('')}</table></div>${!sh && hid ? `<p class="sm muted" style="margin-top:8px">${hid} مخفي.</p>` : ''}` : '<div class="empty">ما عندك أشخاص بعد. اضغط «+ إضافة شخص».</div>'}</div>`;
      const put = async (b, v) => { b.disabled = true; try { list = (await act('person', v)).people; draw(); } catch (e) { toast(e.message); b.disabled = false; } };
      $$('[data-fav]', vw).forEach((b) => { b.onclick = () => { const p = list.find((x) => x.phone === b.dataset.fav); put(b, { phone: p.phone, fav: !p.fav }); }; });
      $$('[data-hd]', vw).forEach((b) => { b.onclick = () => { const p = list.find((x) => x.phone === b.dataset.hd); put(b, { phone: p.phone, hide: !p.hide }); }; });
      $$('[data-ed]', vw).forEach((b) => { b.onclick = () => {
        const p = list.find((x) => x.phone === b.dataset.ed);
        const m = modal(`<h3 style="margin-bottom:10px">تعديل الاسم</h3><p class="sm muted" dir="ltr" style="text-align:right">+${esc(p.phone)}</p><label class="f">الاسم<input id="enm" maxlength="50" value="${esc(p.name)}"></label><label class="chk"><input type="checkbox" id="efv" ${p.fav ? 'checked' : ''}>★ مفضل (يطلع أول شي)</label><label class="chk"><input type="checkbox" id="ehd" ${p.hide ? 'checked' : ''}>أخفيه (ما أبي أستخدمه بعدين)</label><p class="err" id="eer"></p><button class="btn g sm" id="esv">احفظ</button>`);
        $('#esv', m).onclick = async () => { const btn = $('#esv', m); busy(btn, true); try { list = (await act('person', { phone: p.phone, name: $('#enm', m).value, fav: $('#efv', m).checked, hide: $('#ehd', m).checked })).people; m.remove(); draw(); toast('انحفظ ✅'); } catch (e) { $('#eer', m).textContent = e.message; } finally { busy(btn, false); } };
      }; });
    };
    $('#shh', vw).onchange = () => list.length && draw();
    $('#adp', vw).onclick = () => {
      const m = modal(`<h3 style="margin-bottom:10px">إضافة شخص</h3><label class="f">الاسم<input id="anm" maxlength="50"></label><label class="f">رقم الواتساب<input id="aph" inputmode="tel" dir="ltr" placeholder="9XXXXXXX"></label><label class="chk"><input type="checkbox" id="afv">★ مفضل (يطلع أول شي)</label><p class="err" id="aer"></p><button class="btn g sm" id="asv">أضف</button>`);
      $('#anm', m).focus();
      $('#asv', m).onclick = async () => { const btn = $('#asv', m); busy(btn, true); $('#aer', m).textContent = ''; try { list = (await act('person', { add: true, name: $('#anm', m).value, phone: $('#aph', m).value, fav: $('#afv', m).checked })).people; m.remove(); draw(); toast('انضاف ✅'); } catch (e) { $('#aer', m).textContent = e.message; } finally { busy(btn, false); } };
    };
    try { const r = await act('people', {}); list = r.people; groups = r.groups || []; draw(); gdraw(); } catch (e) { $('#pl', vw).textContent = e.message; }
  }

  /* ---------- the messages archive ---------- */
  async function msg(vw) {
    vw.innerHTML = '<div class="box"><div class="row" style="justify-content:space-between"><h2>الرسائل</h2><div class="row"><select id="fw" style="width:auto"><option value="">كل الأشخاص</option></select><select id="fk" style="width:auto"><option value="">الكل</option><option value="out">المرسلة</option><option value="in">الردود</option><option value="failed">ما وصلت</option></select><button class="btn ow sm" id="xl">تحميل Excel</button></div></div><p class="sm muted">كل رسالة انرسلت باسمك وكل رد، نحتفظ فيها 12 شهر.</p><div id="nx" style="margin:12px 0"></div><div id="ml" class="msgs empty">جاري التحميل…</div></div>';
    try {
      const r = await act('messages', {}); const L = r.msgs;
      /* what is still to go out, grouped under headings (Ali 8 Dec) */
      const NX = r.next || [], GR = [['invite', 'الدعوات اللي بتنرسل'], ['rem', 'تذكيرات للأشخاص'], ['nudge', 'تذكير اللي ما ردوا'], ['me', 'تذكيرات لك'], ['daily', 'ملخص الصبح']];
      const when = (t) => { const d = new Date(t + 3 * 3600000).toISOString(), day = d.slice(0, 10); return (day === today() ? 'اليوم' : day === D.addDays(today(), 1) ? 'باجر' : D.arDate(day)) + ' ' + D.arTime(d.slice(11, 16)); };
      $('#nx', vw).innerHTML = NX.length ? `<h3 style="margin-bottom:4px">الرسائل القادمة</h3><p class="sm muted" style="margin-bottom:10px">الرسائل اللي بتنرسل خلال الشهر القادم (${NX.length}). التذكير ينرسل للشخص إذا أكد الموعد.</p>` + GR.map(([k, t]) => { const g = NX.filter((x) => x.kind === k); return g.length ? `<details style="margin-bottom:8px;border:1px solid var(--line,#e6dfd2);border-radius:12px;padding:8px 12px"><summary style="cursor:pointer"><b>${t}</b> <span class="sm muted">(${g.length})</span></summary><div style="overflow:auto;margin-top:6px"><table class="tbl"><tr><th>الوقت</th><th>الموعد</th>${k === 'me' || k === 'daily' ? '' : '<th>إلى</th>'}</tr>${g.map((x) => `<tr><td style="white-space:nowrap">${when(x.at)}</td><td>${esc(x.title)}${x.kind === 'daily' ? '' : ` <span class="sm muted">· ${D.arDate(x.date)} ${D.arTime(x.time)}</span>`}</td>${k === 'me' || k === 'daily' ? '' : `<td>${esc(x.name)}</td>`}</tr>`).join('')}</table></div></details>` : ''; }).join('') + '<h3 style="margin:16px 0 4px">الرسائل المرسلة والردود</h3>' : '<p class="sm muted">ما في رسائل قادمة.</p>';
      const who = Array.from(new Map(L.filter((x) => x.who !== 'me' || x.dir === 'in').map((x) => [x.phone, x.name])).entries());
      $('#fw', vw).innerHTML += who.map(([p, n]) => `<option value="${esc(p)}">${esc(n)}</option>`).join('');
      const draw = () => {
        const w = $('#fw', vw).value, k = $('#fk', vw).value;
        const l = L.filter((x) => (!w || x.phone === w) && (!k || (k === 'failed' ? x.status === 'failed' : x.dir === k)));
        /* one closed box per appointment, newest first; tap to open its chat (Ali 8 Dec) */
        const G = new Map(); l.slice(0, 600).forEach((x) => { const k = x.appt || x.title || x.kind; if (!G.has(k)) G.set(k, []); G.get(k).push(x); });
        $('#ml', vw).className = ''; $('#ml', vw).innerHTML = l.length ? Array.from(G.values()).map((g) => { const ins = g.filter((x) => x.dir === 'in').length, bad = g.filter((x) => x.status === 'failed').length;
          return `<details style="margin-bottom:8px;border:1px solid var(--line,#e6dfd2);border-radius:12px;padding:8px 12px"><summary style="cursor:pointer"><b>${esc(g[0].title || KIND[g[0].kind] || 'رسائل')}</b> <span class="sm muted">· ${g.length} رسالة${ins ? ' · ' + ins + ' رد' : ''}${bad ? ' · <span style="color:#c0392b">' + bad + ' ما وصلت</span>' : ''} · آخر وحدة ${tstamp(g[0].at)}</span></summary><div class="msgs" style="margin-top:8px">${g.slice().reverse().map(bubble).join('')}</div></details>`; }).join('') : '<div class="empty">ما في رسائل.</div>';
      };
      $('#fw', vw).onchange = draw; $('#fk', vw).onchange = draw; draw();
      $('#xl', vw).onclick = () => {
        const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
        const rows = [['الوقت', 'الاتجاه', 'الموعد', 'الاسم', 'الرقم', 'النوع', 'النص', 'الحالة']].concat(L.map((x) => [tstamp(x.at), x.dir === 'in' ? 'رد' : 'مرسلة', x.title, x.name, '+' + x.phone, KIND[x.kind] || x.kind, x.text, x.status]));
        const blob = new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'on-time-messages.csv'; a.click();
      };
    } catch (e) { $('#ml', vw).textContent = e.message; }
  }

  /* ---------- report pictures ---------- */
  async function rep(vw) {
    const set = S.me.account.set;
    vw.innerHTML = `<div class="box"><div class="row" style="justify-content:space-between"><h2>تقاريري</h2><div class="seg" id="rk">${[['day', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر']].map(([k, t]) => `<button data-k="${k}" class="${S.rep === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="row" style="margin:12px 0"><div class="nav cal-h" style="margin:0"><div class="nav"><button id="pv">‹</button><button id="nx">›</button></div></div><span id="lay" class="${S.rep === 'week' ? '' : 'hide'}"><span class="sm muted">شكل الأسبوع:</span> <span class="seg" id="ly">${['A', 'B', 'C'].map((k) => `<button data-k="${k}" class="${(S.layout || set.layout) === k ? 'on' : ''}">${{ A: 'صفوف', B: 'أعمدة', C: 'بطاقات' }[k]}</button>`).join('')}</span></span>
      <button class="btn g sm" id="dl">تحميل الصورة</button></div><canvas class="prev" id="rc" style="max-width:540px;margin:0 auto"></canvas>
      <p class="sm muted" style="text-align:center">نرسل لك ملخص الصبح الساعة ${esc(set.briefAt)}${set.img.week ? '، وملخص الأسبوع كل أحد' : ''}${set.img.month ? '، وملخص الشهر أول كل شهر' : ''}. تغيرها من الإعدادات.</p></div>`;
    $$('#rk button', vw).forEach((b) => { b.onclick = () => { S.rep = b.dataset.k; go('rep'); }; });
    $$('#ly button', vw).forEach((b) => { b.onclick = () => { S.layout = b.dataset.k; go('rep'); }; });
    const base = () => (S.rep === 'day' ? S.day : S.rep === 'week' ? weekStart(S.day) : S.day.slice(0, 8) + '01');
    const step = (n) => { S.day = S.rep === 'month' ? new Date(Date.UTC(+S.day.slice(0, 4), +S.day.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10) : D.addDays(S.day, n * (S.rep === 'week' ? 7 : 1)); go('rep'); };
    $('#nx', vw).onclick = () => step(1); $('#pv', vw).onclick = () => step(-1);
    const c = await D.report(S.rep, all(), { from: base(), layout: S.layout || set.layout, hideMine: set.hideMine, owner: S.me.account, occ: S.me.occ || [], per: S.me.per || [] });
    const cv = $('#rc', vw); cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0);
    $('#dl', vw).onclick = () => { const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'on-time-' + S.rep + '-' + base() + '.png'; a.click(); };
  }

  /* ---------- settings ---------- */
  function set(vw) {
    const a = S.me.account, s = a.set;
    vw.innerHTML = `<div class="box"><h2 style="margin-bottom:12px">حسابي</h2>${profileForm(a, S.me.cfg)}<p class="err" id="er1"></p><button class="btn g sm" id="s1">احفظ الحساب</button></div>
      <div class="box"><h2 style="margin-bottom:12px">الملخص والتقارير</h2>
      <label class="chk"><input type="checkbox" id="bf" ${s.brief ? 'checked' : ''}><span><b>ملخص الصبح</b><br><span class="sm muted">رسالة كل صبح فيها مواعيد اليوم (إذا عندك مواعيد).</span></span></label>
      <label class="f" style="max-width:200px">الساعة<input type="time" id="ba" value="${esc(s.briefAt)}"></label>
      <label class="chk"><input type="checkbox" id="iw" ${s.img.week ? 'checked' : ''}>ملخص الأسبوع كل أحد</label>
      <label class="chk"><input type="checkbox" id="im" ${s.img.month ? 'checked' : ''}>ملخص الشهر أول كل شهر</label>
      <p class="sm muted" style="margin:10px 0 6px">شكل صورة الأسبوع</p><div class="seg" id="ly">${['A', 'B', 'C'].map((k) => `<button data-k="${k}" class="${s.layout === k ? 'on' : ''}">${{ A: 'صفوف', B: 'أعمدة', C: 'بطاقات' }[k]}</button>`).join('')}</div>
      <div id="lyw" style="margin:12px 0 4px"><p class="sm muted" style="margin-bottom:6px">مثال على الشكل:</p><canvas class="prev" id="lyp" style="display:block;width:100%;max-width:300px;height:auto;border:1px solid #e6dfd2;border-radius:12px"></canvas></div>
      <label class="chk"><input type="checkbox" id="hm" ${s.hideMine ? 'checked' : ''}>أخفي التزاماتي الخاصة من الصور (لو بشاركها)</label></div>
      <div class="box"><h2 style="margin-bottom:12px">المواعيد مع الأشخاص</h2>
      <p class="sm muted" style="margin-bottom:6px">التذكير الافتراضي</p><div class="chips" id="dr">${REM.map(([m, t]) => `<button type="button" data-m="${m}" class="${s.rem.includes(m) ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label class="chk"><input type="checkbox" id="ng" ${s.nudge ? 'checked' : ''}>ذكّر اللي ما رد بعد ${S.me.cfg.nudgeHours} ساعة (مرة وحدة)</label>
      <label class="chk"><input type="checkbox" id="bz" ${s.busy ? 'checked' : ''}><span>خل اللي يدزون لي مواعيد يعرفون إني مشغول بهذاك الوقت<br><span class="sm muted">بدون أي تفاصيل عن مواعيدك.</span></span></label>
      <p class="sm muted">ما نرسل للأشخاص من ${esc(S.me.cfg.quietFrom)} إلى ${esc(S.me.cfg.quietTo)}.</p><p class="err" id="er2"></p><button class="btn g sm" id="s2">احفظ الإعدادات</button></div>
      <button class="btn ow sm" id="lo">تسجيل الخروج</button>`;
    const st = { type: a.type }, get = bindProfile(vw, st);
    $('#s1', vw).onclick = async () => { busy($('#s1', vw), true); $('#er1', vw).textContent = ''; try { S.me = await act('profile', get()); main(); go('set'); toast('انحفظ ✅'); } catch (e) { $('#er1', vw).textContent = e.message; } finally { busy($('#s1', vw), false); } };
    let lay = s.layout, rem = s.rem.slice();
    // live example of the chosen week picture (Ali 8 Dec): own appointments this week, or a sample week when there are few
    let lyN = 0;
    const lyDraw = async () => {
      const n = ++lyN, from = weekStart(today()), to = D.addDays(from, 6);
      let list = all().filter((x) => x.date >= from && x.date <= to);
      if (list.length < 3) {
        const d = (i) => D.addDays(from, i);
        list = [
          { kind: 'me', title: 'النادي', date: d(0), time: '07:00', status: 'on', people: [] },
          { kind: 'with', title: 'اجتماع العمل', date: d(1), time: '10:30', status: 'on', people: [{ state: 'yes' }, { state: 'yes' }] },
          { kind: 'with', title: 'موعد الطبيب', date: d(2), time: '17:00', status: 'on', people: [{ state: 'wait' }] },
          { kind: 'with', title: 'غداء مع الأهل', date: d(4), time: '13:00', status: 'on', guest: true, people: [] },
          { kind: 'me', title: 'دراسة', date: d(5), time: '20:00', status: 'on', people: [] },
          { kind: 'with', title: 'زيارة', date: d(6), time: '19:00', status: 'on', people: [{ state: 'no' }] },
        ];
      }
      const c = await D.report('week', list, { from, layout: lay, hideMine: $('#hm', vw).checked, owner: a });
      if (n !== lyN) return;
      const cv = $('#lyp', vw); if (!cv) return; cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0);
    };
    lyDraw().catch(() => { const w = $('#lyw', vw); if (w) w.classList.add('hide'); });
    $('#hm', vw).addEventListener('change', () => { lyDraw().catch(() => {}); });
    $$('#ly button', vw).forEach((b) => { b.onclick = () => { lay = b.dataset.k; $$('#ly button', vw).forEach((x) => x.classList.toggle('on', x === b)); lyDraw().catch(() => {}); }; });
    $$('#dr button', vw).forEach((b) => { b.onclick = () => { const m = +b.dataset.m; rem = rem.includes(m) ? rem.filter((x) => x !== m) : rem.concat([m]).slice(-2); $$('#dr button', vw).forEach((x) => x.classList.toggle('on', rem.includes(+x.dataset.m))); }; });
    $('#s2', vw).onclick = async () => {
      busy($('#s2', vw), true); $('#er2', vw).textContent = '';
      try { S.me = await act('settings', { brief: $('#bf', vw).checked, briefAt: $('#ba', vw).value, img: { day: true, week: $('#iw', vw).checked, month: $('#im', vw).checked }, layout: lay, hideMine: $('#hm', vw).checked, rem, nudge: $('#ng', vw).checked, busy: $('#bz', vw).checked }); toast('انحفظ ✅'); }
      catch (e) { $('#er2', vw).textContent = e.message; } finally { busy($('#s2', vw), false); }
    };
    $('#lo', vw).onclick = async () => { await api('POST', 'logout').catch(() => {}); await fetch('/api/account/logout', { method: 'POST' }).catch(() => {}); S.me = null; location.href = '/on-time'; };
  }

  /* ---------- my points: balance, packs to buy (paid online on the Odoo page, UPayments), history (Ali, 8 Dec) ---------- */
  const LED = { gift: 'هدية التسجيل', given: 'هدية من كفراتي إيفنتس', bought: 'شراء نقاط', with: 'موعد مع أشخاص', me: 'تذكير لي', report: 'ملخص', refer: 'مكافأة ترشيح', greet: 'بطاقة تهنئة', ask: 'سؤال عيد ميلاد' };
  /* ---------- «فترة» (Ali, 8 Dec): days from a date to a date; thin coloured bars that may overlap ---------- */
  const PC = [['#5b8fd0', '#e8f0fa'], ['#d08a2e', '#fbf0e1'], ['#4f9a73', '#e6f3ec'], ['#9a6cc0', '#f2eaf8'], ['#c9577a', '#fbeaf0'], ['#6f8796', '#edf1f4']];
  const PK = [['leave', '🏖 إجازة'], ['travel', '✈️ سفر'], ['course', '📚 دورة'], ['umrah', '🕋 عمرة'], ['health', '🏥 علاج'], ['other', '✨ ثانية']];
  const perOn = (d) => (S.me.per || []).filter((x) => x.from <= d && x.to >= d).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.id < b.id ? -1 : 1));
  const dayNo = (x, d) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(x.from + 'T00:00:00Z')) / 86400000) + 1;
  function perForm(x) {
    const nw = !x; x = x || { kind: 'leave', name: '', from: S.day >= today() ? S.day : today(), to: '', place: '', color: undefined };
    let kind = x.kind, color = x.color;
    const md = modal(`<h2>${nw ? 'فترة جديدة' : 'تعديل الفترة'}</h2>
      <p class="sm muted">للعلم والتذكير بس: الفترة ما تمنع المواعيد، وتقدر تحط فترات فوق بعض.</p>
      <label class="f">النوع</label><div class="chips" id="wk2" style="flex-wrap:wrap">${PK.map(([k, t]) => `<button type="button" data-k="${k}" class="${kind === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label class="f">اسم الفترة<input id="wn" maxlength="50" value="${esc(x.name)}" placeholder="مثال: إجازة الدوام، سفر لندن"></label>
      <div class="g2"><label class="f">من<input type="date" id="wf" value="${esc(x.from)}"></label><label class="f">إلى<input type="date" id="wt" value="${esc(x.to)}"></label></div>
      <label class="f">المكان (اختياري)<input id="wp" maxlength="80" value="${esc(x.place)}" placeholder="مثال: لندن"></label>
      <label class="f">اللون</label><div class="row" id="wc" style="gap:8px">${PC.map((c, i) => `<button type="button" data-c="${i}" aria-label="لون ${i + 1}" style="width:30px;height:30px;border-radius:50%;background:${c[0]};border:3px solid ${color === i ? '#0E0E0E' : '#fff'};box-shadow:0 0 0 1px #ccc"></button>`).join('')}<span class="sm muted">${color === undefined ? 'ينختار تلقائي' : ''}</span></div>
      <p class="sm muted" style="margin-top:10px">نذكرك قبلها بيوم الساعة 8 مساءً، ومعاه مواعيدك اللي خلالها. مجانية.</p>
      <p class="err" id="we"></p><button class="btn g" id="ws" style="width:100%">اعتمد الفترة</button>
      ${nw ? '' : '<button class="btn ow" id="wd" style="width:100%;margin-top:8px;color:#9b3a31">🗑 احذف الفترة</button>'}`);
    $$('#wk2 button', md).forEach((b) => { b.onclick = () => { kind = b.dataset.k; $$('#wk2 button', md).forEach((y) => y.classList.toggle('on', y === b)); }; });
    $$('#wc button', md).forEach((b) => { b.onclick = () => { color = +b.dataset.c; $$('#wc button', md).forEach((y) => { y.style.borderColor = y === b ? '#0E0E0E' : '#fff'; }); }; });
    $('#wf', md).onchange = () => { if (!$('#wt', md).value || $('#wt', md).value < $('#wf', md).value) $('#wt', md).value = $('#wf', md).value; };
    $('#ws', md).onclick = async () => {
      const b = $('#ws', md); busy(b, true); $('#we', md).textContent = '';
      const v = { id: x.id, kind, name: $('#wn', md).value.trim(), from: $('#wf', md).value, to: $('#wt', md).value || $('#wf', md).value, place: $('#wp', md).value.trim() };
      if (color !== undefined) v.color = color;
      try { S.me = await act('per', v); md.remove(); S.day = v.from; go('cal'); } catch (e) { $('#we', md).textContent = e.message; busy(b, false); }
    };
    const wd = $('#wd', md); if (wd) wd.onclick = async () => { if (!confirm('تحذف «' + x.name + '»؟')) return; busy(wd, true); try { S.me = await act('per', { id: x.id, del: true }); md.remove(); go('cal'); } catch (e) { $('#we', md).textContent = e.message; busy(wd, false); } };
  }

  /* ---------- yearly occasions (Ali, 8 Dec): birthdays, anniversaries, others ---------- */
  const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  function occOn(day) {
    const y = +day.slice(0, 4), m = +day.slice(5, 7), d = +day.slice(8, 10);
    return (S.me.occ || []).filter((o) => o.m === m && (o.d === d || (o.m === 2 && o.d === 29 && d === 28 && !leap(y))))
      .map((o) => { const n = o.y ? y - o.y : 0; return Object.assign({}, o, { ageText: n > 0 ? (o.kind === 'anniv' ? n + ' سنة زواج' : (o.kind === 'bday' ? 'يكمل ' : '') + n + ' سنة') : '' }); });
  }
  const OK = [['bday', '🎂 عيد ميلاد'], ['anniv', '💍 ذكرى زواج'], ['other', '✨ مناسبة ثانية']];
  function occ(vw) {
    const l = S.me.occ || [];
    const left = (n) => n === 0 ? '<b>اليوم 🎉</b>' : n === 1 ? '<b>باچر</b>' : `<b style="font-family:Cinzel,serif;font-size:18px">${n}</b><br>يوم`;
    vw.innerHTML = `<div class="box"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">المناسبات</h2><button class="btn g sm" id="oa">+ أضف مناسبة</button></div>
      <p class="sm muted">أعياد الميلاد وذكرى الزواج وأي تاريخ يتكرر كل سنة. نذكرك قبلها بيوم ويومها، وتطلع في تقويمك. المناسبات خاصة فيك، وما نرسل للشخص شي إلا إذا أنت طلبت.</p>
      ${l.length ? '<div class="dlist">' + l.map((o) => `<div class="it" style="background:${o.days <= 1 ? '#fbf0f3' : '#fff'}"><span class="tm" style="font-size:22px">${o.icon}</span><span class="tt"><b>${esc(o.title)}</b><span class="sm muted">${o.d} ${MON[o.m - 1]}${o.ageText ? ' · ' + esc(o.ageText) : ''}${o.phone ? ' · <span dir="ltr">+' + esc(o.phone) + '</span>' : ''} · <span dir="ltr" style="font-family:monospace;letter-spacing:1px">#${esc(o.ref)}</span></span>
        <span class="row" style="gap:6px;margin-top:6px">${o.link ? `<a class="btn ow sm" href="${esc(o.link)}" target="_blank" rel="noopener">💬 هنّئ من واتسابك</a>` : ''}<button class="btn ow sm" data-ed="${esc(o.id)}">✎ تعديل</button><button class="btn ow sm" data-del="${esc(o.id)}" style="color:#9b3a31">🗑 احذف</button></span></span>
        <span class="sm" style="text-align:center;color:#a3445f;min-width:46px">${left(o.days)}</span></div>`).join('') + '</div>'
        : '<div class="empty">ما عندك مناسبات بعد.<br><span class="sm muted">أضف أعياد ميلاد الأهل والربع ونذكرك فيها كل سنة 🎂<br>أو قول للبوت في الواتساب: «عيد ميلاد مريم 12 مارس» أو «اسأل خالد عن عيد ميلاده».</span></div>'}</div>`;
    $('#oa', vw).onclick = () => occForm();
    $$('[data-ed]', vw).forEach((b) => { b.onclick = () => occForm(l.find((o) => o.id === b.dataset.ed)); });
    $$('[data-del]', vw).forEach((b) => { b.onclick = async () => { const o = l.find((x) => x.id === b.dataset.del); if (!confirm('تحذف «' + o.title + '»؟')) return; busy(b, true); try { S.me = await act('occ', { id: o.id, del: true }); go('occ'); } catch (e) { alert(e.message); busy(b, false); } }; });
  }
  async function occForm(o) {
    o = o || { kind: 'bday', name: '', phone: '', label: '', m: 0, d: 0, y: 0 };
    const rem = o.rem || [{ d: -1, t: '20:00' }, { d: 0, t: '09:00' }], has = (d, t) => rem.some((r) => r.d === d && r.t === t);
    const md = modal(`<h2>${o.id ? 'تعديل المناسبة' : 'مناسبة جديدة'}</h2>
      <label class="f">النوع</label><div class="seg" id="ok">${OK.map(([k, t]) => `<button type="button" data-k="${k}" class="${o.kind === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label class="f ${o.kind === 'other' ? '' : 'hide'}" id="olw">اسم المناسبة<input id="ol" maxlength="40" value="${esc(o.label)}" placeholder="مثال: تخرج، ذكرى تأسيس الشركة"></label>
      <div class="g2"><label class="f">الشخص<input id="on" maxlength="50" value="${esc(o.name)}" list="obk" placeholder="مثال: مريم العلي"><datalist id="obk"></datalist></label>
      <label class="f">رقم الواتساب (اختياري)<input id="op" inputmode="tel" maxlength="15" value="${esc(o.phone ? o.phone.replace(/^965/, '') : '')}" placeholder="للتهنئة بضغطة"></label></div>
      <div class="g2"><label class="f">اليوم<select id="od"><option value="">اليوم</option>${Array.from({ length: 31 }, (_, i) => `<option${o.d === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label class="f">الشهر<select id="om"><option value="">الشهر</option>${MON.map((x, i) => `<option value="${i + 1}"${o.m === i + 1 ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <label class="f">السنة (اختياري، للعمر)<input id="oy" inputmode="numeric" maxlength="4" value="${o.y || ''}" placeholder="مثال: 1996"></label>
      <label class="f">التذكير</label>
      <label class="chk"><input type="checkbox" id="r1"${has(-7, '20:00') ? ' checked' : ''}> قبلها بأسبوع · 8:00 مساءً</label>
      <label class="chk"><input type="checkbox" id="r2"${has(-1, '20:00') ? ' checked' : ''}> قبلها بيوم · 8:00 مساءً</label>
      <label class="chk"><input type="checkbox" id="r3"${has(0, '09:00') ? ' checked' : ''}> يومها · 9:00 صباحاً</label>
      <p class="sm muted">التذكير مجاني. يومها يوصلك زرين: «هنّئ من رقمي» يفتح محادثته في واتسابك والتهنئة مكتوبة، و«بطاقة تهنئة» توصله باسمك (${(S.me.cfg.cost && S.me.cfg.cost.greet) || 5} نقاط).</p>
      <p class="err" id="oe"></p><button class="btn g" id="os" style="width:100%">اعتمد المناسبة</button>`);
    let kind = o.kind;
    $$('#ok button', md).forEach((b) => { b.onclick = () => { kind = b.dataset.k; $$('#ok button', md).forEach((x) => x.classList.toggle('on', x === b)); $('#olw', md).classList.toggle('hide', kind !== 'other'); }; });
    act('people', {}).then((r) => { $('#obk', md).innerHTML = (r.people || []).filter((p) => !p.hide).map((p) => `<option value="${esc(p.name)}">`).join(''); $('#on', md).onchange = () => { const p = (r.people || []).find((x) => x.name === $('#on', md).value); if (p && !$('#op', md).value) $('#op', md).value = p.phone.replace(/^965/, ''); }; }).catch(() => {});
    $('#os', md).onclick = async () => {
      const b = $('#os', md), r = [];
      if ($('#r1', md).checked) r.push({ d: -7, t: '20:00' });
      if ($('#r2', md).checked) r.push({ d: -1, t: '20:00' });
      if ($('#r3', md).checked) r.push({ d: 0, t: '09:00' });
      busy(b, true); $('#oe', md).textContent = '';
      try { S.me = await act('occ', { id: o.id, kind, name: $('#on', md).value.trim(), label: $('#ol', md).value.trim(), phone: $('#op', md).value.trim(), d: +$('#od', md).value, m: +$('#om', md).value, y: +$('#oy', md).value || 0, rem: r }); md.remove(); go('occ'); }
      catch (e) { $('#oe', md).textContent = e.message; busy(b, false); }
    };
  }
  function pts(vw) {
    const a = S.me.account, cfg = S.me.cfg, packs = a.packs || [], base = packs.length ? packs[0].kd / packs[0].pts : 0;
    const wait = (a.orders || []).filter((o) => o.state === 'wait' && o.payUrl);
    vw.innerHTML = `<div class="box"><div class="ptop"><div><p class="sm muted" style="margin:0">رصيدك</p><b class="pbig">${a.points.balance}</b> <span>نقطة</span></div>
      <p class="sm muted" style="margin:0">موعد مع أشخاص ${cfg.cost.with} نقاط · تذكير لي ${cfg.cost.me} نقاط · ملخص ${cfg.cost.report} نقاط${cfg.free ? '<br>الخدمة مجانية حالياً، والنقاط محسوبة بس ما تنخصم منك.' : ''}</p></div></div>
      ${wait.length ? `<div class="warn">عندك طلب ما اندفع: ${wait.map((o) => `<a href="${esc(o.payUrl)}" style="color:var(--gold)">${o.pts} نقطة بـ ${o.kd} د.ك · كمّل الدفع</a>`).join(' · ')}<br><span class="sm muted">إذا دفعت، تنضاف النقاط خلال دقيقة.</span></div>` : ''}
      <div class="box"><h2 style="margin-bottom:4px">اشتر نقاط</h2><p class="sm muted">تدفع أونلاين بالكي نت أو البطاقة، والنقاط تنضاف لحسابك أول ما يتم الدفع.</p>
      <div class="packs">${packs.map((k) => { const off = base ? Math.round((1 - k.kd / k.pts / base) * 100) : 0; return `<div class="pack"><b>${k.pts.toLocaleString('en')}</b><span class="sm muted">نقطة</span>
        <div class="kd">${k.kd} د.ك</div><span class="sm muted">${off > 0 ? 'وفّر ' + off + '%' : '&nbsp;'}</span><span class="sm muted">تقريباً ${Math.floor(k.pts / (cfg.cost.with || 10)).toLocaleString('en')} موعد</span>
        <button class="btn g sm" data-b="${k.pts}">اشتر</button></div>`; }).join('')}</div><p class="err" id="er"></p></div>
      <div class="box"><h2 style="margin-bottom:8px">سجل النقاط</h2><div class="ledger">${(a.ledger || []).slice(0, 30).map((l) => `<div><span>${LED[l.what] || l.what}${l.ref && (l.what === 'given' || l.what === 'bought' || l.what === 'refer') ? ' · ' + esc(l.ref) : ''} · ${tstamp(l.at)}</span><b dir="ltr">${l.pts > 0 ? '+' : ''}${l.pts}</b></div>`).join('') || '<p class="sm muted">ما في حركات بعد.</p>'}</div></div>`;
    $$('[data-b]', vw).forEach((b) => { b.onclick = async () => {
      $('#er', vw).textContent = ''; busy(b, true);
      try { const r = await act('buy', { pts: +b.dataset.b }); if (!r.payUrl) throw new Error('ما قدرنا نجهز رابط الدفع، جرب بعد شوي.'); location.href = r.payUrl; }
      catch (e) { $('#er', vw).textContent = e.message; busy(b, false); }
    }; });
  }

  load();
})();
