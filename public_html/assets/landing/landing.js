/* Tabadolchi landing — small, dependency-free */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  root.classList.add('js');
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };

  /* ---------- formatting ---------- */
  var nf = (window.Intl && Intl.NumberFormat) ? new Intl.NumberFormat('fa-IR') : null;
  function fa(n) { n = Math.round(n); return nf ? nf.format(n) : String(n); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function render(el, v) {
    var unit = el.getAttribute('data-unit');
    if (unit === 'pct') { el.textContent = fa(v) + '٪'; return; }
    if (el.hasAttribute('data-plain')) { el.textContent = fa(v) + ' تومان'; return; }
    el.innerHTML = fa(v) + ' <small>تومان</small>';
  }

  /* ---------- navbar: shrink + active indicator ---------- */
  var nav = $('#nav'), links = $$('[data-nav]'), ind = $('.nav__ind'), ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { nav.classList.toggle('is-scrolled', window.scrollY > 24); ticking = false; });
  }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  function moveInd(a) {
    if (!ind) return;
    if (!a) { ind.style.opacity = '0'; return; }
    var box = a.parentNode.getBoundingClientRect(), r = a.getBoundingClientRect();
    ind.style.width = r.width + 'px';
    ind.style.transform = 'translateX(' + (r.left - box.left) + 'px)';
    ind.style.opacity = '1';
  }
  var current = null;
  function setActive(id) {
    var a = null;
    links.forEach(function (l) { var on = l.getAttribute('href') === '#' + id; l.classList.toggle('is-active', on); if (on) a = l; });
    current = a; moveInd(a);
  }
  if ('IntersectionObserver' in window) {
    var secIo = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['top', 'how', 'features', 'vip', 'fees', 'faq'].forEach(function (id) { var s = d.getElementById(id); if (s) secIo.observe(s); });
  }
  window.addEventListener('resize', function () { moveInd(current); }, { passive: true });

  /* ---------- mobile drawer ---------- */
  var drawer = $('#drawer'), burger = $('#burger');
  function toggleDrawer(open) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    d.body.classList.toggle('no-scroll', open);
    if (open) { var x = $('.drawer__x'); x && x.focus({ preventScroll: true }); }
  }
  burger.addEventListener('click', function () { toggleDrawer(!drawer.classList.contains('is-open')); });
  $$('[data-close]', drawer).forEach(function (el) { el.addEventListener('click', function () { toggleDrawer(false); }); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drawer.classList.contains('is-open')) { toggleDrawer(false); burger.focus(); } });

  /* ---------- scroll reveal ---------- */
  var heroBits = $$('.hero .reveal'); heroBits.forEach(function (el, i) { el.style.setProperty('--h', i); });
  var revIo = ('IntersectionObserver' in window && !RM) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); revIo.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  function watch(el) { if (revIo) revIo.observe(el); else el.classList.add('is-in'); }
  $$('.reveal, .hero__art').forEach(watch);

  /* ---------- counters (live data only) ---------- */
  function countUp(el, to) {
    if (RM || !(to > 0)) { render(el, to); return; }
    var start = null, dur = 1300;
    function step(t) {
      if (start === null) start = t;
      var p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 3);
      render(el, to * e);
      if (p < 1) requestAnimationFrame(step); else render(el, to);
    }
    requestAnimationFrame(step);
  }
  function fillLive(cfg) {
    var els = $$('[data-live]');
    var cIo = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { cIo.unobserve(e.target); countUp(e.target, +e.target.getAttribute('data-v')); } });
    }, { threshold: 0.4 }) : null;
    els.forEach(function (el) {
      var v = cfg[el.getAttribute('data-live')];
      if (typeof v !== 'number' || !isFinite(v)) return;
      el.setAttribute('data-v', v);
      if (cIo && !el.hasAttribute('data-plain')) cIo.observe(el); else render(el, v);
    });
  }

  /* ---------- VIP plans ---------- */
  var gem = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 9l4-4h8l4 4-8 11z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 9h16M9.5 5L12 20M14.5 5L12 20" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
  function renderPlans(plans) {
    var box = $('#plans');
    if (!plans || !plans.length) {
      box.innerHTML = '<div class="plans__msg reveal">در حال حاضر اطلاعات پلن‌های VIP در دسترس نیست. فهرست به‌روز پلن‌ها و قیمت‌ها را بعد از ورود، در بخش «اشتراک VIP» داخل اپ ببینید.<br><a class="btn btn--ghost" href="/frontend/">ورود و مشاهدهٔ پلن‌ها</a></div>';
      $$('.reveal', box).forEach(watch); return;
    }
    var hot = plans.length >= 3 ? 1 : -1;
    box.innerHTML = plans.map(function (p, i) {
      var feats = (Array.isArray(p.features) ? p.features : []).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
      var dur = +p.duration_days > 0 ? 'اعتبار ' + fa(p.duration_days) + ' روزه' : '';
      return '<article class="plan reveal' + (i === hot ? ' plan--hot' : '') + '" style="--d:' + i + '">' +
        (i === hot ? '<span class="plan__tag">پیشنهاد ما</span>' : '') +
        '<span class="plan__gem plan__gem--' + (i % 3) + '">' + gem + '</span>' +
        '<h3>' + esc(p.title) + '</h3>' +
        '<div class="plan__price"><b>' + fa(+p.price || 0) + '</b><span>تومان</span></div>' +
        '<div class="plan__dur">' + dur + '</div>' +
        (feats ? '<ul>' + feats + '</ul>' : '') +
        '<a class="btn ' + (i === hot ? 'btn--primary' : 'btn--ghost') + ' btn--block" href="/frontend/">فعال‌سازی ' + esc(String(p.title || '').split('(')[0].trim() || 'VIP') + '</a>' +
        '</article>';
    }).join('');
    $$('.reveal', box).forEach(watch);
  }

  function fail() {
    renderPlans(null);
    var st = $('#feesStatus');
    if (st) { st.hidden = false; st.textContent = 'دریافت ارقام زنده ممکن نشد؛ کارمزدهای دقیق هنگام ثبت آگهی و برداشت داخل اپ نمایش داده می‌شوند.'; }
    $$('[data-live]').forEach(function (el) { if (el.textContent === '—' && el.hasAttribute('data-plain')) el.textContent = 'مبلغ تعیین‌شده'; });
    var note = $('.hero__note'); if (note) note.hidden = true;
    var facts = $('.hero__facts'); if (facts) facts.hidden = true;
  }

  var ctrl = ('AbortController' in window) ? new AbortController() : null;
  var to = setTimeout(function () { ctrl && ctrl.abort(); }, 8000);
  fetch('/api/settings/public', { headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined, credentials: 'same-origin' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (cfg) {
      clearTimeout(to);
      if (!cfg || cfg.ok === false) throw new Error('bad payload');
      fillLive(cfg);
      renderPlans(Array.isArray(cfg.vip_plans) ? cfg.vip_plans.filter(function (p) { return p && +p.is_active !== 0; }) : null);
    })
    .catch(function () { clearTimeout(to); fail(); });

  /* ---------- FAQ accordion (animated) ---------- */
  $$('.qa').forEach(function (det) {
    var sum = $('summary', det), body = $('.qa__a', det), anim = null;
    sum.addEventListener('click', function (e) {
      if (RM || !body.animate) return;
      e.preventDefault();
      if (anim) anim.cancel();
      var opening = !det.open;
      if (opening) {
        $$('.qa[open]').forEach(function (o) { if (o !== det) $('summary', o).click(); });
        det.open = true;
        var h = body.scrollHeight;
        anim = body.animate([{ height: '0px', opacity: 0 }, { height: h + 'px', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
        anim.onfinish = function () { anim = null; };
      } else {
        var h2 = body.offsetHeight;
        anim = body.animate([{ height: h2 + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 260, easing: 'ease-in' });
        anim.onfinish = function () { det.open = false; anim = null; };
      }
    });
  });
})();
