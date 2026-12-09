// «موعدي · Mawidi»: pictures drawn in the browser (Ali, 8 Dec 2026, approved mockups).
// - card(): the appointment card that goes on top of the WhatsApp invite (1200 x 800), with the owner's logo or photo,
//   or the Mawidi lockup when there is none.
// - report(): the day / week (layouts A rows, B columns, C cards) / month pictures (1080 x 1350).
// Personal commitments are a black chip with a gold ◆ «التزامي»; appointments with people show green مؤكد, amber
// بانتظار الرد, red اعتذر; appointments accepted from someone else have a gold outline «دعوة مقبولة». Western digits.
(function () {
  const K = '#0E0E0E', G = '#B8924E', IV = '#F8F5EF', MU = '#6F675C', SA = '#E6DFD2';
  const OK = ['#2f8a4c', '#e3f3e7'], WT = ['#b77a0a', '#fdf0d5'], NO = ['#c0392b', '#fbe3e0'];
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const imgs = {};
  function img(src) {
    if (!src) return Promise.resolve(null);
    return imgs[src] || (imgs[src] = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
  }
  async function fonts() { try { await Promise.all(['700 60px "El Messiri"', '600 60px "El Messiri"', '300 30px "Readex Pro"', '400 30px "Readex Pro"', '500 30px "Readex Pro"', '500 30px "Cinzel"'].map((f) => document.fonts.load(f))); } catch (e) { /* default fonts */ } }
  const dd = (s) => new Date(s + 'T00:00:00Z');
  const arDate = (s) => { const d = dd(s); return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; };
  const arTime = (hm) => { let [h, m] = String(hm || '0:0').split(':').map(Number); const pm = h >= 12; h = h % 12 || 12; return h + ':' + String(m).padStart(2, '0') + (pm ? ' م' : ' ص'); };
  const addDays = (s, n) => new Date(dd(s).getTime() + n * 86400000).toISOString().slice(0, 10);
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.direction = 'rtl'; x.textBaseline = 'middle'; return [c, x]; }
  function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
  function fit(x, t, max) { t = String(t || ''); if (x.measureText(t).width <= max) return t; while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
  function wrap(x, t, max, lines) {
    const w = String(t || '').split(/\s+/).filter(Boolean), out = []; let cur = '';
    w.forEach((s) => { const n = cur ? cur + ' ' + s : s; if (x.measureText(n).width > max && cur) { out.push(cur); cur = s; } else cur = n; });
    if (cur) out.push(cur);
    if (out.length > lines) { out.length = lines; out[lines - 1] = fit(x, out[lines - 1] + ' …', max); }
    return out;
  }
  /* the owner's picture in a circle (photo) or a rounded square (logo) */
  function pic(x, im, X, Y, S, round) {
    x.save(); if (round) { x.beginPath(); x.arc(X + S / 2, Y + S / 2, S / 2, 0, Math.PI * 2); } else rr(x, X, Y, S, S, S * 0.18);
    x.fillStyle = '#fff'; x.fill(); x.clip();
    const r = Math.max(S / im.width, S / im.height), w = im.width * r, h = im.height * r;
    if (round) x.drawImage(im, X + (S - w) / 2, Y + (S - h) / 2, w, h);
    else { const r2 = Math.min(S / im.width, S / im.height) * 0.86, w2 = im.width * r2, h2 = im.height * r2; x.drawImage(im, X + (S - w2) / 2, Y + (S - h2) / 2, w2, h2); }
    x.restore();
    x.lineWidth = 3; x.strokeStyle = G; if (round) { x.beginPath(); x.arc(X + S / 2, Y + S / 2, S / 2, 0, Math.PI * 2); } else rr(x, X, Y, S, S, S * 0.18); x.stroke();
  }
  /* header: owner's logo/photo + name, or the Mawidi lockup (icon | gold rule | موعدي / MAWIDI) */
  async function head(x, W, Y, owner, dark) {
    const ink = dark ? IV : K;
    const im = owner && owner.pic ? await img(owner.pic) : null;
    if (im) {
      const S = 104; pic(x, im, W - 64 - S, Y, S, owner.type !== 'company');
      x.textAlign = 'right'; x.fillStyle = ink; x.font = '700 44px "El Messiri"'; x.fillText(fit(x, owner.name, W - 420), W - 64 - S - 26, Y + 36);
      x.fillStyle = dark ? '#cfc6b6' : MU; x.font = '300 24px "Readex Pro"'; x.fillText(fit(x, owner.desc || owner.field || '', W - 420), W - 64 - S - 26, Y + 80);
      return;
    }
    const ic = await img(dark ? '/assets/img/on-time-icon-w.svg' : '/assets/img/on-time-icon.svg');
    if (ic) x.drawImage(ic, W - 64 - 110, Y - 4, 110, 110);
    x.fillStyle = G; x.fillRect(W - 64 - 132, Y + 14, 2, 76);
    x.textAlign = 'right'; x.fillStyle = ink; x.font = '700 46px "El Messiri"'; x.fillText('موعدي', W - 64 - 152, Y + 34);
    x.fillStyle = G; x.font = '500 24px "Cinzel"'; x.direction = 'ltr'; x.textAlign = 'right'; x.fillText('MAWIDI', W - 64 - 152, Y + 80); x.direction = 'rtl';
  }
  // footer: MAWIDI mark + globe icon + the website in small letters, a bit bigger (Ali, 8 Dec)
  function foot(x, W, H, dark) {
    const col = dark ? '#8a8275' : '#7d7466', Y = H - 40;
    x.save(); x.direction = 'ltr'; x.textAlign = 'left'; x.textBaseline = 'middle';
    const a = 'MAWIDI', b = 'events.cavaraty.com', fa = '500 18px "Cinzel"', fb = '400 24px "Readex Pro"', R = 11, gap = 18;
    x.font = fa; const wa = x.measureText(a).width; x.font = fb; const wb = x.measureText(b).width;
    const tot = wa + gap + 4 + gap + R * 2 + 10 + wb; let X = W / 2 - tot / 2;
    x.fillStyle = col; x.font = fa; x.fillText(a, X, Y + 1); X += wa + gap;
    x.beginPath(); x.arc(X + 2, Y, 2, 0, Math.PI * 2); x.fill(); X += 4 + gap;
    const cx = X + R; x.strokeStyle = G; x.lineWidth = 1.8;
    x.beginPath(); x.arc(cx, Y, R, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.ellipse(cx, Y, R * 0.45, R, 0, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx - R, Y); x.lineTo(cx + R, Y); x.stroke();
    x.beginPath(); x.moveTo(cx - R * 0.85, Y - R * 0.5); x.lineTo(cx + R * 0.85, Y - R * 0.5); x.moveTo(cx - R * 0.85, Y + R * 0.5); x.lineTo(cx + R * 0.85, Y + R * 0.5); x.stroke();
    X += R * 2 + 10; x.fillStyle = dark ? '#cfc6b6' : '#4a443b'; x.font = fb; x.fillText(b, X, Y);
    x.restore();
  }
  /* status of one appointment: chip colours and words */
  const OC = ['#b03a6f', '#fbe4ef'], PE = ['#2d6cb5', '#e3eefb'];
  const tm = (a) => (a.allDay ? '' : arTime(a.time));
  function chip(a) {
    if (a.kind === 'occ') return { fg: OC[0], bg: OC[1], t: 'مناسبة' };
    if (a.kind === 'per') return { fg: PE[0], bg: PE[1], t: 'فترة' };
    if (a.guest) return { fg: G, bg: '#fff', line: G, t: 'دعوة مقبولة' };
    if (a.kind === 'me') return { fg: G, bg: K, t: '◆ التزامي' };
    const P = (a.people || []), y = P.filter((p) => p.state === 'yes').length, w = P.filter((p) => p.state === 'wait' || p.state === 'prop').length;
    if (a.status === 'cancelled') return { fg: NO[0], bg: NO[1], t: 'ملغي' };
    if (w) return { fg: WT[0], bg: WT[1], t: 'بانتظار الرد' + (P.length > 1 ? ' ' + y + '/' + P.length : '') };
    if (y) return { fg: OK[0], bg: OK[1], t: 'مؤكد' + (P.length > 1 ? ' ' + y + '/' + P.length : '') };
    return { fg: NO[0], bg: NO[1], t: 'اعتذر' };
  }
  function drawChip(x, c, Xr, Y, h, size) {
    x.font = '500 ' + (size || 20) + 'px "Readex Pro"'; const w = x.measureText(c.t).width + 28;
    rr(x, Xr - w, Y, w, h, h / 2); x.fillStyle = c.bg; x.fill(); if (c.line) { x.lineWidth = 2; x.strokeStyle = c.line; x.stroke(); }
    x.fillStyle = c.fg; x.textAlign = 'center'; x.fillText(c.t, Xr - w / 2, Y + h / 2 + 1); return w;
  }

  /* ---------- the appointment card (WhatsApp invite header) ---------- */
  /* layout A (Ali 8 Dec): a personal letter. Owner lockup top right, the corner word (دعوة / INVITATION or the owner's
     own) top left, «عزيزي فهد، يسعدني أدعوك إلى», details, the place as a QR, «مع التحية» + the owner's name */
  async function card(a, owner, opt) {
    await fonts();
    opt = opt || {};
    const W = 1200, H = 800, [c, x] = canvas(W, H), co = owner && owner.type === 'company';
    x.fillStyle = IV; x.fillRect(0, 0, W, H);
    x.globalAlpha = 0.07; x.strokeStyle = G; x.lineWidth = 3; [[150, 700, 170], [270, 700, 170]].forEach(([cx, cy, r]) => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke(); }); x.globalAlpha = 1;
    x.strokeStyle = G; x.lineWidth = 2; rr(x, 22, 22, W - 44, H - 44, 24); x.stroke();
    x.strokeStyle = '#d9c49a'; x.lineWidth = 1; rr(x, 34, 34, W - 68, H - 68, 16); x.stroke();
    await head(x, W, 66, owner);
    /* the corner word */
    const lab = a.label || {}, ar = String(lab.ar || 'دعوة'), en = String(lab.en == null ? 'INVITATION' : lab.en);
    x.textAlign = 'left'; x.fillStyle = G; x.font = '700 46px "El Messiri"'; x.fillText(ar, 92, 104);
    if (en) { x.save(); x.direction = 'ltr'; try { x.letterSpacing = '7px'; } catch (e) { /* old browser */ } x.fillStyle = '#8a7a5c'; x.font = '500 18px "Cinzel"'; x.fillText(en.toUpperCase(), 92, 150); x.restore(); }
    x.fillStyle = G; x.fillRect(92, en ? 176 : 140, 80, 2);
    /* the letter */
    const qrOn = (/^https?:\/\/\S+$/i.test(String(a.map || '').trim()) || !!String(a.place || '').trim()) && !!window.qrcode;
    const R = W - 92, maxW = qrOn ? W - 560 : W - 200;
    let Y = 262;
    x.textAlign = 'right';
    if (opt.to) {
      const hi = co ? 'عزيزنا ' : 'عزيزي ';
      x.font = '600 40px "El Messiri"'; x.fillStyle = K; x.fillText(hi, R, Y);
      const w1 = x.measureText(hi).width; x.fillStyle = G; x.fillText(fit(x, opt.to, maxW - w1 - 20) + '،', R - w1, Y);
      Y += 50;
    }
    x.fillStyle = MU; x.font = '300 26px "Readex Pro"'; x.fillText(co ? 'يسعدنا ندعوك إلى' : 'يسعدني أدعوك إلى', R, Y); Y += 66;
    x.fillStyle = K; x.font = '700 64px "El Messiri"';
    const tl = wrap(x, a.title, maxW, 2); tl.forEach((l, i) => x.fillText(l, R, Y + i * 76)); Y += tl.length * 76 + 12;
    const y0 = Y - 24;
    const row = (icon, t) => { x.fillStyle = G; x.font = '400 30px "Readex Pro"'; x.fillText(icon, R - 22, Y); x.fillStyle = K; x.fillText(fit(x, t, maxW - 80), R - 72, Y); Y += 54; };
    row('🗓', arDate(a.date)); row('⏰', arTime(a.time).replace(' م', ' مساءً').replace(' ص', ' صباحاً')); if (a.place) row('📍', a.place);
    x.fillStyle = G; x.fillRect(R - 3, y0, 3, Y - y0 - 26);
    /* the place as a QR: the map link, or a Maps search for the place (Ali 8 Dec) */
    const mp = String(a.map || '').trim() || (a.place ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a.place) : '');
    const S = 210, bx = 106, by = 236;
    if (/^https?:\/\/\S+$/i.test(mp) && window.qrcode) {
      try {
        const q = window.qrcode(0, 'M'); q.addData(mp); q.make();
        const n = q.getModuleCount(), cell = Math.floor(S / (n + 2)), off = (S - cell * n) / 2;
        rr(x, bx - 14, by - 14, S + 28, S + 28, 20); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = G; x.stroke();
        x.fillStyle = K;
        for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(bx + off + k * cell, by + off + r * cell, cell, cell);
        x.textAlign = 'center'; x.fillStyle = G; x.font = '400 21px "Readex Pro"'; x.fillText('امسح الكود للموقع', bx + S / 2, by + S + 44);
      } catch (e) { /* link too long for a QR: card without it */ }
    }
    /* signature */
    const nm = (owner && owner.name) || '';
    if (nm) {
      x.textAlign = 'center'; x.fillStyle = MU; x.font = '300 22px "Readex Pro"'; x.fillText('مع التحية،', bx + S / 2, H - 182);
      x.fillStyle = K; x.font = '700 38px "El Messiri"'; x.fillText(fit(x, nm, 330), bx + S / 2, H - 136);
    }
    foot(x, W, H - 18);
    return c;
  }

  /* ---------- report pictures ---------- */
  async function report(kind, list, opts) {
    await fonts();
    opts = opts || {};
    const W = 1080, H = 1350, [c, x] = canvas(W, H), owner = opts.owner, from = opts.from;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = IV; x.fillRect(0, 0, W, 250);
    await head(x, W, 52, owner);
    const real = list.filter((a) => a.status !== 'cancelled' && !(opts.hideMine && a.kind === 'me'));
    const to0 = kind === 'week' ? addDays(from, 6) : kind === 'month' ? new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7), 0)).toISOString().slice(0, 10) : from;
    /* occasions and periods on the pictures too (Ali, 8 Dec): all-day, first in their day */
    const extra = [];
    (opts.occ || []).forEach((o) => { if (o.next >= from && o.next <= to0) extra.push({ kind: 'occ', allDay: true, status: 'on', date: o.next, time: '00:00', title: (o.icon || '🎂') + ' ' + o.title }); });
    (opts.per || []).forEach((pr) => { for (let d = pr.from < from ? from : pr.from; d <= pr.to && d <= to0; d = addDays(d, 1)) extra.push({ kind: 'per', allDay: true, status: 'on', date: d, time: '00:00', title: (pr.icon || '🏖') + ' ' + pr.name }); });
    const items = extra.concat(real).sort((p, q) => (p.date + (p.allDay ? '' : p.time) < q.date + (q.allDay ? '' : q.time) ? -1 : 1));
    x.textAlign = 'left'; x.fillStyle = K; x.font = '700 40px "El Messiri"';
    const ttl = kind === 'day' ? 'يومك' : kind === 'week' ? 'أسبوعك' : 'شهرك';
    // the owner's name always on top, so it is clear whose appointments these are (Ali, 8 Dec)
    const nm = owner && owner.name && !owner.pic ? owner.name : '';
    if (nm) { x.fillText(fit(x, nm, W / 2 - 120), 64, 80); x.fillStyle = G; x.font = '600 28px "El Messiri"'; x.fillText(ttl, 64, 124); }
    else x.fillText(ttl, 64, 92);
    x.fillStyle = MU; x.font = '300 24px "Readex Pro"';
    const to = kind === 'week' ? addDays(from, 6) : kind === 'month' ? new Date(Date.UTC(+from.slice(0, 4), +from.slice(5, 7), 0)).toISOString().slice(0, 10) : from;
    x.fillText(kind === 'day' ? arDate(from) : kind === 'week' ? arDate(from) + ' - ' + arDate(to) : MONTHS[+from.slice(5, 7) - 1] + ' ' + from.slice(0, 4), 64, nm ? 166 : 140);
    x.fillText(real.length + (real.length === 1 ? ' موعد' : ' مواعيد'), 64, nm ? 204 : 184);
    const top = 290;
    if (kind === 'day') dayList(x, items.filter((a) => a.date === from), W, top, H);
    else if (kind === 'month') month(x, items, from, W, top);
    else if (opts.layout === 'B') weekCols(x, items, from, W, top, H);
    else if (opts.layout === 'C') weekCards(x, items, from, W, top);
    else weekRows(x, items, from, W, top);
    legend(x, W, H - 110, extra);
    foot(x, W, H);
    return c;
  }
  function legend(x, W, Y, extra) {
    if (extra && extra.length) { let X2 = W - 64; [{ fg: OC[0], bg: OC[1], t: '🎂 مناسبة' }, { fg: PE[0], bg: PE[1], t: '🏖 فترة' }].filter((c, i) => extra.some((e) => e.kind === (i ? 'per' : 'occ'))).forEach((c) => { X2 -= drawChip(x, c, X2, Y - 52, 38, 18) + 12; }); }
    let X = W - 64;
    [{ fg: G, bg: K, t: '◆ التزامي' }, { fg: OK[0], bg: OK[1], t: 'مؤكد' }, { fg: WT[0], bg: WT[1], t: 'بانتظار الرد' }, { fg: NO[0], bg: NO[1], t: 'اعتذر' }, { fg: G, bg: '#fff', line: G, t: 'دعوة مقبولة' }]
      .forEach((c) => { X -= drawChip(x, c, X, Y, 38, 18) + 12; });
  }
  function dayList(x, items, W, Y, H) {
    if (!items.length) { x.textAlign = 'center'; x.fillStyle = MU; x.font = '400 32px "Readex Pro"'; x.fillText('ما عندك مواعيد اليوم', W / 2, Y + 200); return; }
    const h = Math.min(130, (H - 160 - Y) / items.length - 14);
    items.slice(0, 9).forEach((a, i) => {
      const y = Y + i * (h + 14), c = chip(a);
      rr(x, 64, y, W - 128, h, 20); x.fillStyle = a.kind === 'me' ? '#f7f4ee' : '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = a.guest ? G : SA; x.stroke();
      x.fillStyle = a.kind === 'me' ? K : G; x.fillRect(W - 64 - 8, y + 14, 8, h - 28);
      x.textAlign = 'right'; x.fillStyle = K; x.font = '600 30px "El Messiri"'; x.fillText(a.allDay ? 'كل اليوم' : arTime(a.time), W - 100, y + h / 2);
      x.font = '500 30px "Readex Pro"'; x.fillText(fit(x, a.title, W - 640), W - 260, y + h / 2 - (a.place ? 16 : 0));
      if (a.place) { x.fillStyle = MU; x.font = '300 22px "Readex Pro"'; x.fillText(fit(x, '📍 ' + a.place, W - 640), W - 260, y + h / 2 + 22); }
      drawChip(x, c, 64 + 24 + x.measureText('').width + 220, y + h / 2 - 22, 44, 20);
    });
  }
  function weekRows(x, items, from, W, Y) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(from, i), l = items.filter((a) => a.date === d), y = Y + i * 112;
      rr(x, 64, y, W - 128, 100, 18); x.fillStyle = i % 2 ? '#fff' : '#fbf9f5'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = SA; x.stroke();
      x.textAlign = 'right'; x.fillStyle = K; x.font = '700 26px "El Messiri"'; x.fillText(DAYS[dd(d).getUTCDay()], W - 90, y + 38);
      x.fillStyle = MU; x.font = '300 20px "Readex Pro"'; x.fillText(String(dd(d).getUTCDate()) + ' ' + MONTHS[dd(d).getUTCMonth()], W - 90, y + 70);
      let X = W - 270;
      if (!l.length) { x.fillStyle = '#b8b0a3'; x.font = '300 22px "Readex Pro"'; x.fillText('—', X, y + 50); }
      l.slice(0, 3).forEach((a) => {
        const c = chip(a); x.font = '500 21px "Readex Pro"';
        const t = fit(x, (a.allDay ? '' : arTime(a.time) + ' ') + a.title, 210), w = x.measureText(t).width + 30;
        if (X - w < 80) return;
        rr(x, X - w, y + 28, w, 46, 23); x.fillStyle = c.bg; x.fill(); if (c.line) { x.lineWidth = 2; x.strokeStyle = c.line; x.stroke(); }
        x.fillStyle = c.fg; x.textAlign = 'center'; x.fillText(t, X - w / 2, y + 52); x.textAlign = 'right'; X -= w + 10;
      });
      if (l.length > 3) { x.fillStyle = MU; x.font = '400 20px "Readex Pro"'; x.fillText('+' + (l.length - 3), Math.max(90, X), y + 52); }
    }
  }
  function weekCols(x, items, from, W, Y, H) {
    const cw = (W - 128) / 7;
    for (let i = 0; i < 7; i++) {
      const d = addDays(from, i), l = items.filter((a) => a.date === d), X = W - 64 - (i + 1) * cw;
      rr(x, X + 4, Y, cw - 8, H - 160 - Y, 16); x.fillStyle = i % 2 ? '#fff' : '#fbf9f5'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = SA; x.stroke();
      x.textAlign = 'center'; x.fillStyle = K; x.font = '700 22px "El Messiri"'; x.fillText(DAYS[dd(d).getUTCDay()], X + cw / 2, Y + 34);
      x.fillStyle = G; x.font = '600 30px "El Messiri"'; x.fillText(String(dd(d).getUTCDate()), X + cw / 2, Y + 74);
      l.slice(0, 7).forEach((a, k) => {
        const c = chip(a), y = Y + 110 + k * 112;
        rr(x, X + 10, y, cw - 20, 100, 12); x.fillStyle = c.bg; x.fill(); if (c.line) { x.lineWidth = 2; x.strokeStyle = c.line; x.stroke(); }
        x.fillStyle = c.fg; x.font = '600 19px "Readex Pro"'; x.fillText(a.allDay ? 'كل اليوم' : arTime(a.time), X + cw / 2, y + 24);
        x.font = '400 17px "Readex Pro"'; wrap(x, a.title, cw - 34, 2).forEach((t, j) => x.fillText(t, X + cw / 2, y + 52 + j * 22));
        x.font = '500 14px "Readex Pro"'; x.fillText(c.t, X + cw / 2, y + 90);
      });
    }
  }
  function weekCards(x, items, from, W, Y) {
    const cw = (W - 128 - 20) / 2, ch = 214;
    for (let i = 0; i < 7; i++) {
      const d = addDays(from, i), l = items.filter((a) => a.date === d), col = i % 2, row = Math.floor(i / 2);
      const X = col === 0 ? W - 64 - cw : 64, y = Y + row * (ch + 18), w = i === 6 ? W - 128 : cw, X2 = i === 6 ? 64 : X;
      rr(x, X2, y, w, ch, 20); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2; x.strokeStyle = SA; x.stroke();
      x.fillStyle = IV; rr(x, X2, y, w, 52, 20); x.fill(); x.fillRect(X2, y + 30, w, 22);
      x.textAlign = 'right'; x.fillStyle = K; x.font = '700 24px "El Messiri"'; x.fillText(DAYS[dd(d).getUTCDay()] + ' ' + dd(d).getUTCDate(), X2 + w - 22, y + 28);
      x.textAlign = 'left'; x.fillStyle = MU; x.font = '400 18px "Readex Pro"'; const nl = l.filter((a) => !a.allDay).length; x.fillText(nl ? nl + ' مواعيد' : l.length ? '' : 'فاضي', X2 + 22, y + 28);
      l.slice(0, 3).forEach((a, k) => {
        const c = chip(a), yy = y + 74 + k * 46;
        x.fillStyle = c.line ? '#fff' : c.bg; x.beginPath(); x.arc(X2 + w - 30, yy + 14, 9, 0, Math.PI * 2); x.fill(); x.lineWidth = 3; x.strokeStyle = c.fg; x.stroke();
        x.textAlign = 'right'; x.fillStyle = K; x.font = '400 21px "Readex Pro"'; x.fillText(fit(x, (a.allDay ? '' : arTime(a.time) + '  ') + a.title, w - 80), X2 + w - 52, yy + 15);
      });
      if (l.length > 3) { x.textAlign = 'left'; x.fillStyle = MU; x.font = '400 18px "Readex Pro"'; x.fillText('+' + (l.length - 3) + ' أكثر', X2 + 22, y + ch - 22); }
    }
  }
  function month(x, items, from, W, Y) {
    const y0 = +from.slice(0, 4), m0 = +from.slice(5, 7) - 1, first = new Date(Date.UTC(y0, m0, 1)), n = new Date(Date.UTC(y0, m0 + 1, 0)).getUTCDate();
    const cw = (W - 128) / 7, start = first.getUTCDay(), rows = Math.ceil((start + n) / 7), ch = Math.min(150, (1350 - 170 - Y - 50) / rows);
    x.textAlign = 'center'; x.fillStyle = MU; x.font = '400 20px "Readex Pro"';
    for (let i = 0; i < 7; i++) x.fillText(DAYS[i], W - 64 - i * cw - cw / 2, Y + 14);
    for (let d = 1; d <= n; d++) {
      const k = start + d - 1, col = k % 7, row = Math.floor(k / 7), X = W - 64 - (col + 1) * cw, y = Y + 40 + row * ch;
      const day = from.slice(0, 8) + String(d).padStart(2, '0'), l = items.filter((a) => a.date === day);
      rr(x, X + 3, y, cw - 6, ch - 6, 12); x.fillStyle = l.length ? '#fff' : '#faf8f4'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = SA; x.stroke();
      x.textAlign = 'right'; x.fillStyle = K; x.font = '600 22px "El Messiri"'; x.fillText(String(d), X + cw - 14, y + 22);
      l.slice(0, 3).forEach((a, j) => { const c = chip(a); rr(x, X + 10, y + 42 + j * 28, cw - 26, 24, 12); x.fillStyle = c.bg; x.fill(); if (c.line) { x.lineWidth = 1.5; x.strokeStyle = c.line; x.stroke(); } x.fillStyle = c.fg; x.textAlign = 'center'; x.font = '400 14px "Readex Pro"'; x.fillText(fit(x, a.title, cw - 40), X + 10 + (cw - 26) / 2, y + 55 + j * 28); });
      if (l.length > 3) { x.fillStyle = MU; x.font = '400 14px "Readex Pro"'; x.textAlign = 'left'; x.fillText('+' + (l.length - 3), X + 12, y + 22); }
    }
  }
  window.OTD = { card, report, chip, arDate, arTime, addDays, DAYS, MONTHS };
})();
