(function () {
  const $ = (s) => document.querySelector(s);
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();

  async function loadPackages() {
    try {
      const r = await fetch('/api/packages');
      return (await r.json()).packages || [];
    } catch {
      return [];
    }
  }

  // Home page: package cards
  const list = $('#package-list');
  if (list) {
    loadPackages().then((pkgs) => {
      list.innerHTML = pkgs
        .map(
          (p) => `<div class="card">
            <div class="big">${p.guests}</div>
            <div>ضيف</div>
            <p class="muted">${p.staff} ${p.staff === 1 ? 'موظفة' : 'موظفات'} على الطاولة</p>
            <p>${p.price != null ? p.price + ' د.ك' : 'السعر قريباً'}</p>
            <a class="btn" href="/book?guests=${p.guests}">احجز</a>
          </div>`
        )
        .join('');
    });
  }

  // Booking page
  const form = $('#booking-form');
  if (form) {
    const today = new Date().toISOString().slice(0, 10);
    $('#date').min = today;
    const pre = new URLSearchParams(location.search).get('guests');

    loadPackages().then((pkgs) => {
      $('#guests').innerHTML = pkgs
        .map((p) => `<option value="${p.guests}" ${String(p.guests) === pre ? 'selected' : ''}>${p.guests} ضيف</option>`)
        .join('');
    });

    const msg = $('#form-msg');
    const show = (text, ok) => { msg.textContent = text; msg.className = 'msg ' + (ok ? 'ok' : 'err'); };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const btn = form.querySelector('button');
      btn.disabled = true;
      try {
        const r = await fetch('/api/bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        const res = await r.json().catch(() => ({}));
        if (r.ok) {
          show('تم استلام طلبك، بنتواصل معك قريباً لتأكيد الحجز.', true);
          form.reset();
        } else if (r.status === 422) {
          show('تأكد من تعبئة جميع الحقول بشكل صحيح.', false);
        } else if (res.error === 'booking_backend_not_configured') {
          show('الحجز أونلاين غير متاح حالياً، يرجى التواصل معنا مباشرة.', false);
        } else {
          show('صار خطأ، حاول مرة ثانية.', false);
        }
      } catch {
        show('تعذر الاتصال، حاول مرة ثانية.', false);
      } finally {
        btn.disabled = false;
      }
    });
  }
})();
