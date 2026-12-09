// Shared header, footer, icons and contact details for every page.
// Arabic pages live at /, English copies at /en/ (built by tools/build-en.py). <html lang> picks the language.
(function () {
  const EN = document.documentElement.lang === 'en';
  const t = (a, e) => (EN ? e : a);
  const P = EN ? '/en' : '';
  const L = (p) => (EN ? (p === '/' ? '/en/' : '/en' + p) : p); // local link in the current language
  window.LANG = EN ? 'en' : 'ar';
  window.L = L;

  const page = document.body.dataset.page || '';
  const signedIn = /(?:^|;\s*)ce_in=1/.test(document.cookie);
  const I = (id) => `<svg class="i" aria-hidden="true"><use href="#${id}"/></svg>`;
  window.I = I;
  // two services only (Ali, 7 Dec 2026): camera covering and e-invitations
  // no «Home» link: the logo goes home; each service with its own icon (Ali, 8 Dec 2026)
  const nav = [['/covering', 'covering', t('تغطية الكاميرات', 'Camera covering'), 'covering-icon'], ['/e-invitations', 'einv', t('الدعوات الإلكترونية', 'E-invitations'), 'einv-icon'], ['/on-time', 'ontime', t('موعدي', 'Mawidi'), 'on-time-icon']];
  const NI = (f) => `<img class="nic" src="/assets/img/${f}.svg" alt="" width="26" height="26">`;  // Mawidi: third service, free (Ali, 8 Dec 2026)  // pricing and FAQ live in the footer (Ali)
  const MENU = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  // no «احجز الآن» button in the header or menu, only «حسابي» (Ali, 9 Dec 2026)
  const acct = signedIn ? t('حسابي', 'My account') : t('تسجيل الدخول', 'Sign in');

  // the same page in the other language
  // (Ali 9 Dec) never stack /en/en/… (it gave «page not found»); pages that exist only in Arabic (Mawidi app, invite and
  // reply pages) switch to the English page of their service instead of an English copy that is not there
  const path = location.pathname, base = path.replace(/^(\/en)+(?=\/|$)/, '') || '/';
  const arOnly = /^\/(on-time\/app|r\/|p\/|i\/|d\/|scan|invitations)/.test(base) ? (/^\/(on-time|r\/|p\/)/.test(base) ? '/on-time' : '/e-invitations') : '';
  const other = arOnly ? (EN ? arOnly : '/en' + arOnly) : (EN ? base : (base === '/' ? '/en/' : '/en' + base)) + location.search + location.hash;
  const lang = `<span class="lang"><a href="${EN ? other : '#'}" class="${EN ? '' : 'on'}" lang="ar" hreflang="ar">عربي</a><a href="${EN ? '#' : other}" class="${EN ? 'on' : ''}" lang="en" hreflang="en">EN</a></span>`;

  const h = document.createElement('header');
  h.className = 'site';
  h.innerHTML = `<div class="wrap"><a class="logo" href="${L('/')}" aria-label="Cavaraty Events"><img src="/assets/img/logo-horizontal-dark.png" alt="Cavaraty Events" width="254" height="36"></a>
  <nav>${nav.map(([u, k, x, f]) => `<a href="${L(u)}" class="${k === page ? 'on' : ''}">${NI(f)}${x}</a>`).join('')}</nav>
  <div class="hdr-l">${signedIn ? '' : lang}${signedIn ? `<div class="acm"><button class="mine${page === 'my' ? ' on' : ''}" aria-haspopup="true" aria-expanded="false"><span data-i="users"></span>${acct}<svg class="i car" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><div class="acd" hidden><a href="${L('/my')}"><span data-i="dash"></span>${t('خدماتي', 'My services')}</a><a href="${L('/my')}?s=profile"><span data-i="users"></span>${t('بياناتي', 'My details')}</a><a href="${L('/my')}?s=password"><span data-i="shield"></span>${t('تغيير كلمة السر', 'Change password')}</a><div class="acl"><span>${t('اللغة', 'Language')}</span>${lang}</div><button class="aco"><span data-i="x"></span>${t('خروج', 'Sign out')}</button></div></div>` : `<a class="mine" href="${L('/my')}"><span data-i="users"></span>${acct}</a>`}
  <button class="burger" aria-label="${t('القائمة', 'Menu')}" aria-expanded="false">${MENU}</button></div></div>`;
  document.body.prepend(h);
  // «حسابي» opens a small menu: services, details, password, language, sign out (Ali, 9 Dec 2026)
  const acm = h.querySelector('.acm');
  if (acm) {
    const b = acm.querySelector('.mine'), d = acm.querySelector('.acd');
    const set = (o) => { d.hidden = !o; b.setAttribute('aria-expanded', o); };
    b.addEventListener('click', (e) => { e.stopPropagation(); set(d.hidden); });
    document.addEventListener('click', (e) => { if (!acm.contains(e.target)) set(false); });
    acm.querySelector('.aco').addEventListener('click', () => fetch('/api/account/logout', { method: 'POST' }).finally(() => { location.href = L('/'); }));
  }
  h.querySelectorAll('.lang a[href="#"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

  const m = document.createElement('div');
  m.className = 'mnav';
  m.innerHTML = nav.map(([u, k, x, f]) => `<a href="${L(u)}">${NI(f)}${x}</a>`).join('') + `<a href="${L('/my')}">${acct}</a>` + `<a href="${L('/contact')}">${t('تواصل معنا', 'Contact us')}</a>` + `<a href="${other}" lang="${EN ? 'ar' : 'en'}">${EN ? 'عربي' : 'English'}</a>`;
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
    <div><img src="/assets/img/logo-horizontal-light.png" alt="Cavaraty Events" style="height:34px">
    <div class="soc" style="margin-top:20px"><a data-c="whatsapp" target="_blank" rel="noopener" aria-label="${t('واتساب', 'WhatsApp')}"><span data-i="whats"></span></a><a data-c="instagram" target="_blank" rel="noopener" aria-label="${t('انستغرام', 'Instagram')}"><span data-i="insta"></span></a><a data-c="phone" aria-label="${t('اتصال', 'Call')}"><span data-i="call"></span></a><a data-c="email" aria-label="${t('البريد الإلكتروني', 'Email')}"><span data-i="mail"></span></a></div>
    <div class="fdiv"><i></i><img src="/assets/img/rings-w.png" alt=""><i></i></div></div>
    <div><h4>${t('خدماتنا', 'Our services')}</h4><p><a href="${L('/covering')}"><span class="fi" data-i="cover"></span>${t('تغطية كاميرات الهواتف', 'Phone camera covering')}</a></p><p><a href="${L('/e-invitations')}"><span class="fi" data-i="mail"></span>${t('الدعوات الإلكترونية', 'E-invitations')}</a></p><p><a href="${L('/on-time')}"><span class="fi" data-i="clock"></span>${t('موعدي (مجاناً)', 'Mawidi (free)')}</a></p><p><a href="${L('/pricing')}"><span class="fi" data-i="tag"></span>${t('الأسعار', 'Pricing')}</a></p></div>
    <div><h4>${t('الحجز', 'Booking')}</h4><p><a href="${L('/book')}"><span class="fi" data-i="calendar"></span>${t('احجز الآن', 'Book now')}</a></p><p><a href="${L('/terms')}"><span class="fi" data-i="doc"></span>${t('الشروط والأحكام', 'Terms & conditions')}</a></p><p><a href="${L('/faq')}#cancel"><span class="fi" data-i="refund"></span>${t('سياسة الإلغاء', 'Cancellation policy')}</a></p></div>
    <div><h4>${t('تواصل', 'Contact')}</h4><p data-c="whatsapp"><a target="_blank" rel="noopener"><span class="fi" data-i="whats"></span>${t('واتساب', 'WhatsApp')}</a></p><p data-c="instagram"><a target="_blank" rel="noopener"><span class="fi" data-i="insta"></span>${t('انستغرام', 'Instagram')}</a></p><p data-c="email"><a><span class="fi" data-i="mail"></span>${t('البريد الإلكتروني', 'Email')}</a></p><p><a href="${L('/contact')}"><span class="fi" data-i="chat"></span>${t('صفحة التواصل', 'Contact page')}</a></p></div></div>
    <div class="bottom"><span>© ${new Date().getFullYear()} Cavaraty Events</span><span style="display:flex;gap:26px;flex-wrap:wrap"><a href="${L('/faq')}"><span class="fi" data-i="help"></span>${t('الأسئلة الشائعة', 'FAQ')}</a><a href="${L('/contact')}"><span class="fi" data-i="chat"></span>${t('تواصل معنا', 'Contact us')}</a><a href="https://www.cavaraty.com" target="_blank" rel="noopener">${t('متجر كفراتي', 'Cavaraty store')} ↗</a></span></div></div>`;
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
      document.body.insertAdjacentHTML('beforeend', `<a class="wa" href="${links.whatsapp}" target="_blank" rel="noopener" aria-label="${t('واتساب', 'WhatsApp')}"><span data-i="whats">${I('whats')}</span></a>`);
    }
  });

  window.fillIcons = (root) => (root || document).querySelectorAll('[data-i]').forEach((el) => { if (!el.firstElementChild) el.innerHTML = I(el.dataset.i); });
  window.fillIcons();

  // digits: English digits (0-9) on every page, they read clearer (Ali, 7 Dec 2026)
  window.ar = (v) => String(v);
  window.kd = (n) => (n == null ? '—' : window.ar(Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 })) + t(' د.ك', ' KD'));
})();
