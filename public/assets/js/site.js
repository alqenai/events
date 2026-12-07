// Shared header, footer, icons and contact details for every page.
(function () {
  const page = document.body.dataset.page || '';
  const signedIn = /(?:^|;\s*)ce_in=1/.test(document.cookie);
  const I = (id) => `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`;
  window.I = I;
  const nav = [['/', 'home', 'الرئيسية'], ['/how', 'how', 'كيف نعمل'], ['/pricing', 'pricing', 'الأسعار'], ['/addons', 'addons', 'الخدمات الإضافية']];
  const arrow = '<span data-i="arrow"></span>';
  const MENU = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

  const h = document.createElement('header');
  h.className = 'site';
  h.innerHTML = `<div class="wrap"><a class="logo" href="/" aria-label="Cavaraty Events"><img src="/assets/img/logo-horizontal-dark.png" alt="Cavaraty Events" width="254" height="36"></a>
  <nav>${nav.map(([u, k, t]) => `<a href="${u}" class="${k === page ? 'on' : ''}">${t}</a>`).join('')}</nav>
  <div class="hdr-l"><a class="mine${page === 'my' ? ' on' : ''}" href="/my"><span data-i="users"></span>${signedIn ? 'حسابي' : 'تسجيل الدخول'}</a><a class="btn gl sm" href="/book">احجز الآن ${arrow}</a>
  <button class="burger" aria-label="القائمة" aria-expanded="false">${MENU}</button></div></div>`;
  document.body.prepend(h);

  const m = document.createElement('div');
  m.className = 'mnav';
  m.innerHTML = nav.map(([u, k, t]) => `<a href="${u}">${t}</a>`).join('') + `<a href="/my">${signedIn ? 'حسابي' : 'تسجيل الدخول'}</a>` + '<a href="/faq">الأسئلة الشائعة</a><a href="/contact">تواصل معنا</a>' + `<a class="btn g" href="/book">احجز الآن ${arrow}</a>`;
  h.after(m);
  const burger = h.querySelector('.burger');
  burger.addEventListener('click', () => {
    const open = m.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
    burger.innerHTML = open ? I('x') : MENU;
  });

  if (document.body.dataset.nofooter === undefined) {
    const f = document.createElement('footer');
    f.className = 'site';
    f.innerHTML = `<div class="wrap"><div class="cols">
    <div><img src="/assets/img/logo-horizontal-light.png" alt="Cavaraty Events" style="height:34px"><p style="margin-top:16px">خدمة تغطية كاميرات الهواتف في الحفلات والأعراس.</p>
    <div class="soc"><a data-c="whatsapp" target="_blank" rel="noopener" aria-label="واتساب"><span data-i="whats"></span></a><a data-c="instagram" target="_blank" rel="noopener" aria-label="انستغرام"><span data-i="insta"></span></a><a data-c="phone" aria-label="اتصال"><span data-i="call"></span></a><a data-c="email" aria-label="البريد الإلكتروني"><span data-i="mail"></span></a></div>
    <div class="fdiv"><i></i><img src="/assets/img/rings-w.png" alt=""><i></i></div></div>
    <div><h4>الخدمة</h4><p><a href="/how"><span class="fi" data-i="cover"></span>كيف نعمل</a></p><p><a href="/pricing"><span class="fi" data-i="tag"></span>الأسعار</a></p><p><a href="/addons"><span class="fi" data-i="gift"></span>الخدمات الإضافية</a></p></div>
    <div><h4>الحجز</h4><p><a href="/book"><span class="fi" data-i="calendar"></span>احجز الآن</a></p><p><a href="/terms"><span class="fi" data-i="doc"></span>الشروط والأحكام</a></p><p><a href="/faq#cancel"><span class="fi" data-i="refund"></span>سياسة الإلغاء</a></p></div>
    <div><h4>تواصل</h4><p data-c="whatsapp"><a target="_blank" rel="noopener"><span class="fi" data-i="whats"></span>واتساب</a></p><p data-c="instagram"><a target="_blank" rel="noopener"><span class="fi" data-i="insta"></span>انستغرام</a></p><p data-c="email"><a><span class="fi" data-i="mail"></span>البريد الإلكتروني</a></p><p><a href="/contact"><span class="fi" data-i="chat"></span>صفحة التواصل</a></p></div></div>
    <div class="bottom"><span>© ${new Date().getFullYear()} Cavaraty Events</span><span style="display:flex;gap:26px;flex-wrap:wrap"><a href="/faq"><span class="fi" data-i="help"></span>الأسئلة الشائعة</a><a href="/contact"><span class="fi" data-i="chat"></span>تواصل معنا</a><a href="https://www.cavaraty.com" target="_blank" rel="noopener">متجر كفراتي ↗</a></span></div></div>`;
    document.body.append(f);
  }

  // contact details come from the server (Hostinger env), shown only when set
  window.SITE = fetch('/api/site').then((r) => r.json()).catch(() => ({ contact: {} }));
  window.SITE.then((s) => {
    const c = s.contact || {};
    const links = {
      whatsapp: c.whatsapp && 'https://wa.me/' + c.whatsapp,
      instagram: c.instagram && 'https://instagram.com/' + c.instagram,
      email: c.email && 'mailto:' + c.email,
      phone: c.phone && 'tel:' + c.phone.replace(/\s/g, ''),
    };
    document.querySelectorAll('[data-c]').forEach((el) => {
      const k = el.dataset.c, href = links[k];
      if (!href) { el.classList.add('hide'); return; }
      el.classList.remove('hide');
      const a = el.tagName === 'A' ? el : el.querySelector('a');
      if (a) a.href = href;
      el.querySelectorAll('[data-cv]').forEach((v) => { v.textContent = k === 'instagram' ? '@' + c.instagram : k === 'whatsapp' ? '+' + c.whatsapp : c[k]; });
    });
    if (links.whatsapp && !document.querySelector('.wa') && document.body.dataset.nowa === undefined) {
      document.body.insertAdjacentHTML('beforeend', `<a class="wa" href="${links.whatsapp}" target="_blank" rel="noopener" aria-label="واتساب"><span data-i="whats">${I('whats')}</span></a>`);
    }
  });

  window.fillIcons = (root) => (root || document).querySelectorAll('[data-i]').forEach((el) => { if (!el.firstElementChild) el.innerHTML = I(el.dataset.i); });
  window.fillIcons();

  // Arabic digits and money
  const AR = '٠١٢٣٤٥٦٧٨٩';
  window.ar = (v) => String(v).replace(/\d/g, (d) => AR[d]);
  window.kd = (n) => (n == null ? '—' : window.ar(Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 })) + ' د.ك');
})();
