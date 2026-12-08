// Draws an invitation card on a canvas (1080 x 1350) from a template and the host's details.
// Used by the host's page for the live preview and for the picture that goes with the WhatsApp invite.
(function () {
  const W = 1080, H = 1350;
  const PAL = {
    black: { bg: '#0E0E0E', ink: '#FFFFFF', name: '#D9BD86', soft: '#CFC6B6', line: '#B8924E' },
    ivory: { bg: '#F8F5EF', ink: '#0E0E0E', name: '#0E0E0E', soft: '#6F675C', line: '#B8924E' },
    blush: { bg: '#F6E6E2', ink: '#6B3F3A', name: '#6B3F3A', soft: '#9A6E67', line: '#C99A8F' },
    sage: { bg: '#E6EBE2', ink: '#3C4A3A', name: '#3C4A3A', soft: '#66735F', line: '#9FB096' },
    navy: { bg: '#1F2A44', ink: '#F2E6CF', name: '#E3C98F', soft: '#C9BFA9', line: '#C9A96A' },
    wine: { bg: '#6B1E2E', ink: '#FBEFE6', name: '#E8C9A0', soft: '#E3CFC4', line: '#D9B27A' },
    white: { bg: '#FFFFFF', ink: '#0E0E0E', name: '#0E0E0E', soft: '#6F675C', line: '#0E0E0E' },
  };
  const TPL = {
    rings: { name: 'الحلقات الذهبية', pal: 'ivory', deco: 'frame', base: true },
    night: { name: 'ليل ذهبي', pal: 'black', deco: 'frame' },
    arch: { name: 'القوس الوردي', pal: 'blush', deco: 'arch' },
    garden: { name: 'حديقة', pal: 'sage', deco: 'leaves' },
    royal: { name: 'ملكي', pal: 'navy', deco: 'double' },
    simple: { name: 'بسيط', pal: 'white', deco: 'none' },
  };
  const OPEN = {
    love: 'بكل الحب ندعوكم لحضور', honor: 'يتشرفون بدعوتكم لحضور', god: 'بمشيئة الله ندعوكم لحضور',
  };
  const KIND = { wedding: 'حفل زفاف', milka: 'حفل ملكة', engage: 'حفل خطوبة', grad: 'حفل تخرج', birthday: 'حفل عيد ميلاد', other: '' };
  const FONTS = { messiri: "'El Messiri'", readex: "'Readex Pro'", cinzel: "'Cinzel', 'El Messiri'" };
  const imgs = {};
  function img(src) {
    if (!src) return Promise.resolve(null);
    if (imgs[src]) return imgs[src];
    return (imgs[src] = new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
  }
  async function fonts() {
    try { await Promise.all(['600 80px "El Messiri"', '700 80px "El Messiri"', '300 40px "Readex Pro"', '400 40px "Readex Pro"', '500 40px "Readex Pro"', '500 40px "Cinzel"'].map((f) => document.fonts.load(f, 'سارة & محمد'))); } catch (e) { /* draw anyway */ }
  }
  function wrap(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    words.forEach((w) => { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
    if (cur) lines.push(cur);
    return lines;
  }
  function cover(ctx, im, x, y, w, h) {
    const r = Math.max(w / im.width, h / im.height), iw = im.width * r, ih = im.height * r;
    ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  // the guest's QR on a white rounded square (entry pass); needs vendor/qrcode.js on the page
  function qrBox(ctx, code, cx, y, size) {
    const pad = size * 0.07, r = size * 0.08, x = cx - size / 2, cw = ctx.canvas.width, ch = ctx.canvas.height;
    ctx.canvas._qr = { x: cx / cw, y: (y + size / 2) / ch, s: size / cw };
    ctx.save(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, size, size, r) : ctx.rect(x, y, size, size); ctx.fill();
    if (window.qrcode && code) {
      const q = window.qrcode(0, 'M'); q.addData(String(code)); q.make();
      const n = q.getModuleCount(), m = (size - pad * 2) / n; ctx.fillStyle = '#0E0E0E';
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) ctx.fillRect(x + pad + j * m, y + pad + i * m, Math.ceil(m), Math.ceil(m));
    }
    ctx.restore();
  }
  // d = { template, fields, photo (url), event: { title, dateAr, timeAr, venue }, pass: { code, label } (entry pass version) }
  async function draw(canvas, d) {
    await fonts();
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const f = d.fields || {}, t = TPL[d.template] || TPL.rings;
    const pal = Object.assign({}, PAL[f.color] || PAL[t.pal]);
    const font = FONTS[f.font] || FONTS.messiri;
    const photo = f.photoPlace && f.photoPlace !== 'none' ? await img(d.photo) : null;
    const rings = await img(pal.bg === '#0E0E0E' || pal.bg === '#1F2A44' || pal.bg === '#6B1E2E' ? '/assets/img/rings-w.png' : '/assets/img/rings.png');
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // background
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
    if (photo && f.photoPlace === 'theme') cover(ctx, photo, 0, 0, W, H);
    if (photo && f.photoPlace === 'bg') {
      cover(ctx, photo, 0, 0, W, H);
      ctx.fillStyle = 'rgba(14,14,14,.55)'; ctx.fillRect(0, 0, W, H);
      Object.assign(pal, { ink: '#FFFFFF', name: '#E9D3A6', soft: '#E6DDCF', line: '#D9BD86' });
    }
    // decoration
    ctx.strokeStyle = pal.line; ctx.lineWidth = 3;
    if (t.deco === 'frame') { ctx.strokeRect(40, 40, W - 80, H - 80); }
    if (t.deco === 'double') { ctx.lineWidth = 3; ctx.strokeRect(44, 44, W - 88, H - 88); ctx.lineWidth = 1.5; ctx.strokeRect(62, 62, W - 124, H - 124); }
    if (t.deco === 'arch') { ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(110, H + 10); ctx.lineTo(110, 470); ctx.arc(W / 2, 470, W / 2 - 110, Math.PI, 0); ctx.lineTo(W - 110, H + 10); ctx.stroke(); }
    if (t.deco === 'leaves' && !(photo && f.photoPlace === 'bg')) {
      [[160, -40, 150, '#A9B8A0'], [520, -90, 190, '#C3CFBB'], [900, -30, 140, '#B4C2AB'], [60, H + 40, 160, '#C3CFBB'], [980, H + 20, 170, '#A9B8A0']].forEach(([x, y, r, c]) => { ctx.fillStyle = c; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalAlpha = 1;
    }
    // the text block, measured first so it sits in the middle
    const kind = f.kind || 'other', wedding = ['wedding', 'milka', 'engage'].includes(kind);
    const opening = f.opening === 'custom' ? (f.openingCustom || '') : (OPEN[f.opening] || OPEN.love);
    const kindTxt = KIND[kind] != null ? KIND[kind] : '';
    const ev = d.event || {};
    const items = [];
    const add = (kind2, text, size, color, weight, fam, gap) => { if (text) items.push({ k: kind2, text, size, color, weight, fam: fam || "'Readex Pro'", gap: gap || 0 }); };
    if (photo && f.photoPlace === 'top') items.push({ k: 'photo', h: 300, gap: 30 });
    else if (rings) items.push({ k: 'rings', h: 64, gap: 34 });
    if (f.verse) add('t', f.verse, 32, pal.soft, 400, "'El Messiri'", 26);
    if (f.showInviters !== false && f.inviters) add('t', f.inviters, 34, pal.soft, 300, null, 12);
    add('t', [opening, kindTxt].filter(Boolean).join(' '), 36, pal.soft, 300, null, 30);
    if (wedding && (f.bride || f.groom)) {
      if (f.bride) add('name', f.bride, 120, pal.name, 600, font, 6);
      if (f.bride && f.groom) add('amp', '&', 70, pal.line, 500, "'Cinzel'", 6);
      if (f.groom) add('name', f.groom, 120, pal.name, 600, font, 10);
    } else add('name', f.title || ev.title || '', 104, pal.name, 600, font, 10);
    if (photo && f.photoPlace === 'middle') items.push({ k: 'photo-mid', h: 360, gap: 30 });
    items.push({ k: 'line', h: 2, gap: 34 });
    add('t', ev.dateAr, 44, pal.ink, 600, "'El Messiri'", 10);
    add('t', [ev.venue, ev.timeAr].filter(Boolean).join(' · '), 32, pal.soft, 300, null, 6);
    if (f.showNoPhoto) add('t', 'مناسبة خاصة بدون تصوير', 26, pal.soft, 300, null, 36);
    if (d.pass) { items.push({ k: 'qr', h: 300, gap: 18 }); add('t', d.pass.label || 'بطاقة الدخول', 30, pal.ink, 500, null, 0); items[items.length - 1].lab = true; }
    const maxW = W - 260;
    let total = 0;
    items.forEach((it) => {
      if (it.text) { ctx.font = `${it.weight} ${it.size}px ${it.fam}`; it.lines = it.k === 'name' ? [it.text] : wrap(ctx, it.text, maxW); it.h = it.lines.length * it.size * 1.3; }
      total += it.h + it.gap;
    });
    let y = Math.max(110, (H - total) / 2 + (t.deco === 'arch' ? 60 : 0));
    for (const it of items) {
      if (it.k === 'rings') ctx.drawImage(rings, W / 2 - (it.h * rings.width / rings.height) / 2, y, it.h * rings.width / rings.height, it.h);
      else if (it.k === 'photo' || it.k === 'photo-mid') {
        ctx.save(); ctx.beginPath();
        if (it.k === 'photo') ctx.arc(W / 2, y + it.h / 2, it.h / 2, 0, Math.PI * 2); else ctx.rect(W / 2 - 300, y, 600, it.h);
        ctx.clip(); cover(ctx, photo, it.k === 'photo' ? W / 2 - it.h / 2 : W / 2 - 300, y, it.k === 'photo' ? it.h : 600, it.h); ctx.restore();
        ctx.strokeStyle = pal.line; ctx.lineWidth = 4; ctx.beginPath();
        if (it.k === 'photo') ctx.arc(W / 2, y + it.h / 2, it.h / 2, 0, Math.PI * 2); else ctx.rect(W / 2 - 300, y, 600, it.h);
        ctx.stroke();
      } else if (it.k === 'qr') qrBox(ctx, d.pass.code, W / 2, y, it.h);
      else if (it.k === 'line') { ctx.fillStyle = pal.line; ctx.fillRect(W / 2 - 80, y, 160, 2); }
      else if (it.lab) {
        /* the line under the guest's QR ("بطاقة دخول لشخصين"): the dashboard writes each guest's own line there from
           the label strip (labelStrip), so the pass made for it leaves the place empty (pass.blank) */
        const lh = Math.round(it.size * 1.5), lw = W - 260;
        canvas._lab = { x: (W / 2 - lw / 2) / W, y: (y - it.size * 0.25) / H, w: lw / W, h: lh / H, color: it.color, size: it.size, weight: it.weight, fam: it.fam };
        if (!d.pass.blank) { ctx.font = `${it.weight} ${it.size}px ${it.fam}`; ctx.fillStyle = it.color; ctx.fillText(it.text, W / 2, y + it.size * 1.3 - it.size * 0.3); }
      } else {
        ctx.font = `${it.weight} ${it.size}px ${it.fam}`; ctx.fillStyle = it.color;
        it.lines.forEach((l, i) => {
          let s = it.size; ctx.font = `${it.weight} ${s}px ${it.fam}`;
          while (ctx.measureText(l).width > maxW && s > 40) { s -= 4; ctx.font = `${it.weight} ${s}px ${it.fam}`; }
          ctx.fillText(l, W / 2, y + it.size * (i + 1) * 1.3 - it.size * 0.3);
        });
      }
      y += it.h + it.gap;
    }
    return canvas;
  }
  // a picture the host picked, made smaller for sending: JPEG data URL
  function shrink(file, max) {
    return new Promise((ok, no) => {
      const r = new FileReader();
      r.onerror = () => no(new Error('ما قدرنا نقرأ الملف.'));
      r.onload = () => { const i = new Image(); i.onerror = () => no(new Error('الملف مو صورة.')); i.onload = () => {
        const k = Math.min(1, (max || 1600) / Math.max(i.width, i.height)), c = document.createElement('canvas');
        c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.88));
      }; i.src = r.result; };
      r.readAsDataURL(file);
    });
  }
  // an uploaded card, with the guest's QR on it for the entry pass: q = { x, y, s } as parts of the card width/height (centre, size)
  async function drawUpload(canvas, src, pass, q) {
    await fonts();
    const im = await img(src); if (!im) return canvas;
    const w = W, h = Math.round(W * im.height / im.width); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d'); ctx.drawImage(im, 0, 0, w, h);
    if (pass) {
      q = q || { x: 0.5, y: 0.72, s: 0.26 }; const size = q.s * w; qrBox(ctx, pass.code, q.x * w, q.y * h - size / 2, size);
      /* the guest count line under the QR, on a white strip like the QR box */
      const lh = Math.round(size * 0.2), lw = Math.round(size * 1.5), lx = q.x * w - lw / 2, ly = q.y * h + size / 2 + size * 0.04;
      ctx.save(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx, ly, lw, lh, lh / 2) : ctx.rect(lx, ly, lw, lh); ctx.fill(); ctx.restore();
      const fs = Math.round(lh * 0.55);
      canvas._lab = { x: (lx + lh / 2) / w, y: ly / h, w: (lw - lh) / w, h: lh / h, color: '#0E0E0E', size: fs, weight: 500, fam: "'Readex Pro'" };
      if (!pass.blank) { ctx.font = `500 ${fs}px 'Readex Pro'`; ctx.fillStyle = '#0E0E0E'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pass.label || 'بطاقة الدخول', q.x * w, ly + lh / 2); }
    }
    return canvas;
  }
  /* "بطاقة دخول لشخصين": the line under each guest's QR, by how many people the pass is for */
  function passLabel(n) {
    n = Math.round(Number(n) || 0);
    return n < 1 ? 'بطاقة الدخول' : n === 1 ? 'بطاقة دخول لشخص واحد' : n === 2 ? 'بطاقة دخول لشخصين' : 'بطاقة دخول لـ ' + n + (n <= 10 ? ' أشخاص' : ' شخص');
  }
  /* the label strip for the dashboard: one row a count (row 0 = no count, rows 1..LAB_MAX), each the size of the
     place left under the QR (lab, from a pass drawn with blank: true), transparent around the text */
  const LAB_MAX = 30;
  async function labelStrip(cv, lab) {
    await fonts();
    const w = Math.max(1, Math.round(lab.w * cv.width)), h = Math.max(1, Math.round(lab.h * cv.height));
    const c = document.createElement('canvas'); c.width = w; c.height = h * (LAB_MAX + 1);
    const ctx = c.getContext('2d'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl'; ctx.fillStyle = lab.color || '#0E0E0E';
    for (let i = 0; i <= LAB_MAX; i++) {
      let s = lab.size; ctx.font = `${lab.weight || 500} ${s}px ${lab.fam || "'Readex Pro'"}`;
      const t = passLabel(i); while (ctx.measureText(t).width > w - 8 && s > 10) { s -= 2; ctx.font = `${lab.weight || 500} ${s}px ${lab.fam || "'Readex Pro'"}`; }
      ctx.fillText(t, w / 2, h * i + h / 2);
    }
    return c;
  }
  window.INVCARD = { draw, drawUpload, shrink, passLabel, labelStrip, LAB_MAX, TPL, PAL, KIND, OPEN, W, H };
})();
