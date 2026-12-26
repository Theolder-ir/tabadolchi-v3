/* ═══════════════════════════════════════════════════════════
   تبادل‌چی — پنل مدیریت v3 (RBAC ریزدانه)
   منوها و دکمه‌ها بر اساس مجوزهای ادمین فعلی نمایش داده می‌شوند؛
   کنترل نهایی همیشه در سرور انجام می‌شود.
   ═══════════════════════════════════════════════════════════ */
(function () {
  const { icon, esc, num, toman, short, date, dateTime, ago, initial, badge, toast, modal, confirmDialog, formDialog,
    openDrawer, closeDrawer, table, bindRows, pager, debounce, skeleton, C } = UI;

  const S = { me: null, perms: [], role: '', sec: null, f: {}, stats: null, rolesCache: null, ticketSel: null };
  const can = (p) => S.perms.includes('*') || S.perms.includes(p) || S.perms.includes(p.split('.')[0] + '.*');
  const canAny = (list) => list.some(can);
  const isSuper = () => S.perms.includes('*');

  const SECTIONS = [
    { id: 'dashboard',   label: 'داشبورد',            icon: 'dashboard', group: 'نمای کلی',        need: ['dashboard.view'],             sub: 'شاخص‌های کلیدی و روند فعالیت پلتفرم' },
    { id: 'ads',         label: 'آگهی‌ها',             icon: 'megaphone', group: 'عملیات',          need: ['ads.view'],                   sub: 'بررسی، تایید و مدیریت آگهی‌ها', badge: 'pending_ads' },
    { id: 'tasks',       label: 'تسک‌ها و مدارک',      icon: 'checkSq',   group: 'عملیات',          need: ['tasks.view'],                 sub: 'پایش تسک‌ها و مدارک ارسالی' },
    { id: 'disputes',    label: 'داوری اختلاف',        icon: 'scale',     group: 'عملیات',          need: ['disputes.view'],              sub: 'رسیدگی به اعتراض‌ها و صدور رای', badge: 'open_disputes' },
    { id: 'users',       label: 'کاربران',             icon: 'users',     group: 'کاربران و مالی',  need: ['users.view'],                 sub: 'پروفایل، کیف‌پول، نشست‌ها و وضعیت کاربران' },
    { id: 'withdrawals', label: 'برداشت‌ها',           icon: 'wallet',    group: 'کاربران و مالی',  need: ['withdrawals.view'],           sub: 'تسویه شبا و درخواست‌های برداشت', badge: 'pending_withdrawals' },
    { id: 'finance',     label: 'مالی و دفترکل',       icon: 'bank',      group: 'کاربران و مالی',  need: ['finance.view'],               sub: 'تراکنش‌ها، خلاصه مالی و خروجی' },
    { id: 'vip',         label: 'طرح‌های VIP',         icon: 'crown',     group: 'کاربران و مالی',  need: ['vip.manage', 'settings.view'], sub: 'قیمت، مدت و مزایای اشتراک ویژه' },
    { id: 'tickets',     label: 'تیکت‌ها',             icon: 'ticket',    group: 'پشتیبانی',        need: ['tickets.view'],               sub: 'گفتگو با کاربران و ارجاع تیکت', badge: 'open_tickets' },
    { id: 'reports',     label: 'تخلفات و گزارش‌ها',   icon: 'flag',      group: 'پشتیبانی',        need: ['abuse.manage', 'reports.view'], sub: 'گزارش‌های تخلف و تحلیل‌ها', badge: 'pending_reports' },
    { id: 'broadcast',   label: 'اعلان همگانی',        icon: 'bell',      group: 'پشتیبانی',        need: ['notifications.send'],         sub: 'ارسال اعلان به بخش‌های مختلف کاربران' },
    { id: 'roles',       label: 'نقش‌ها و دسترسی',     icon: 'shield',    group: 'امنیت و سیستم',   need: ['roles.view'],                 sub: 'ماتریس مجوزها، نقش‌های سفارشی و مدیران' },
    { id: 'audit',       label: 'لاگ ممیزی',           icon: 'scroll',    group: 'امنیت و سیستم',   need: ['audit.view'],                 sub: 'تاریخچه کامل عملیات مدیران' },
    { id: 'settings',    label: 'تنظیمات',             icon: 'gear',      group: 'امنیت و سیستم',   need: ['settings.view'],              sub: 'کارمزدها، محدودیت‌ها و درگاه پرداخت' },
    { id: 'health',      label: 'سلامت سیستم',         icon: 'pulse',     group: 'امنیت و سیستم',   need: ['system.health'],              sub: 'وضعیت سرور، پایگاه داده و امنیت' },
  ];
  const allowed = () => SECTIONS.filter(s => canAny(s.need));
  const RENDER = {};
  const $view = () => document.getElementById('view');
  const ROLE_FA = { super_admin: 'مدیر کل', operations: 'مدیر عملیات', finance: 'مدیر مالی', ad_moderator: 'ناظر آگهی', support: 'پشتیبانی', trust_safety: 'بازرس تخلفات', analyst: 'تحلیلگر' };
  const roleName = (slug) => (S.rolesCache && (S.rolesCache.find(r => r.slug === slug) || {}).title) || (slug === S.role && S.roleTitle) || ROLE_FA[slug] || slug;
  const CAT_FA = { telegram: 'تلگرام', join: 'عضویت', follow: 'فالو', like: 'لایک', app: 'اپلیکیشن', instagram: 'اینستاگرام', youtube: 'یوتیوب', other: 'سایر' };
  const LEVEL_FA = { Bronze: 'برنزی', Silver: 'نقره‌ای', Gold: 'طلایی', Diamond: 'الماس' };
  const TX_FA = { charge: 'شارژ', withdraw: 'برداشت', lock: 'قفل بودجه', unlock: 'آزادسازی', reward: 'پاداش', fee: 'کارمزد', refund: 'استرداد', dispute_credit: 'اعتبار داوری', adjustment: 'اصلاحی', vip_purchase: 'خرید VIP', referral_bonus: 'پاداش دعوت' };

  /* ═════════ Boot ═════════ */
  document.addEventListener('DOMContentLoaded', boot);
  async function boot() {
    if (document.documentElement.classList.contains('pre-collapsed')) document.body.classList.add('side-collapsed');
    UI.hydrateIcons();
    syncThemeIcon();
    bindChrome();
    window.onSessionExpired = (msg) => { clearToken(); renderLogin(msg || 'نشست شما منقضی شده است.'); };
    if (!getToken()) return renderLogin();
    try {
      const me = await AdminAPI.me();
      if (!me.is_admin) return renderDenied();
      S.me = me;
      S.perms = me.permissions || [];
      S.role = me.admin_role || '';
      renderNav();
      renderMe();
      AdminAPI.permissions().then(p => { S.roleTitle = p.role_title; renderMe(); }).catch(() => {});
      window.addEventListener('hashchange', () => go(location.hash.slice(1), true));
      const first = (location.hash.slice(1).split('?')[0]) || (allowed()[0] || {}).id;
      if (!allowed().length) return renderNoPerms();
      go(first, true);
      if (can('dashboard.view') && first !== 'dashboard') AdminAPI.dashboard().then(d => { S.stats = d.stats; updateBadges(); }).catch(() => {});
    } catch (e) {
      renderLogin(e.message);
    }
  }

  function bindChrome() {
    document.getElementById('btnMenu').onclick = () => toggleMobileNav(true);
    document.getElementById('btnCollapse').onclick = () => {
      const c = document.body.classList.toggle('side-collapsed');
      try { localStorage.setItem('tbd_admin_side', c ? 'c' : ''); } catch (e) {}
    };
    document.getElementById('btnRefresh').onclick = () => S.sec && go(S.sec, true);
    document.getElementById('btnTheme').onclick = toggleTheme;
    document.getElementById('btnLogout').onclick = logout;
    document.getElementById('scrim').onclick = () => UI.closeTop();
    const ts = document.getElementById('topSearchInp');
    ts.addEventListener('focus', () => { openPalette(ts.value); ts.blur(); });
    document.getElementById('topSearch').addEventListener('click', (e) => { e.preventDefault(); openPalette(''); });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.code === 'KeyK')) { e.preventDefault(); if (S.me) openPalette(''); }
      else if (e.key === 'Escape') { if (document.getElementById('palette').classList.contains('on')) closePalette(); else UI.closeTop(); }
    });
  }
  function toggleMobileNav(on) {
    document.body.classList.toggle('side-open', on);
    if (on) UI.pushLayer('nav', () => toggleMobileNav(false)); else UI.popLayer('nav');
  }
  function toggleTheme() {
    const light = document.documentElement.getAttribute('data-theme') !== 'light';
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
    try { localStorage.setItem('tbd_admin_theme', light ? 'light' : 'dark'); } catch (e) {}
    syncThemeIcon();
  }
  function syncThemeIcon() {
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    document.getElementById('btnTheme').innerHTML = icon(light ? 'moon' : 'sun');
    document.querySelector('meta[name="theme-color"]').content = light ? '#f3f4fb' : '#090b16';
  }
  async function logout() {
    const ok = await confirmDialog({ title: 'خروج از پنل', text: 'از حساب مدیریتی خود خارج می‌شوید.', okLabel: 'خروج' });
    if (!ok) return;
    try { await API.logout(); } catch (e) { /* ignore */ }
    clearToken();
    location.hash = '';
    location.reload();
  }

  function renderNav() {
    const nav = document.getElementById('sideNav');
    let html = '', g = '';
    allowed().forEach(s => {
      if (s.group !== g) { g = s.group; html += `<div class="nav-group">${esc(g)}</div>`; }
      html += `<button class="nav-item" type="button" data-sec="${s.id}" title="${esc(s.label)}">${icon(s.icon)}<span class="lbl">${esc(s.label)}</span>${s.badge ? `<span class="nav-badge hidden" data-badge="${s.badge}"></span>` : ''}</button>`;
    });
    nav.innerHTML = html;
    nav.querySelectorAll('.nav-item').forEach(b => b.onclick = () => go(b.dataset.sec));
  }
  function renderMe() {
    const m = S.me;
    document.getElementById('meCard').innerHTML = `<div class="avatar">${initial(m.name || 'ا')}</div><div class="me-meta"><b>${esc(m.name || 'مدیر')}</b><span>${esc(roleName(S.role))}</span></div>`;
  }
  function updateBadges() {
    if (!S.stats) return;
    document.querySelectorAll('[data-badge]').forEach(el => {
      const n = Number(S.stats[el.dataset.badge] || 0);
      el.textContent = n > 99 ? '۹۹+' : num(n);
      el.classList.toggle('hidden', n <= 0);
    });
  }

  function go(sec, force = false) {
    sec = String(sec || '').split('?')[0];
    const def = allowed().find(s => s.id === sec) || allowed()[0];
    if (!def) return renderNoPerms();
    if (document.body.classList.contains('side-open')) toggleMobileNav(false);
    if (!force && def.id === S.sec) return;
    S.sec = def.id;
    if (location.hash.slice(1) !== def.id) history.replaceState(null, '', '#' + def.id);
    document.querySelectorAll('#sideNav .nav-item').forEach(b => b.classList.toggle('active', b.dataset.sec === def.id));
    document.getElementById('secTitle').textContent = def.label;
    document.getElementById('secSub').textContent = def.sub || '';
    document.title = def.label + ' · پنل مدیریت تبادل‌چی';
    $view().innerHTML = skeleton();
    run(def.id);
  }
  async function run(id) {
    try {
      await RENDER[id]();
      $view().classList.remove('view-enter'); void $view().offsetWidth; $view().classList.add('view-enter');
    } catch (e) {
      if (S.sec !== id) return;
      $view().innerHTML = `<div class="card"><div class="empty">${icon('alert')}<div>${esc(e.message)}</div><button class="btn mt" id="retry">${icon('refresh', 'sm')} تلاش مجدد</button></div></div>`;
      document.getElementById('retry').onclick = () => go(id, true);
    }
  }
  const reload = () => run(S.sec);
  const F = (sec, defaults = {}) => (S.f[sec] = Object.assign({}, defaults, S.f[sec] || {}));
  function setView(html) { $view().innerHTML = html; return $view(); }
  function on(root, sel, fn, ev = 'click') { root.querySelectorAll(sel).forEach(el => el.addEventListener(ev, (e) => fn(el, e))); }
  function tabs(items, active, attr = 'tab') {
    return `<div class="tabs">${items.map(([v, l]) => `<button class="tab ${v === active ? 'active' : ''}" data-${attr}="${esc(v)}" type="button">${esc(l)}</button>`).join('')}</div>`;
  }
  function searchBox(val, ph) {
    return `<div class="search">${icon('search', 'sm')}<input class="inp" data-q value="${esc(val || '')}" placeholder="${esc(ph)}"></div>`;
  }
  function select(name, opts, val) {
    return `<select class="sel" data-f="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  }
  /** اتصال جستجو/فیلتر/تب به state و بارگذاری مجدد */
  function bindFilters(root, f) {
    const q = root.querySelector('[data-q]');
    if (q) q.addEventListener('input', debounce(() => { f.q = q.value.trim(); f.page = 1; reload(); }, 400));
    on(root, '[data-f]', (el) => { f[el.dataset.f] = el.value; f.page = 1; reload(); }, 'change');
    on(root, '[data-tab]', (el) => { f.status = el.dataset.tab; f.page = 1; reload(); });
  }
  const pageFn = (f) => (p) => { f.page = p; reload(); };
  function userCell(name, phone, id) {
    return `<div class="cell-user"><div class="avatar">${initial(name)}</div><div style="min-width:0"><b>${esc(name || 'کاربر')}</b><small class="ltr mono">${esc(phone || '')}</small>${id ? ` <small class="muted">#${num(id)}</small>` : ''}</div></div>`;
  }
  async function act(fn, okMsg) {
    try { const r = await fn(); if (okMsg) toast(okMsg); reload(); return r; } catch (e) { toast(e.message, 'err'); return null; }
  }

  /* ═════════ Login ═════════ */
  function renderLogin(err = '') {
    document.body.classList.add('guest');
    document.getElementById('sideNav').innerHTML = '';
    document.getElementById('secTitle').textContent = 'ورود به پنل مدیریت';
    setView(`<div class="card glass login-box view-enter">
      <div class="logo">ت</div>
      <h2 style="font-size:1.15rem;font-weight:900">ورود مدیران تبادل‌چی</h2>
      <p class="muted small" style="margin:6px 0 18px">با شماره موبایل مدیریتی و کد یکبارمصرف وارد شوید.</p>
      ${err ? `<div class="banner danger" style="justify-content:center">${esc(err)}</div>` : ''}
      <div class="stack" style="gap:10px">
        <input class="inp" id="lgPhone" inputmode="numeric" dir="ltr" placeholder="09xxxxxxxxx" style="text-align:center">
        <button class="btn primary block" id="lgSend">${icon('send', 'sm')} ارسال کد تایید</button>
        <div id="lgStep2" class="stack hidden" style="gap:10px">
          <input class="inp" id="lgCode" inputmode="numeric" dir="ltr" placeholder="کد ۶ رقمی" style="text-align:center;letter-spacing:.3em">
          <input class="inp hidden" id="lgPin" type="password" dir="ltr" placeholder="رمز دومرحله‌ای" style="text-align:center">
          <button class="btn primary block" id="lgVerify">${icon('lock', 'sm')} تایید و ورود</button>
        </div>
        <a href="/frontend/" class="small">بازگشت به اپلیکیشن کاربری</a>
      </div></div>`);
    const phone = () => document.getElementById('lgPhone').value.trim().replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
    document.getElementById('lgSend').onclick = async (e) => {
      e.target.disabled = true;
      try {
        const r = await API.sendOtp(phone());
        document.getElementById('lgStep2').classList.remove('hidden');
        if (r.dev_code) document.getElementById('lgCode').value = r.dev_code;
        document.getElementById('lgCode').focus();
        toast('کد تایید ارسال شد', 'info');
      } catch (er) { toast(er.message, 'err'); }
      e.target.disabled = false;
    };
    document.getElementById('lgVerify').onclick = async (e) => {
      e.target.disabled = true;
      try {
        const pinEl = document.getElementById('lgPin');
        const r = await API.verifyOtp(phone(), document.getElementById('lgCode').value.trim(), null, pinEl.value.trim() || null);
        if (r.requires_tfa) { pinEl.classList.remove('hidden'); pinEl.focus(); toast(r.message || 'رمز دومرحله‌ای را وارد کنید', 'info'); }
        else if (r.token) {
          const perms = (r.user && r.user.permissions) || [];
          if (r.user && !r.user.is_admin && !perms.length) { toast('این حساب دسترسی مدیریتی ندارد', 'err'); }
          setToken(r.token);
          location.reload();
        }
      } catch (er) { toast(er.message, 'err'); }
      e.target.disabled = false;
    };
  }
  function renderDenied() {
    setView(`<div class="card login-box"><div class="logo" style="background:var(--danger)">!</div><h2 style="font-size:1.1rem">عدم دسترسی مدیریتی</h2>
      <p class="muted mt">حساب شما نقش مدیریتی ندارد.</p><div class="btn-row mt" style="justify-content:center"><a class="btn" href="/frontend/">بازگشت به اپ</a><button class="btn" id="sw">ورود با حساب دیگر</button></div></div>`);
    document.getElementById('sw').onclick = () => { clearToken(); location.reload(); };
  }
  function renderNoPerms() {
    setView(`<div class="card login-box"><div class="logo">${icon('lock')}</div><h2 style="font-size:1.1rem">هیچ بخشی برای نقش شما فعال نیست</h2><p class="muted mt">نقش «${esc(roleName(S.role))}» هنوز مجوزی ندارد. با مدیر کل تماس بگیرید.</p></div>`);
  }

  /* ═════════ Command palette ═════════ */
  let palItems = [], palSel = 0;
  function paletteSource(q) {
    const items = allowed().map(s => ({ g: 'بخش‌ها', ic: s.icon, label: s.label, hint: s.sub, run: () => go(s.id) }));
    items.push({ g: 'عملیات', ic: 'refresh', label: 'بروزرسانی بخش فعلی', run: () => go(S.sec, true) });
    items.push({ g: 'عملیات', ic: 'moon', label: 'تغییر تم روشن / تیره', run: toggleTheme });
    items.push({ g: 'عملیات', ic: 'sidebar', label: 'جمع / باز کردن منو', run: () => document.getElementById('btnCollapse').click() });
    if (can('roles.manage')) items.push({ g: 'عملیات', ic: 'plus', label: 'ایجاد نقش سفارشی جدید', run: () => { go('roles'); setTimeout(() => openRoleEditor(null), 400); } });
    if (can('admins.manage')) items.push({ g: 'عملیات', ic: 'shield', label: 'اعطای نقش مدیریتی به کاربر', run: () => assignAdminDialog() });
    if (can('notifications.send')) items.push({ g: 'عملیات', ic: 'bell', label: 'ارسال اعلان همگانی', run: () => go('broadcast') });
    if (can('finance.export')) items.push({ g: 'عملیات', ic: 'download', label: 'خروجی CSV تراکنش‌ها', run: () => exportCsv('transactions') });
    items.push({ g: 'عملیات', ic: 'logout', label: 'خروج از حساب', run: logout });
    const t = q.trim().toLowerCase();
    let out = t ? items.filter(i => (i.label + ' ' + (i.hint || '')).toLowerCase().includes(t)) : items;
    const nSec = out.filter(i => i.g === 'بخش‌ها').length;
    if (t && can('users.view')) out.splice(nSec, 0, { g: 'جستجو', ic: 'search', label: `جستجوی کاربر: «${q.trim()}»`, run: () => { F('users').q = q.trim(); S.f.users.page = 1; go('users', true); } });
    if (t && /^#?\d+$/.test(t) && can('users.view')) out.unshift({ g: 'جستجو', ic: 'user', label: `باز کردن پروفایل کاربر #${t.replace('#', '')}`, run: () => openUser(t.replace('#', '')) });
    return out;
  }
  function openPalette(q = '') {
    if (!S.me) return;
    const p = document.getElementById('palette'), inp = document.getElementById('palInp');
    p.classList.add('on'); p.setAttribute('aria-hidden', 'false');
    UI.pushLayer('palette', closePalette);
    inp.value = q;
    renderPalette();
    inp.oninput = renderPalette;
    inp.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { palSel = Math.min(palItems.length - 1, palSel + 1); paintSel(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { palSel = Math.max(0, palSel - 1); paintSel(); e.preventDefault(); }
      else if (e.key === 'Enter') { e.preventDefault(); const it = palItems[palSel]; if (it) { closePalette(); it.run(); } }
    };
    setTimeout(() => inp.focus(), 30);
  }
  function closePalette() {
    const p = document.getElementById('palette');
    p.classList.remove('on'); p.setAttribute('aria-hidden', 'true');
    UI.popLayer('palette');
  }
  function renderPalette() {
    palItems = paletteSource(document.getElementById('palInp').value);
    palSel = 0;
    let g = '', html = '';
    palItems.forEach((it, i) => {
      if (it.g !== g) { g = it.g; html += `<div class="pal-group">${esc(g)}</div>`; }
      html += `<div class="pal-item" data-i="${i}">${icon(it.ic, 'sm')}<span class="lbl">${esc(it.label)}</span>${it.hint ? `<span class="small muted only-desk">${esc(it.hint)}</span>` : ''}</div>`;
    });
    const list = document.getElementById('palList');
    list.innerHTML = html || `<div class="empty">نتیجه‌ای یافت نشد</div>`;
    list.querySelectorAll('.pal-item').forEach(el => {
      el.onclick = () => { const it = palItems[+el.dataset.i]; closePalette(); it.run(); };
      el.onmousemove = () => { palSel = +el.dataset.i; paintSel(); };
    });
    paintSel();
  }
  function paintSel() {
    document.querySelectorAll('#palList .pal-item').forEach(el => el.classList.toggle('sel', +el.dataset.i === palSel));
    const s = document.querySelector('#palList .pal-item.sel');
    if (s) s.scrollIntoView({ block: 'nearest' });
  }

  /* ═════════ 1. Dashboard ═════════ */
  RENDER.dashboard = async () => {
    const f = F('dashboard', { range: '30d' });
    const d = await AdminAPI.dashboard(f.range);
    S.stats = d.stats; updateBadges();
    const s = d.stats, fin = d.can && d.can.finance;
    const kpi = (o) => `<div class="kpi ${o.go && allowed().some(x => x.id === o.go) ? 'click' : ''}" style="--k:${o.k}" ${o.go ? `data-go="${o.go}"` : ''}>
      <div class="kpi-top"><span class="kpi-ic">${icon(o.ic, 'sm')}</span>${esc(o.l)}</div>
      <div class="kpi-v">${o.v}</div><div class="kpi-s">${o.s}</div></div>`;
    const k = [
      { l: 'کل کاربران', v: num(s.users_total), s: `+${num(s.users_new_period)} در این بازه · VIP: ${num(s.users_vip)}`, ic: 'users', k: C.violet, go: 'users' },
      { l: 'آگهی‌های فعال', v: num(s.active_ads), s: `${num(s.pending_ads)} منتظر بررسی · ${num(s.completed_ads)} تکمیل`, ic: 'megaphone', k: C.blue, go: 'ads' },
      { l: 'تسک‌های انجام‌شده', v: num(s.tasks_done), s: `${num(s.tasks_waiting)} منتظر بررسی از ${num(s.tasks_total)}`, ic: 'checkSq', k: C.green, go: 'tasks' },
      { l: 'صف پشتیبانی', v: num(s.open_tickets), s: `${num(s.open_disputes)} اختلاف · ${num(s.pending_reports)} گزارش تخلف`, ic: 'ticket', k: C.amber, go: 'tickets' },
    ];
    if (fin) k.push(
      { l: 'درآمد خالص پلتفرم', v: short(s.platform_net_revenue) + '<small>تومان</small>', s: `شارژ این بازه: ${short(s.charges_period)} ت · امروز: ${short(s.charges_today)} ت`, ic: 'chart', k: C.cyan, go: 'finance' },
      { l: 'موجودی کیف‌پول‌ها', v: short(s.total_user_balances) + '<small>تومان</small>', s: `قفل در آگهی‌ها: ${short(s.total_locked_escrow)} ت`, ic: 'wallet', k: C.violet, go: 'finance' },
      { l: 'برداشت‌های در انتظار', v: num(s.pending_withdrawals), s: `مبلغ: ${toman(s.pending_withdraw_amt)}`, ic: 'bank', k: C.rose, go: 'withdrawals' },
    );
    k.push({ l: 'کاربران مسدود', v: num(s.users_blocked), s: `فعال: ${num(s.users_active)}`, ic: 'lock', k: C.rose, go: 'users' });

    const series = d.chart_series || [];
    const rangeTabs = tabs([['7d', '۷ روز'], ['30d', '۳۰ روز'], ['90d', '۹۰ روز']], f.range, 'range');
    const pendingAds = d.can && d.can.ads ? `<div class="card"><div class="card-h"><div class="card-t">${icon('megaphone')}آگهی‌های منتظر بررسی</div><button class="btn sm ghost" data-go="ads">مشاهده همه</button></div>
      ${(d.recent_pending_ads || []).length ? `<div class="list">${d.recent_pending_ads.map(a => `<div class="li"><div class="avatar" style="border-radius:10px">${initial(CAT_FA[a.category] || a.category)}</div>
        <div class="grow"><b>${esc(a.title)}</b><small>${esc(a.owner_name || '')} · ${toman(a.reward_amount)} × ${num(a.need)} · ${ago(a.created_at)}</small></div>
        ${d.can.ads_review ? `<button class="btn sm success" data-approve="${a.id}">${icon('check', 'sm')}</button><button class="btn sm danger" data-reject="${a.id}">${icon('x', 'sm')}</button>` : ''}</div>`).join('')}</div>`
        : `<div class="empty">${icon('ok')}<div>همه آگهی‌ها بررسی شده‌اند</div></div>`}</div>` : '';
    const audit = d.can && d.can.audit ? `<div class="card"><div class="card-h"><div class="card-t">${icon('scroll')}آخرین فعالیت مدیران</div><button class="btn sm ghost" data-go="audit">لاگ کامل</button></div>
      ${(d.recent_audit || []).length ? `<div class="list">${d.recent_audit.map(l => `<div class="li"><div class="avatar">${initial(l.actor_name || 'س')}</div><div class="grow"><b class="ltr mono">${esc(l.action)}</b><small>${esc(l.actor_name || 'سیستم')} · ${esc(l.target_type)} ${l.target_id ? '#' + esc(l.target_id) : ''} · ${ago(l.created_at)}</small></div></div>`).join('')}</div>`
        : `<div class="empty">هنوز لاگی ثبت نشده است</div>`}</div>` : '';

    const side = fin ? 'fin' : (pendingAds ? 'ads' : '');
    const v = setView(`
      <div class="kpis">${k.map(kpi).join('')}</div>
      <div class="grid ${side ? 'g-main' : ''}">
        <div class="card"><div class="card-h"><div class="card-t">${icon('chart')}روند فعالیت</div>${rangeTabs}</div>
          ${UI.lineChart(series, [{ key: 'new_users', label: 'کاربر جدید', color: C.violet }, { key: 'tasks_done', label: 'تسک انجام‌شده', color: C.cyan }, { key: 'new_ads', label: 'آگهی جدید', color: C.amber }])}</div>
        ${fin ? `<div class="card"><div class="card-h"><div class="card-t">${icon('bank')}منابع درآمد</div></div>
          ${UI.donut([{ label: 'کارمزد ثبت آگهی', value: s.rev_ad_fees, color: C.violet }, { label: 'ارتقا و سنجاق', value: s.rev_promotions, color: C.blue }, { label: 'کمیسیون تسک', value: s.rev_commissions, color: C.cyan }, { label: 'اشتراک VIP', value: s.rev_vip, color: C.amber }], { center: short(s.platform_net_revenue), sub: 'تومان' })}</div>`
          : (side ? pendingAds : '')}
      </div>
      ${fin ? `<div class="card mt"><div class="card-h"><div class="card-t">${icon('wallet')}واریزی‌های روزانه (شارژ کیف‌پول)</div></div>${UI.barChart(series, 'deposits', { money: true, label: 'واریزی روزانه' })}</div>` : ''}
      <div class="grid g-2 mt">${fin ? pendingAds : ''}${audit}</div>`);
    on(v, '[data-go]', (el) => allowed().some(x => x.id === el.dataset.go) && go(el.dataset.go));
    on(v, '[data-range]', (el) => { f.range = el.dataset.range; reload(); });
    on(v, '[data-approve]', (el) => reviewAd(el.dataset.approve, 'approved'));
    on(v, '[data-reject]', (el) => reviewAd(el.dataset.reject, 'rejected'));
  };

  /* ═════════ 2. Ads ═════════ */
  RENDER.ads = async () => {
    const f = F('ads', { status: 'pending', q: '', category: 'all', page: 1 });
    const res = await AdminAPI.ads({ status: f.status, q: f.q, category: f.category, page: f.page });
    const c = res.can || {};
    const cols = [
      { label: 'آگهی', render: a => `<div style="min-width:180px"><b>${esc(a.title)}</b><div class="small muted">#${num(a.id)} · ${esc(CAT_FA[a.category] || a.category)} ${+a.is_pinned ? '<span class="badge violet">سنجاق</span>' : ''} ${+a.is_urgent ? '<span class="badge red">فوری</span>' : ''}</div></div>` },
      { label: 'آگهی‌دهنده', render: a => userCell(a.owner_name, a.owner_phone) },
      { label: 'پاداش', render: a => `${a.reward_type === 'swap' ? '<span class="badge blue">تبادل</span>' : toman(a.reward_amount)}` },
      { label: 'پیشرفت', render: a => `${num(a.done)} / ${num(a.need)}` },
      { label: 'وضعیت', render: a => badge(a.status) },
      { label: 'ثبت', render: a => `<span class="small">${ago(a.created_at)}</span>` },
      { label: 'عملیات', full: true, render: a => `<div class="btn-row">
        ${c.review && ['pending', 'revision', 'paused'].includes(a.status) ? `<button class="btn sm success" data-ok="${a.id}">${icon('check', 'sm')} تایید</button>` : ''}
        ${c.review && ['pending', 'revision', 'approved', 'paused'].includes(a.status) ? `<button class="btn sm" data-more="${a.id}">بررسی…</button>` : ''}
        ${c.pin ? `<button class="btn sm ghost" data-pin="${a.id}" title="سنجاق/فوری">${icon('pin', 'sm')}</button>` : ''}
        ${c.edit ? `<button class="btn sm ghost" data-edit="${a.id}" title="ویرایش">${icon('edit', 'sm')}</button>` : ''}
        ${c.delete ? `<button class="btn sm ghost" data-del="${a.id}" title="حذف" style="color:var(--danger)">${icon('trash', 'sm')}</button>` : ''}</div>` },
    ];
    const v = setView(`<div class="card">
      <div class="toolbar">${tabs([['pending', 'منتظر بررسی'], ['approved', 'فعال'], ['revision', 'نیازمند اصلاح'], ['paused', 'متوقف'], ['rejected', 'ردشده'], ['completed', 'تکمیل'], ['all', 'همه']], f.status)}</div>
      <div class="toolbar">${searchBox(f.q, 'عنوان آگهی، نام آگهی‌دهنده یا شناسه…')}${select('category', [['all', 'همه دسته‌ها'], ...Object.entries(CAT_FA)], f.category)}</div>
      ${table(cols, res.data, { onRow: true, empty: 'آگهی‌ای با این فیلتر یافت نشد' })}${pager(res, pageFn(f))}</div>`);
    bindFilters(v, f);
    const byId = (id) => res.data.find(a => String(a.id) === String(id));
    bindRows(v, (id) => showAd(byId(id), c));
    on(v, '[data-ok]', el => reviewAd(el.dataset.ok, 'approved'));
    on(v, '[data-more]', el => reviewAdDialog(byId(el.dataset.more)));
    on(v, '[data-pin]', el => pinAdDialog(byId(el.dataset.pin)));
    on(v, '[data-edit]', el => editAdDialog(byId(el.dataset.edit)));
    on(v, '[data-del]', el => deleteAd(byId(el.dataset.del)));
  };
  async function reviewAd(id, decision) {
    if (decision === 'rejected' || decision === 'revision') {
      const r = await confirmDialog({ title: decision === 'rejected' ? 'رد آگهی' : 'درخواست اصلاح', text: decision === 'rejected' ? 'آگهی رد و بودجه و کارمزد به آگهی‌دهنده بازگردانده می‌شود.' : 'آگهی برای اصلاح به آگهی‌دهنده بازگردانده می‌شود.', danger: decision === 'rejected', okLabel: 'ثبت', reasonLabel: 'توضیح برای آگهی‌دهنده', reasonRequired: true });
      if (!r) return;
      return act(() => AdminAPI.reviewAd(id, { decision, admin_note: r.reason }), 'تصمیم ثبت شد');
    }
    return act(() => AdminAPI.reviewAd(id, { decision }), decision === 'approved' ? 'آگهی تایید و منتشر شد' : 'ثبت شد');
  }
  async function reviewAdDialog(a) {
    const vals = await formDialog({ title: 'بررسی آگهی «' + a.title + '»', icon: 'megaphone', okLabel: 'ثبت تصمیم', fields: [
      { name: 'decision', label: 'تصمیم', type: 'select', value: 'approved', options: [['approved', 'تایید و انتشار'], ['revision', 'نیازمند اصلاح'], ['paused', 'توقف موقت'], ['rejected', 'رد و استرداد بودجه']] },
      { name: 'admin_note', label: 'توضیح (برای رد/اصلاح الزامی)', type: 'textarea' }] });
    if (!vals) return;
    if (['rejected', 'revision'].includes(vals.decision) && vals.admin_note.length < 3) return toast('برای رد یا اصلاح، توضیح الزامی است', 'err');
    if (vals.decision === 'rejected') {
      const ok = await confirmDialog({ title: 'تایید رد آگهی', text: 'بودجه قفل‌شده و کارمزدها به کیف‌پول آگهی‌دهنده بازمی‌گردد. ادامه می‌دهید؟', danger: true, okLabel: 'رد آگهی' });
      if (!ok) return;
    }
    act(() => AdminAPI.reviewAd(a.id, vals), 'تصمیم ثبت شد');
  }
  async function pinAdDialog(a) {
    const vals = await formDialog({ title: 'سنجاق و فوری‌سازی', icon: 'pin', fields: [
      { name: 'pinned', label: 'سنجاق در بالای فهرست', type: 'switch', value: +a.is_pinned, switchLabel: 'فعال' },
      { name: 'urgent', label: 'نشان فوری', type: 'switch', value: +a.is_urgent, switchLabel: 'فعال' },
      { name: 'days', label: 'مدت (روز)', type: 'number', value: 7, min: 1, max: 90 }] });
    if (vals) act(() => AdminAPI.pinAd(a.id, { pinned: vals.pinned, urgent: vals.urgent, days: +vals.days || 7 }), 'ذخیره شد');
  }
  async function editAdDialog(a) {
    const vals = await formDialog({ title: 'ویرایش آگهی #' + num(a.id), wide: true, fields: [
      { name: 'title', label: 'عنوان', value: a.title, required: true },
      { name: 'link', label: 'لینک', value: a.link || '', dir: 'ltr' },
      { name: 'description', label: 'توضیحات', type: 'textarea', rows: 5, value: a.description || '' },
      { name: 'admin_note', label: 'یادداشت مدیریت (برای آگهی‌دهنده)', type: 'textarea', value: a.admin_note || '' },
      { name: 'reason', label: 'دلیل ویرایش (در لاگ ممیزی)', value: '' }] });
    if (vals) act(() => AdminAPI.editAd(a.id, vals), 'آگهی بروزرسانی شد');
  }
  async function deleteAd(a) {
    const r = await confirmDialog({ title: 'حذف آگهی', text: `آگهی «${a.title}» حذف می‌شود (اگر سابقه تسک یا تراکنش داشته باشد، فقط لغو می‌شود). این عمل قابل بازگشت نیست.`, danger: true, okLabel: 'حذف', reasonLabel: 'دلیل حذف', reasonRequired: true });
    if (r) act(() => AdminAPI.deleteAd(a.id, r.reason), 'انجام شد');
  }
  function showAd(a, c) {
    let steps = [];
    try { steps = JSON.parse(a.steps_json || '[]') || []; } catch (e) { steps = []; }
    modal({ title: a.title, icon: 'megaphone', wide: true, body: `
      <div class="btn-row" style="margin-bottom:12px">${badge(a.status)}<span class="badge">${esc(CAT_FA[a.category] || a.category)}</span><span class="badge blue">روش تایید: ${esc(a.verify_method)}</span></div>
      <dl class="kv"><dt>آگهی‌دهنده</dt><dd>${esc(a.owner_name)} <span class="ltr mono">${esc(a.owner_phone)}</span></dd>
      <dt>پاداش</dt><dd>${toman(a.reward_amount)} × ${num(a.need)} (انجام: ${num(a.done)})</dd>
      <dt>بودجه قفل</dt><dd>${toman(a.budget_locked)}</dd><dt>کارمزد/ارتقا</dt><dd>${toman(a.fee_paid)} / ${toman(a.promote_paid)}</dd>
      <dt>لینک</dt><dd>${a.link ? `<a class="ltr" href="${esc(a.link)}" target="_blank" rel="noopener noreferrer">${esc(a.link)}</a>` : '—'}</dd>
      <dt>ثبت</dt><dd>${dateTime(a.created_at)}</dd>${a.admin_note ? `<dt>یادداشت مدیریت</dt><dd>${esc(a.admin_note)}</dd>` : ''}</dl>
      ${a.description ? `<p class="mt" style="white-space:pre-wrap">${esc(a.description)}</p>` : ''}
      ${steps.length ? `<ol class="mt" style="padding-inline-start:18px">${steps.map(s => `<li>${esc(typeof s === 'string' ? s : JSON.stringify(s))}</li>`).join('')}</ol>` : ''}`,
      actions: [{ label: 'بستن', cls: 'ghost' }].concat(c.review && ['pending', 'revision', 'approved', 'paused'].includes(a.status) ? [{ label: 'بررسی…', cls: 'primary', handler: () => { setTimeout(() => reviewAdDialog(a), 250); return true; } }] : []),
    });
  }

  /* ═════════ 3. Tasks ═════════ */
  RENDER.tasks = async () => {
    const f = F('tasks', { status: 'all', q: '', page: 1 });
    const res = await AdminAPI.tasks({ status: f.status, q: f.q, page: f.page });
    const cols = [
      { label: 'تسک', render: t => `<b>#${num(t.id)}</b><div class="small muted">${esc(t.ad_title)}</div>` },
      { label: 'انجام‌دهنده', render: t => userCell(t.doer_name, t.doer_phone) },
      { label: 'آگهی‌دهنده', render: t => esc(t.owner_name || '') },
      { label: 'مدرک', render: t => `${t.proof_url ? `<a href="${esc(t.proof_url)}" target="_blank" rel="noopener noreferrer">مشاهده ↗</a>` : ''}${t.proof_file_url ? ` <a href="${esc(t.proof_file_url)}" target="_blank" rel="noopener noreferrer">فایل ↗</a>` : ''}${t.proof_code ? ` <span class="mono ltr">${esc(t.proof_code)}</span>` : ''}${!t.proof_url && !t.proof_file_url && !t.proof_code ? '—' : ''}` },
      { label: 'پاداش', render: t => toman(+t.reward_paid || t.reward_amount) },
      { label: 'وضعیت', render: t => badge(t.status) },
      { label: 'آخرین تغییر', render: t => `<span class="small">${ago(t.updated_at)}</span>` },
    ];
    const v = setView(`<div class="card"><div class="toolbar">${tabs([['all', 'همه'], ['progress', 'در حال انجام'], ['wait', 'منتظر بررسی'], ['done', 'انجام‌شده'], ['rejected', 'ردشده'], ['dispute', 'در اختلاف']], f.status)}</div>
      <div class="toolbar">${searchBox(f.q, 'عنوان آگهی یا نام انجام‌دهنده…')}</div>${table(cols, res.data, { empty: 'تسکی یافت نشد' })}${pager(res, pageFn(f))}</div>`);
    bindFilters(v, f);
  };

  /* ═════════ 4. Disputes ═════════ */
  RENDER.disputes = async () => {
    const f = F('disputes', { status: 'open' });
    const res = await AdminAPI.disputes({ status: f.status });
    const canR = res.can && res.can.resolve;
    const PR = { low: ['کم', ''], medium: ['متوسط', 'blue'], high: ['بالا', 'amber'], critical: ['بحرانی', 'red'] };
    const cards = (res.data || []).map(d => `<div class="card">
      <div class="card-h"><div class="card-t">${icon('scale')}پرونده #${num(d.id)} — ${esc(d.ad_title)}</div><div class="btn-row">${badge(d.status)}${d.priority ? `<span class="badge ${(PR[d.priority] || [])[1] || ''}">اولویت ${esc((PR[d.priority] || [d.priority])[0])}</span>` : ''}</div></div>
      <div class="grid g-2"><div>${userCell(d.doer_name, d.doer_phone)}<div class="small muted mt">انجام‌دهنده · اعتبار ${num(d.doer_rep)}٪</div></div>
        <div>${userCell(d.owner_name, d.owner_phone)}<div class="small muted mt">آگهی‌دهنده · اعتبار ${num(d.owner_rep)}٪</div></div></div>
      <dl class="kv mt"><dt>علت اعتراض</dt><dd>${esc(d.reason || '—')}</dd><dt>پاداش</dt><dd>${toman(d.reward_amount)}</dd>
        ${d.doer_note ? `<dt>توضیح انجام‌دهنده</dt><dd>${esc(d.doer_note)}</dd>` : ''}${d.owner_note ? `<dt>توضیح آگهی‌دهنده</dt><dd>${esc(d.owner_note)}</dd>` : ''}
        <dt>مدرک</dt><dd>${d.proof_url ? `<a href="${esc(d.proof_url)}" target="_blank" rel="noopener noreferrer">مشاهده مدرک ↗</a>` : '—'} ${d.proof_code ? `<span class="mono ltr">${esc(d.proof_code)}</span>` : ''}</dd>
        <dt>ثبت</dt><dd>${dateTime(d.created_at)}</dd>${d.winner ? `<dt>رای</dt><dd>به نفع ${d.winner === 'doer' ? 'انجام‌دهنده' : 'آگهی‌دهنده'} ${d.admin_note ? '— ' + esc(d.admin_note) : ''}</dd>` : ''}</dl>
      ${canR && d.status !== 'resolved' ? `<div class="btn-row mt"><button class="btn success" data-w="doer" data-id="${d.id}">حق با انجام‌دهنده</button><button class="btn" data-w="owner" data-id="${d.id}">حق با آگهی‌دهنده</button></div>` : ''}
    </div>`).join('');
    const v = setView(`<div class="toolbar">${tabs([['open', 'باز'], ['need_info', 'نیاز به اطلاعات'], ['resolved', 'مختومه'], ['all', 'همه']], f.status)}</div>
      <div class="stack">${cards || `<div class="card"><div class="empty">${icon('ok')}<div>پرونده‌ای در این وضعیت وجود ندارد</div></div></div>`}</div>`);
    bindFilters(v, f);
    on(v, '[data-w]', async (el) => {
      const doer = el.dataset.w === 'doer';
      const r = await confirmDialog({ title: 'صدور رای داوری', text: doer ? 'پاداش تسک از بودجه آگهی به انجام‌دهنده پرداخت می‌شود.' : 'تسک رد و اعتراض انجام‌دهنده وارد دانسته نمی‌شود.', okLabel: 'صدور رای', danger: !doer, reasonLabel: 'توضیح رای (اختیاری)' });
      if (r) act(() => AdminAPI.resolveDispute(el.dataset.id, { winner: el.dataset.w, admin_note: r.reason || '' }), 'رای صادر شد');
    });
  };

  /* ═════════ 5. Users ═════════ */
  RENDER.users = async () => {
    const f = F('users', { q: '', status: 'all', level: 'all', role: '', sort: 'new', page: 1 });
    if (can('roles.view') && !S.rolesCache) { try { S.rolesCache = (await AdminAPI.roles()).roles; } catch (e) { /* optional */ } }
    const res = await AdminAPI.users({ q: f.q, status: f.status, level: f.level, role: f.role, sort: f.sort, page: f.page });
    const cols = [
      { label: 'کاربر', render: u => userCell(u.name, u.phone, u.id) },
      { label: 'سطح / اعتبار', render: u => `<span class="badge amber">${esc(LEVEL_FA[u.level] || u.level)}</span> <span class="small">${num(u.reputation)}٪</span>` },
      { label: 'موجودی', render: u => `<b>${toman(u.balance)}</b>${+u.locked ? `<div class="small muted">قفل: ${toman(u.locked)}</div>` : ''}` },
      { label: 'وضعیت', render: u => badge(u.status) },
      { label: 'نقش', render: u => `${u.admin_role ? `<span class="badge violet">${icon('shield', 'sm')}${esc(roleName(u.admin_role))}</span>` : ''} ${+u.is_vip ? '<span class="badge amber">VIP</span>' : ''}` },
      { label: 'آخرین ورود', render: u => `<span class="small">${u.last_login_at ? ago(u.last_login_at) : '—'}</span>` },
    ];
    const v = setView(`<div class="card">
      <div class="toolbar">${searchBox(f.q, can('users.view_phone') ? 'نام، موبایل، کد دعوت یا شناسه…' : 'نام، کد دعوت، شناسه یا شماره کامل…')}
        ${select('status', [['all', 'همه وضعیت‌ها'], ['active', 'فعال'], ['blocked', 'مسدود'], ['restricted', 'محدود'], ['pending', 'در انتظار']], f.status)}
        ${select('level', [['all', 'همه سطوح'], ...Object.entries(LEVEL_FA)], f.level)}
        ${select('role', [['', 'همه کاربران'], ['admin', 'فقط مدیران'], ['vip', 'فقط VIP']], f.role)}
        ${select('sort', [['new', 'جدیدترین'], ['old', 'قدیمی‌ترین'], ['balance', 'بیشترین موجودی'], ['rep', 'بیشترین اعتبار'], ['login', 'آخرین ورود']], f.sort)}
        <span class="spacer"></span>${can('finance.export') ? `<button class="btn sm" data-exp>${icon('download', 'sm')} خروجی CSV</button>` : ''}</div>
      ${!can('users.view_phone') ? `<div class="small muted" style="margin:-4px 0 10px">${icon('lock', 'sm')} شماره‌ها به دلیل نداشتن مجوز «مشاهده کامل شماره» ماسک شده‌اند.</div>` : ''}
      ${table(cols, res.data, { onRow: true, empty: 'کاربری یافت نشد' })}${pager(res, pageFn(f))}</div>`);
    bindFilters(v, f);
    bindRows(v, openUser);
    on(v, '[data-exp]', () => exportCsv('users', { status: f.status === 'all' ? '' : f.status }));
  };

  async function openUser(id) {
    const d0 = openDrawer(`<div class="drawer-h"><div class="grow"><div class="sk" style="height:20px;width:50%"></div></div><button class="icon-btn" data-close-drawer>${icon('x')}</button></div><div class="drawer-b">${skeleton(6)}</div>`);
    let d;
    try { d = await AdminAPI.user(id); } catch (e) { d0.querySelector('.drawer-b').innerHTML = `<div class="empty">${icon('alert')}<div>${esc(e.message)}</div></div>`; return; }
    if (can('admins.manage') && can('roles.view') && !S.rolesCache) { try { S.rolesCache = (await AdminAPI.roles()).roles; } catch (e) { /* ignore */ } }
    const u = d.user, c = d.can, w = d.wallet, st = d.stats;
    const targetSuper = u.admin_role === 'super_admin';
    const locked = c.is_self || (targetSuper && !c.is_super_admin);
    const actions = [];
    if (!locked && c.edit) actions.push(`<button class="btn sm" data-ua="edit">${icon('edit', 'sm')} ویرایش</button>`);
    if (!locked && c.block) actions.push(u.status === 'active' ? `<button class="btn sm danger" data-ua="block">${icon('lock', 'sm')} مسدود / محدود</button>` : `<button class="btn sm success" data-ua="unblock">${icon('ok', 'sm')} فعال‌سازی</button>`);
    if (!locked && c.balance_adjust) actions.push(`<button class="btn sm" data-ua="adjust">${icon('wallet', 'sm')} اصلاح موجودی</button>`);
    if (!locked && c.admins_manage && S.rolesCache) actions.push(`<button class="btn sm" data-ua="role">${icon('shield', 'sm')} نقش مدیریتی</button>`);
    const T = [['ov', 'نمای کلی']];
    if (d.transactions) T.push(['tx', 'تراکنش‌ها']);
    T.push(['act', 'فعالیت']);
    if (d.sessions) T.push(['ses', 'نشست‌ها']);
    if (d.audit) T.push(['aud', 'ممیزی']);
    const panes = {
      ov: `<div class="kpis mini">
          <div class="kpi" style="--k:${C.violet}"><div class="kpi-top">موجودی</div><div class="kpi-v" style="font-size:1.1rem">${toman(w.balance)}</div></div>
          <div class="kpi" style="--k:${C.amber}"><div class="kpi-top">قفل‌شده</div><div class="kpi-v" style="font-size:1.1rem">${toman(w.locked)}</div></div>
          <div class="kpi" style="--k:${C.cyan}"><div class="kpi-top">در انتظار برداشت</div><div class="kpi-v" style="font-size:1.1rem">${toman(w.pending)}</div></div></div>
        <div class="card" style="box-shadow:none"><dl class="kv">
          <dt>شناسه</dt><dd>#${num(u.id)}</dd><dt>موبایل</dt><dd><span class="ltr mono">${esc(u.phone)}</span></dd>
          <dt>سطح / اعتبار</dt><dd>${esc(LEVEL_FA[u.level] || u.level)} · ${num(u.reputation)}٪</dd>
          <dt>VIP</dt><dd>${+u.is_vip ? `${esc(u.vip_plan || '')} تا ${date(u.vip_until)}` : 'ندارد'}</dd>
          <dt>کد دعوت</dt><dd><span class="ltr mono">${esc(u.referral_code || '—')}</span></dd><dt>دعوت‌شده‌ها</dt><dd>${num(st.referrals)}</dd>
          <dt>آگهی / تسک</dt><dd>${num(st.ads_total)} آگهی · ${num(st.tasks_done)} از ${num(st.tasks_total)} تسک · درآمد ${toman(st.earned_total)}</dd>
          <dt>تیکت‌ها</dt><dd>${num(st.tickets)}</dd><dt>رمز دومرحله‌ای</dt><dd>${+u.tfa_enabled ? 'فعال' : 'غیرفعال'}</dd>
          <dt>شبا</dt><dd><span class="ltr mono">${esc(u.sheba || '—')}</span></dd><dt>بانک / صاحب حساب</dt><dd>${esc(u.bank_name || '—')} / ${esc(u.account_owner || '—')}</dd>
          <dt>امتیاز مشکوک</dt><dd>${num(u.suspicious_score)}</dd><dt>عضویت</dt><dd>${dateTime(u.created_at)}</dd><dt>آخرین ورود</dt><dd>${dateTime(u.last_login_at)}</dd>
          ${u.admin_internal_note ? `<dt>یادداشت داخلی</dt><dd>${esc(u.admin_internal_note)}</dd>` : ''}</dl></div>`,
      tx: d.transactions ? table([
        { label: 'نوع', render: t => `<span class="badge">${esc(TX_FA[t.type] || t.type)}</span>` },
        { label: 'مبلغ', render: t => `<b style="color:${+t.amount < 0 ? 'var(--danger)' : 'var(--success)'}" class="ltr">${num(t.amount)}</b>` },
        { label: 'مانده', render: t => toman(t.balance_after) }, { label: 'وضعیت', render: t => badge(t.status) },
        { label: 'شرح', render: t => `<span class="small">${esc(t.description || '')}</span>` }, { label: 'زمان', render: t => `<span class="small">${dateTime(t.created_at)}</span>` }], d.transactions, { empty: 'تراکنشی ثبت نشده' }) : '',
      act: `<div class="card-t" style="margin-bottom:8px">${icon('checkSq', 'sm')} تسک‌ها</div>${table([{ label: 'آگهی', render: t => esc(t.ad_title) }, { label: 'وضعیت', render: t => badge(t.status) }, { label: 'پاداش', render: t => toman(t.reward_paid) }, { label: 'زمان', render: t => `<span class="small">${date(t.created_at)}</span>` }], d.tasks, { empty: 'تسکی انجام نداده' })}
        <div class="card-t mt" style="margin-bottom:8px">${icon('megaphone', 'sm')} آگهی‌ها</div>${table([{ label: 'عنوان', render: a => esc(a.title) }, { label: 'وضعیت', render: a => badge(a.status) }, { label: 'پیشرفت', render: a => `${num(a.done)}/${num(a.need)}` }, { label: 'زمان', render: a => `<span class="small">${date(a.created_at)}</span>` }], d.ads, { empty: 'آگهی ثبت نکرده' })}
        ${d.withdrawals ? `<div class="card-t mt" style="margin-bottom:8px">${icon('wallet', 'sm')} برداشت‌ها</div>${table([{ label: 'مبلغ', render: x => toman(x.amount) }, { label: 'وضعیت', render: x => badge(x.status) }, { label: 'پیگیری', render: x => `<span class="mono ltr">${esc(x.tracking_ref || '—')}</span>` }, { label: 'زمان', render: x => `<span class="small">${date(x.created_at)}</span>` }], d.withdrawals, { empty: 'درخواست برداشتی ندارد' })}` : ''}`,
      ses: d.sessions ? `<div class="btn-row" style="justify-content:space-between;margin-bottom:10px"><span class="small muted">${num(d.sessions.filter(s => s.active).length)} نشست فعال</span>${!locked && d.sessions.some(s => s.active) ? `<button class="btn sm danger" data-ua="revokeAll">${icon('logout', 'sm')} ابطال همه</button>` : ''}</div>
        <div class="list">${d.sessions.map(s => `<div class="li">${icon('device')}<div class="grow"><b>${esc(s.device_label || 'دستگاه ناشناس')}</b><small><span class="ltr mono">${esc(s.ip_address || '')}</span> · آخرین فعالیت ${ago(s.last_active_at)}</small></div>${s.active ? (!locked ? `<button class="btn sm ghost" data-rev="${s.id}" style="color:var(--danger)">ابطال</button>` : '<span class="badge green">فعال</span>') : '<span class="badge">پایان‌یافته</span>'}</div>`).join('') || '<div class="empty">نشستی ثبت نشده</div>'}</div>` : '',
      aud: d.audit ? `<div class="list">${d.audit.map(l => `<div class="li"><div class="avatar">${initial(l.actor_name || 'س')}</div><div class="grow"><b class="ltr mono">${esc(l.action)}</b><small>${esc(l.actor_name || 'سیستم')} · ${dateTime(l.created_at)}${l.reason ? ' · ' + esc(l.reason) : ''}</small></div></div>`).join('') || '<div class="empty">رویدادی ثبت نشده</div>'}</div>` : '',
    };
    const dr = openDrawer(`<div class="drawer-h"><div class="avatar lg">${initial(u.name)}</div><div class="grow"><b style="font-size:1.05rem">${esc(u.name || 'کاربر')}</b>
        <div class="btn-row" style="gap:6px;margin-top:4px">${badge(u.status)}${u.admin_role ? `<span class="badge violet">${esc(roleName(u.admin_role))}</span>` : ''}${+u.is_vip ? '<span class="badge amber">VIP</span>' : ''}<span class="small muted ltr mono">${esc(u.phone)}</span></div></div>
        <button class="icon-btn" data-close-drawer aria-label="بستن">${icon('x')}</button></div>
      <div class="drawer-b">${actions.length ? `<div class="btn-row">${actions.join('')}</div>` : (locked ? `<div class="small muted">${icon('lock', 'sm')} ${c.is_self ? 'ویرایش حساب خودتان از این بخش مجاز نیست.' : 'فقط مدیر کل می‌تواند این حساب را ویرایش کند.'}</div>` : '')}
        ${tabs(T, 'ov', 'pane')}${T.map(([k], i) => `<div data-panel="${k}" class="${i ? 'hidden' : ''}">${panes[k]}</div>`).join('')}</div>`);
    on(dr, '[data-pane]', (el) => {
      dr.querySelectorAll('[data-pane]').forEach(b => b.classList.toggle('active', b === el));
      dr.querySelectorAll('[data-panel]').forEach(p => p.classList.toggle('hidden', p.dataset.panel !== el.dataset.pane));
    });
    const again = (msg) => () => { toast(msg); openUser(id); if (S.sec === 'users') reload(); };
    const run2 = async (fn, msg) => { try { await fn(); again(msg)(); } catch (e) { toast(e.message, 'err'); } };
    on(dr, '[data-ua]', async (el) => {
      const a = el.dataset.ua;
      if (a === 'edit') {
        const vals = await formDialog({ title: 'ویرایش کاربر', fields: [
          { name: 'level', label: 'سطح', type: 'select', value: u.level, options: Object.entries(LEVEL_FA) },
          { name: 'reputation', label: 'اعتبار (۰ تا ۱۰۰)', type: 'number', value: u.reputation, min: 0, max: 100 },
          { name: 'admin_internal_note', label: 'یادداشت داخلی', type: 'textarea', value: u.admin_internal_note || '' },
          { name: 'reason', label: 'دلیل تغییر', value: '' }] });
        if (vals) run2(() => AdminAPI.patchUser(id, vals), 'اطلاعات کاربر ذخیره شد');
      } else if (a === 'block') {
        const vals = await formDialog({ title: 'مسدود / محدودسازی کاربر', icon: 'lock', danger: true, okLabel: 'اعمال', intro: 'با مسدودسازی، تمام نشست‌های فعال کاربر باطل می‌شود.', fields: [
          { name: 'status', label: 'وضعیت جدید', type: 'select', value: 'blocked', options: [['blocked', 'مسدود کامل'], ['restricted', 'محدود']] },
          { name: 'reason', label: 'دلیل (در لاگ ممیزی ثبت می‌شود)', type: 'textarea', required: true }] });
        if (vals) run2(() => AdminAPI.patchUser(id, vals), 'وضعیت کاربر تغییر کرد');
      } else if (a === 'unblock') {
        const r = await confirmDialog({ title: 'فعال‌سازی حساب', text: 'حساب کاربر دوباره فعال می‌شود.', okLabel: 'فعال‌سازی' });
        if (r) run2(() => AdminAPI.patchUser(id, { status: 'active', reason: 'فعال‌سازی مجدد توسط مدیر' }), 'حساب فعال شد');
      } else if (a === 'adjust') {
        const vals = await formDialog({ title: 'تراکنش اصلاحی کیف‌پول', icon: 'wallet', okLabel: 'ثبت تراکنش', intro: `موجودی فعلی: <b>${toman(w.balance)}</b>. مبلغ منفی برای کسر.`, fields: [
          { name: 'adjust_balance', label: 'مبلغ (تومان)', type: 'number', required: true, dir: 'ltr' },
          { name: 'reason', label: 'دلیل مستند', type: 'textarea', required: true }] });
        if (!vals) return;
        const amt = parseInt(vals.adjust_balance, 10);
        if (!amt) return toast('مبلغ معتبر وارد کنید', 'err');
        const ok = await confirmDialog({ title: 'تایید تراکنش اصلاحی', text: `${amt > 0 ? 'افزایش' : 'کاهش'} موجودی به مبلغ ${toman(Math.abs(amt))}. این تراکنش در دفترکل و لاگ ممیزی ثبت می‌شود.`, danger: amt < 0, okLabel: 'ثبت' });
        if (ok) run2(() => AdminAPI.patchUser(id, { adjust_balance: amt, reason: vals.reason }), 'تراکنش اصلاحی ثبت شد');
      } else if (a === 'role') {
        const opts = [['none', '— بدون نقش مدیریتی —'], ...S.rolesCache.filter(r => isSuper() || r.slug !== 'super_admin').map(r => [r.slug, r.title])];
        const vals = await formDialog({ title: 'نقش مدیریتی', icon: 'shield', fields: [
          { name: 'role', label: 'نقش', type: 'select', value: u.admin_role || 'none', options: opts },
          { name: 'reason', label: 'دلیل', value: '' }] });
        if (!vals) return;
        if (vals.role === 'none') run2(() => AdminAPI.revokeAdmin(id, vals.reason), 'دسترسی مدیریتی لغو شد');
        else run2(() => AdminAPI.assignAdmin({ user_id: +id, role: vals.role, reason: vals.reason }), 'نقش اعطا شد');
      } else if (a === 'revokeAll') {
        const ok = await confirmDialog({ title: 'ابطال همه نشست‌ها', text: 'کاربر از همه دستگاه‌ها خارج می‌شود.', danger: true, okLabel: 'ابطال' });
        if (ok) run2(() => AdminAPI.revokeSessions(id, { all: true }), 'همه نشست‌ها باطل شد');
      }
    });
    on(dr, '[data-rev]', async (el) => {
      const ok = await confirmDialog({ title: 'ابطال نشست', text: 'این دستگاه از حساب کاربر خارج می‌شود.', danger: true, okLabel: 'ابطال' });
      if (ok) run2(() => AdminAPI.revokeSessions(id, { session_id: +el.dataset.rev }), 'نشست باطل شد');
    });
  }

  /* ═════════ 6. Withdrawals ═════════ */
  RENDER.withdrawals = async () => {
    const f = F('withdrawals', { status: 'wait', q: '', page: 1 });
    const res = await AdminAPI.withdrawals({ status: f.status, q: f.q, page: f.page });
    const c = res.can || {};
    const cols = [
      { label: 'کاربر', render: w => userCell(w.user_name, w.user_phone, w.user_id) },
      { label: 'مبلغ', render: w => `<b>${toman(w.amount)}</b>${+w.fee_amount ? `<div class="small muted">خالص: ${toman(w.net_amount)}</div>` : ''}` },
      { label: 'شبا', render: w => `<span class="mono ltr">${esc(w.sheba)}</span><div class="small muted">${esc(w.bank_name || '')} · ${esc(w.owner_name || '')}</div>` },
      { label: 'وضعیت', render: w => badge(w.status) + (w.tracking_ref ? `<div class="small mono ltr">${esc(w.tracking_ref)}</div>` : '') },
      { label: 'ثبت', render: w => `<span class="small">${dateTime(w.created_at)}</span>` },
      { label: 'عملیات', full: true, render: w => c.resolve && w.status === 'wait' ? `<div class="btn-row"><button class="btn sm success" data-pay="${w.id}">${icon('check', 'sm')} پرداخت شد</button><button class="btn sm danger" data-rej="${w.id}">رد</button></div>` : '' },
    ];
    const v = setView(`<div class="kpis"><div class="kpi" style="--k:${C.amber}"><div class="kpi-top"><span class="kpi-ic">${icon('wallet', 'sm')}</span>در صف پرداخت</div><div class="kpi-v">${num(res.summary.wait_count)}</div><div class="kpi-s">${toman(res.summary.wait_amount)}</div></div></div>
      <div class="card"><div class="toolbar">${tabs([['wait', 'در انتظار'], ['paid', 'پرداخت‌شده'], ['rejected', 'ردشده'], ['all', 'همه']], f.status)}</div>
      <div class="toolbar">${searchBox(f.q, 'نام، شبا یا کد پیگیری…')}<span class="spacer"></span>${c.export ? `<button class="btn sm" data-exp>${icon('download', 'sm')} خروجی CSV</button>` : ''}</div>
      ${table(cols, res.data, { empty: 'درخواستی در این وضعیت نیست' })}${pager(res, pageFn(f))}</div>`);
    bindFilters(v, f);
    on(v, '[data-exp]', () => exportCsv('withdrawals', { status: f.status === 'all' ? '' : f.status }));
    on(v, '[data-pay]', async (el) => {
      const w = res.data.find(x => String(x.id) === el.dataset.pay);
      const vals = await formDialog({ title: 'ثبت پرداخت برداشت', icon: 'bank', okLabel: 'ثبت پرداخت', intro: `واریز ${toman(w.amount)} به شبای <span class="ltr mono">${esc(w.sheba)}</span>`, fields: [
        { name: 'tracking_ref', label: 'کد پیگیری پایا / ساتنا', dir: 'ltr', required: true }, { name: 'admin_note', label: 'یادداشت', value: '' }] });
      if (vals) act(() => AdminAPI.resolveW(w.id, Object.assign({ decision: 'paid' }, vals)), 'پرداخت ثبت شد');
    });
    on(v, '[data-rej]', async (el) => {
      const r = await confirmDialog({ title: 'رد درخواست برداشت', text: 'مبلغ به کیف‌پول کاربر بازگردانده می‌شود.', danger: true, okLabel: 'رد درخواست', reasonLabel: 'علت رد (برای کاربر)', reasonRequired: true });
      if (r) act(() => AdminAPI.resolveW(el.dataset.rej, { decision: 'rejected', admin_note: r.reason }), 'درخواست رد شد');
    });
  };

  /* ═════════ 7. Finance ═════════ */
  RENDER.finance = async () => {
    const f = F('finance', { type: 'all', status: 'all', q: '', page: 1 });
    const res = await AdminAPI.finance({ type: f.type, status: f.status, q: f.q, page: f.page });
    const s = res.summary || {};
    const kp = (l, v, ic, k) => `<div class="kpi" style="--k:${k}"><div class="kpi-top"><span class="kpi-ic">${icon(ic, 'sm')}</span>${l}</div><div class="kpi-v">${short(v)}<small>تومان</small></div><div class="kpi-s">${toman(v)}</div></div>`;
    const cols = [
      { label: '#', render: t => `<span class="small muted">${num(t.id)}</span>` },
      { label: 'کاربر', render: t => userCell(t.user_name, t.user_phone) },
      { label: 'نوع', render: t => `<span class="badge">${esc(TX_FA[t.type] || t.type)}</span>` },
      { label: 'مبلغ', render: t => `<b class="ltr" style="color:${+t.amount < 0 || ['withdraw', 'lock', 'fee', 'vip_purchase'].includes(t.type) ? 'var(--danger)' : 'var(--success)'}">${num(t.amount)}</b>` },
      { label: 'مانده', render: t => toman(t.balance_after) },
      { label: 'وضعیت', render: t => badge(t.status) },
      { label: 'شرح', render: t => `<span class="small">${esc(t.description || '')}</span>${t.ref_id ? `<div class="small mono ltr muted">${esc(t.ref_id)}</div>` : ''}` },
      { label: 'زمان', render: t => `<span class="small">${dateTime(t.created_at)}</span>` },
    ];
    const exp = res.can && res.can.export;
    const v = setView(`<div class="kpis">${kp('کل واریزی‌ها', s.total_deposits, 'download', C.green)}${kp('برداشت‌های پرداخت‌شده', s.total_withdrawals, 'bank', C.blue)}${kp('در صف پرداخت', s.pending_payouts, 'wallet', C.amber)}${kp('قفل در آگهی‌ها', s.locked_escrow, 'lock', C.violet)}${kp('مجموع کیف‌پول‌ها', s.user_wallets_sum, 'users', C.cyan)}</div>
      ${exp ? `<div class="card" style="margin-bottom:16px"><div class="card-h"><div class="card-t">${icon('download')}خروجی CSV</div></div>
        <div class="toolbar" style="margin:0"><div class="field"><label>از تاریخ</label><input type="date" class="inp" id="exFrom" dir="ltr"></div><div class="field"><label>تا تاریخ</label><input type="date" class="inp" id="exTo" dir="ltr"></div>
        <div class="btn-row" style="align-self:flex-end"><button class="btn" data-ex="transactions">تراکنش‌ها</button>${can('withdrawals.view') ? '<button class="btn" data-ex="withdrawals">برداشت‌ها</button>' : ''}${can('users.view') ? '<button class="btn" data-ex="users">کاربران</button>' : ''}</div></div></div>` : ''}
      <div class="card"><div class="card-h"><div class="card-t">${icon('scroll')}دفترکل تراکنش‌ها</div></div>
      <div class="toolbar">${searchBox(f.q, 'شرح، کد مرجع یا نام کاربر…')}${select('type', [['all', 'همه انواع'], ...Object.entries(TX_FA)], f.type)}${select('status', [['all', 'همه وضعیت‌ها'], ['done', 'انجام‌شده'], ['pending', 'در انتظار'], ['failed', 'ناموفق'], ['reversed', 'برگشتی']], f.status)}</div>
      ${table(cols, res.data, { empty: 'تراکنشی یافت نشد' })}${pager(res, pageFn(f))}</div>`);
    bindFilters(v, f);
    on(v, '[data-ex]', (el) => exportCsv(el.dataset.ex, { from: v.querySelector('#exFrom').value, to: v.querySelector('#exTo').value }));
  };
  async function exportCsv(type, p = {}) {
    toast('در حال آماده‌سازی خروجی…', 'info', 2000);
    try { await AdminAPI.exportCsv(type, p); toast('فایل CSV دانلود شد'); } catch (e) { toast(e.message, 'err'); }
  }

  /* ═════════ 8. VIP ═════════ */
  RENDER.vip = async () => {
    const res = await AdminAPI.vipPlans();
    const m = res.can_manage;
    const v = setView(`<div class="card"><div class="card-h"><div class="card-t">${icon('crown')}طرح‌های اشتراک ویژه</div>${m ? `<button class="btn primary sm" data-new>${icon('plus', 'sm')} طرح جدید</button>` : ''}</div>
      <div class="vip-cards">${res.data.map(p => `<div class="vip-card ${+p.is_active ? '' : 'off'}" ${p.badge_color ? `style="--vc:${esc(p.badge_color)}"` : ''}>
        <div class="btn-row" style="justify-content:space-between"><b>${esc(p.title)}</b>${+p.is_active ? '<span class="badge green">فعال</span>' : '<span class="badge">غیرفعال</span>'}</div>
        <div class="small muted ltr mono" style="text-align:right">${esc(p.code)}</div>
        <div class="vip-price">${toman(p.price)}</div><div class="small muted">${num(p.duration_days)} روزه · ${num(p.active_subscribers)} مشترک فعال</div>
        <div class="btn-row mt" style="gap:6px"><span class="badge violet">${num(p.fee_discount_pct)}٪ تخفیف کارمزد</span><span class="badge blue">${num(p.commission_disc_pct)}٪ تخفیف کمیسیون</span><span class="badge">سقف روزانه ${num(p.daily_task_limit)}</span></div>
        <ul>${(p.features || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        ${m ? `<div class="btn-row"><button class="btn sm" data-ed="${esc(p.code)}">${icon('edit', 'sm')} ویرایش</button><button class="btn sm ghost" data-tg="${esc(p.code)}">${+p.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}</button><button class="btn sm ghost" data-dl="${esc(p.code)}" style="color:var(--danger)">${icon('trash', 'sm')}</button></div>` : ''}
      </div>`).join('') || '<div class="empty">طرحی تعریف نشده</div>'}</div></div>`);
    const plan = (code) => res.data.find(p => p.code === code);
    on(v, '[data-new]', () => vipDialog(null));
    on(v, '[data-ed]', (el) => vipDialog(plan(el.dataset.ed)));
    on(v, '[data-tg]', (el) => { const p = plan(el.dataset.tg); act(() => AdminAPI.updateVip(p.code, { is_active: !+p.is_active }), 'وضعیت طرح تغییر کرد'); });
    on(v, '[data-dl]', async (el) => {
      const ok = await confirmDialog({ title: 'حذف طرح VIP', text: 'طرح‌های دارای مشترک فعال یا طرح‌های پایه فقط غیرفعال می‌شوند.', danger: true, okLabel: 'حذف' });
      if (ok) act(() => AdminAPI.deleteVip(el.dataset.dl), 'انجام شد');
    });
  };
  async function vipDialog(p) {
    const vals = await formDialog({ title: p ? 'ویرایش طرح ' + p.title : 'طرح VIP جدید', icon: 'crown', wide: true, fields: [
      ...(p ? [] : [{ name: 'code', label: 'کد طرح (لاتین)', dir: 'ltr', required: true, placeholder: 'gold_plus' }]),
      { name: 'title', label: 'عنوان', value: p ? p.title : '', required: true },
      { name: 'price', label: 'قیمت (تومان)', type: 'number', value: p ? p.price : '', required: true, dir: 'ltr' },
      { name: 'duration_days', label: 'مدت (روز)', type: 'number', value: p ? p.duration_days : 30, required: true, dir: 'ltr' },
      { name: 'fee_discount_pct', label: 'تخفیف کارمزد ثبت آگهی (٪)', type: 'number', value: p ? p.fee_discount_pct : 30, min: 0, max: 100 },
      { name: 'commission_disc_pct', label: 'تخفیف کمیسیون تسک (٪)', type: 'number', value: p ? p.commission_disc_pct : 25, min: 0, max: 100 },
      { name: 'daily_task_limit', label: 'سقف تسک روزانه', type: 'number', value: p ? p.daily_task_limit : 100 },
      { name: 'sort_order', label: 'ترتیب نمایش', type: 'number', value: p ? p.sort_order : 0 },
      { name: 'badge_color', label: 'رنگ نشان (مثلاً #7c5cff)', value: p ? p.badge_color || '' : '', dir: 'ltr' },
      { name: 'features', label: 'مزایا (هر خط یک مورد)', type: 'textarea', rows: 4, value: p ? (p.features || []).join('\n') : '' },
      { name: 'is_active', label: 'وضعیت', type: 'switch', value: p ? +p.is_active : 1, switchLabel: 'فعال' }] });
    if (!vals) return;
    vals.features = vals.features.split('\n').map(x => x.trim()).filter(Boolean);
    act(() => p ? AdminAPI.updateVip(p.code, vals) : AdminAPI.createVip(vals), p ? 'طرح بروزرسانی شد' : 'طرح جدید ایجاد شد');
  }

  /* ═════════ 9. Tickets ═════════ */
  const TCAT = { finance: 'مالی', task: 'تسک', ad: 'آگهی', account: 'حساب', technical: 'فنی', other: 'سایر' };
  const TPRI = { low: ['کم', ''], normal: ['عادی', 'blue'], high: ['بالا', 'amber'], urgent: ['فوری', 'red'] };
  RENDER.tickets = async () => {
    const f = F('tickets', { status: 'open', assigned: '', q: '', page: 1 });
    const res = await AdminAPI.tickets({ status: f.status, assigned: f.assigned, q: f.q, page: f.page });
    S.ticketMeta = res;
    const list = (res.data || []).map(t => `<div class="tk-item ${String(S.ticketSel) === String(t.id) ? 'active' : ''}" data-tk="${t.id}">
      <div class="btn-row" style="justify-content:space-between;gap:6px"><b>${esc(t.subject)}</b>${badge(t.status)}</div>
      <p>${esc(t.user_name || '')} · ${esc(TCAT[t.category] || t.category)} · ${ago(t.updated_at)}</p>
      <p>${esc(t.last_msg || '')}</p>
      <div class="btn-row" style="gap:6px;margin-top:4px">${t.priority && t.priority !== 'normal' ? `<span class="badge ${TPRI[t.priority][1]}">${TPRI[t.priority][0]}</span>` : ''}${t.assigned_admin_name ? `<span class="badge violet">${icon('user', 'sm')}${esc(t.assigned_admin_name)}</span>` : '<span class="badge">بدون ارجاع</span>'}</div></div>`).join('');
    const v = setView(`<div class="tk-layout"><div class="card">
        <div class="toolbar">${tabs([['open', 'باز'], ['answered', 'پاسخ‌داده'], ['closed', 'بسته'], ['all', 'همه']], f.status)}</div>
        <div class="toolbar">${searchBox(f.q, 'موضوع، نام یا شماره تیکت…')}${select('assigned', [['', 'همه'], ['me', 'ارجاع به من'], ['unassigned', 'بدون ارجاع']], f.assigned)}</div>
        <div class="list">${list || `<div class="empty">${icon('ticket')}<div>تیکتی یافت نشد</div></div>`}</div>${pager(res, pageFn(f))}</div>
      <div class="card" id="tkPane"><div class="empty">${icon('ticket')}<div>یک تیکت را انتخاب کنید</div></div></div></div>`);
    bindFilters(v, f);
    on(v, '[data-tk]', (el) => { S.ticketSel = el.dataset.tk; v.querySelectorAll('[data-tk]').forEach(x => x.classList.toggle('active', x === el)); openTicket(el.dataset.tk); });
    if (S.ticketSel && res.data.some(t => String(t.id) === String(S.ticketSel))) openTicket(S.ticketSel);
  };
  async function openTicket(id) {
    const pane = document.getElementById('tkPane');
    if (!pane) return;
    pane.innerHTML = skeleton(3);
    if (window.innerWidth < 1100) pane.scrollIntoView({ behavior: 'smooth', block: 'start' });
    let d;
    try { d = await AdminAPI.ticket(id); } catch (e) { pane.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    const t = d.ticket, meta = S.ticketMeta || {}, c = meta.can || {};
    pane.innerHTML = `<div class="card-h"><div><div class="card-t">${icon('ticket')}#${num(t.id)} — ${esc(t.subject)}</div>
        <div class="small muted">${esc(t.user_name)} <span class="ltr mono">${esc(t.user_phone)}</span> · ${esc(TCAT[t.category] || t.category)} · ${dateTime(t.created_at)}</div></div>
        <div class="btn-row">${badge(t.status)}${c.reply ? (t.status === 'closed' ? `<button class="btn sm" data-ta="open">بازگشایی</button>` : `<button class="btn sm ghost" data-ta="close">بستن تیکت</button>`) : ''}</div></div>
      ${c.assign ? `<div class="toolbar"><div class="field" style="flex:1"><label>ارجاع به</label><select class="sel" id="tkAssign"><option value="">— بدون ارجاع —</option>${(meta.assignees || []).map(a => `<option value="${a.id}" ${String(a.id) === String(t.assigned_admin_id) ? 'selected' : ''}>${esc(a.name || '#' + a.id)} (${esc(roleName(a.role))})</option>`).join('')}</select></div></div>`
        : (t.assigned_admin_name ? `<div class="small muted" style="margin-bottom:10px">ارجاع‌شده به: ${esc(t.assigned_admin_name)}</div>` : '')}
      <div class="chat">${d.messages.map(m => `<div class="msg ${+m.is_admin ? 'admin' : 'user'}">${esc(m.body)}${m.attachment_url ? `<br><a href="${esc(m.attachment_url)}" target="_blank" rel="noopener noreferrer">پیوست ↗</a>` : ''}<small>${+m.is_admin ? esc(m.sender_name || 'پشتیبانی') : esc(m.sender_name || 'کاربر')} · ${dateTime(m.created_at)}</small></div>`).join('') || '<div class="empty">پیامی وجود ندارد</div>'}</div>
      ${c.reply ? `<div class="stack mt" style="gap:8px"><textarea class="inp" id="tkReply" rows="3" placeholder="پاسخ به کاربر…"></textarea>
        <div class="btn-row" style="justify-content:space-between"><button class="btn sm ghost" data-ta="note">${icon('edit', 'sm')} یادداشت داخلی</button><button class="btn primary" data-ta="reply">${icon('send', 'sm')} ارسال پاسخ</button></div></div>` : ''}
      ${t.admin_internal_note ? `<div class="banner warn mt" style="margin-bottom:0">${icon('info', 'sm')} یادداشت داخلی: ${esc(t.admin_internal_note)}</div>` : ''}`;
    const chat = pane.querySelector('.chat'); chat.scrollTop = chat.scrollHeight;
    const done = (msg) => { toast(msg); reload(); };
    on(pane, '[data-ta]', async (el) => {
      const a = el.dataset.ta;
      try {
        if (a === 'reply') {
          const body = pane.querySelector('#tkReply').value.trim();
          if (!body) return toast('متن پاسخ خالی است', 'err');
          el.disabled = true;
          await AdminAPI.ticketAction(id, { action: 'reply', body }); done('پاسخ ارسال شد');
        } else if (a === 'close') {
          if (!(await confirmDialog({ title: 'بستن تیکت', text: 'کاربر از بسته شدن تیکت مطلع می‌شود.', okLabel: 'بستن' }))) return;
          await AdminAPI.ticketAction(id, { action: 'close' }); done('تیکت بسته شد');
        } else if (a === 'open') {
          await AdminAPI.ticketAction(id, { action: 'open' }); done('تیکت بازگشایی شد');
        } else if (a === 'note') {
          const vals = await formDialog({ title: 'یادداشت داخلی تیکت', fields: [{ name: 'internal_note', label: 'یادداشت (فقط برای مدیران)', type: 'textarea', value: t.admin_internal_note || '' }] });
          if (vals) { await AdminAPI.ticketAction(id, Object.assign({ action: 'note' }, vals)); done('یادداشت ذخیره شد'); }
        }
      } catch (e) { toast(e.message, 'err'); el.disabled = false; }
    });
    const as = pane.querySelector('#tkAssign');
    if (as) as.onchange = async () => {
      try { await AdminAPI.assignTicket(id, as.value ? +as.value : null); toast(as.value ? 'تیکت ارجاع شد' : 'ارجاع برداشته شد'); reload(); } catch (e) { toast(e.message, 'err'); }
    };
  }

  /* ═════════ 10. Reports ═════════ */
  RENDER.reports = async () => {
    const f = F('reports', { status: 'pending' });
    const res = await AdminAPI.reports({ status: f.status });
    const c = res.can || {};
    const RC = { spam: 'هرزنامه', scam: 'کلاهبرداری', fake: 'جعلی', abuse: 'توهین', inappropriate: 'نامناسب', other: 'سایر' };
    const TT = { ad: 'آگهی', user: 'کاربر', task: 'تسک', message: 'پیام' };
    const cols = [
      { label: 'گزارش‌دهنده', render: r => userCell(r.reporter_name, r.reporter_phone) },
      { label: 'هدف', render: r => `<span class="badge blue">${esc(TT[r.target_type] || r.target_type)}</span> #${num(r.target_id)}` },
      { label: 'علت', render: r => `<b>${esc(RC[r.reason_code] || r.reason_code)}</b><div class="small muted">${esc(r.description || '')}</div>` },
      { label: 'وضعیت', render: r => badge(r.status) + (r.admin_note ? `<div class="small muted">${esc(r.admin_note)}</div>` : '') },
      { label: 'زمان', render: r => `<span class="small">${ago(r.created_at)}</span>` },
      { label: 'رسیدگی', full: true, render: r => r.status === 'pending' ? `<div class="btn-row"><button class="btn sm success" data-rs="action_taken" data-id="${r.id}">اقدام شد</button><button class="btn sm" data-rs="reviewed" data-id="${r.id}">بررسی شد</button><button class="btn sm ghost" data-rs="dismissed" data-id="${r.id}">رد گزارش</button></div>` : '' },
    ];
    const v = setView(`${c.abuse ? `<div class="card"><div class="card-h"><div class="card-t">${icon('flag')}گزارش‌های تخلف</div>${tabs([['pending', 'در انتظار'], ['action_taken', 'اقدام‌شده'], ['reviewed', 'بررسی‌شده'], ['dismissed', 'ردشده'], ['all', 'همه']], f.status)}</div>${table(cols, res.abuse_reports, { empty: 'گزارشی در این وضعیت نیست' })}</div>` : ''}
      ${c.stats ? `<div class="grid g-2 mt"><div class="card"><div class="card-h"><div class="card-t">${icon('megaphone')}آگهی‌ها بر اساس دسته</div></div>${UI.hbars((res.category_breakdown || []).map(x => ({ label: CAT_FA[x.category] || x.category, value: +x.ads_count })))}</div>
        <div class="card"><div class="card-h"><div class="card-t">${icon('users')}کاربران بر اساس سطح</div></div>${UI.hbars((res.level_breakdown || []).map(x => ({ label: LEVEL_FA[x.level] || x.level, value: +x.users_count })))}</div></div>` : ''}`);
    bindFilters(v, f);
    on(v, '[data-rs]', async (el) => {
      const r = await confirmDialog({ title: 'رسیدگی به گزارش', text: 'وضعیت گزارش ثبت و در لاگ ممیزی ذخیره می‌شود.', okLabel: 'ثبت', reasonLabel: 'یادداشت مدیریت (اختیاری)' });
      if (r) act(() => AdminAPI.resolveReport({ id: +el.dataset.id, status: el.dataset.rs, admin_note: r.reason || '' }), 'رسیدگی ثبت شد');
    });
  };

  /* ═════════ 11. Broadcast ═════════ */
  RENDER.broadcast = async () => {
    const v = setView(`<div class="grid g-main"><div class="card"><div class="card-h"><div class="card-t">${icon('bell')}ارسال اعلان</div></div>
      <div class="form-grid">
        <div class="field"><label>مخاطبان</label><select class="sel" id="bSeg"><option value="all_active">همه کاربران فعال</option><option value="vip">کاربران VIP</option>${Object.entries(LEVEL_FA).map(([k, l]) => `<option value="${k}">سطح ${l}</option>`).join('')}</select></div>
        <div class="field"><label>نوع اعلان</label><select class="sel" id="bCat"><option value="promotional">تبلیغاتی (فقط کاربران مایل)</option><option value="operational">عملیاتی</option><option value="system">سیستمی</option></select></div></div>
      <div class="field mt"><label>عنوان *</label><input class="inp" id="bTitle" maxlength="150"></div>
      <div class="field mt"><label>متن</label><textarea class="inp" id="bBody" rows="5" maxlength="400"></textarea><span class="hint" id="bCnt">۰ / ۴۰۰</span></div>
      <div class="btn-row mt" style="justify-content:flex-end"><button class="btn primary" id="bSend">${icon('send', 'sm')} ارسال اعلان</button></div></div>
      <div class="card"><div class="card-h"><div class="card-t">${icon('eye')}پیش‌نمایش</div></div>
        <div class="li" style="border:1px solid var(--border);border-radius:14px;padding:12px"><div class="kpi-ic" style="--k:${C.violet}">${icon('bell', 'sm')}</div><div class="grow"><b id="pT">عنوان اعلان</b><small id="pB" style="white-space:normal;display:block">متن اعلان اینجا نمایش داده می‌شود.</small></div></div>
        <p class="small muted mt">اعلان‌های تبلیغاتی فقط برای کاربرانی ارسال می‌شود که دریافت این نوع اعلان را خاموش نکرده‌اند.</p></div></div>`);
    const t = v.querySelector('#bTitle'), b = v.querySelector('#bBody');
    const sync = () => { v.querySelector('#pT').textContent = t.value || 'عنوان اعلان'; v.querySelector('#pB').textContent = b.value || 'متن اعلان اینجا نمایش داده می‌شود.'; v.querySelector('#bCnt').textContent = num(b.value.length) + ' / ۴۰۰'; };
    t.oninput = sync; b.oninput = sync;
    v.querySelector('#bSend').onclick = async () => {
      if (!t.value.trim()) return toast('عنوان اعلان الزامی است', 'err');
      const seg = v.querySelector('#bSeg');
      const ok = await confirmDialog({ title: 'ارسال اعلان', text: `اعلان «${t.value.trim()}» برای «${seg.options[seg.selectedIndex].text}» ارسال می‌شود. این عمل قابل بازگشت نیست.`, okLabel: 'ارسال' });
      if (!ok) return;
      try {
        const r = await AdminAPI.massNotify({ title: t.value.trim(), body: b.value.trim(), segment: seg.value, category: v.querySelector('#bCat').value });
        toast(`اعلان برای ${num(r.sent_to)} کاربر ارسال شد`);
        t.value = ''; b.value = ''; sync();
      } catch (e) { toast(e.message, 'err'); }
    };
  };

  /* ═════════ 12. Roles & permissions ═════════ */
  RENDER.roles = async () => {
    const res = await AdminAPI.roles();
    S.rolesCache = res.roles; S.catalogue = res.catalogue; S.rolesRes = res;
    renderMe();
    const all = res.catalogue.flatMap(g => Object.keys(g.permissions));
    const has = (r, p) => r.permissions.includes('*') || r.permissions.includes(p);
    const roleCards = res.roles.map(r => `<div class="role-card" data-role="${esc(r.slug)}">
      <div class="btn-row" style="justify-content:space-between"><b>${esc(r.title)}</b>${r.slug === 'super_admin' ? `<span class="badge amber">${icon('star', 'sm')}کامل</span>` : +r.is_system ? '<span class="badge blue">سیستمی</span>' : '<span class="badge violet">سفارشی</span>'}</div>
      <div class="small muted ltr mono" style="text-align:right">${esc(r.slug)}</div>
      ${r.description ? `<div class="small muted" style="margin-top:4px">${esc(r.description)}</div>` : ''}
      <div class="meta"><span class="badge">${r.permissions.includes('*') ? 'همه مجوزها' : num(r.permissions.length) + ' مجوز'}</span><span class="badge">${num(r.users_count)} مدیر</span></div></div>`).join('');
    const admins = table([
      { label: 'مدیر', render: a => userCell(a.name, a.phone, a.id) },
      { label: 'نقش', render: a => res.can_assign && String(a.id) !== String(S.me.id) && (a.admin_role !== 'super_admin' || isSuper())
          ? `<select class="sel" data-chrole="${a.id}" style="min-width:150px">${res.roles.filter(r => isSuper() || r.slug !== 'super_admin').map(r => `<option value="${esc(r.slug)}" ${r.slug === a.admin_role ? 'selected' : ''}>${esc(r.title)}</option>`).join('')}</select>`
          : `<span class="badge violet">${esc(roleName(a.admin_role))}</span>` },
      { label: 'وضعیت', render: a => badge(a.status) },
      { label: 'آخرین ورود', render: a => `<span class="small">${a.last_login_at ? ago(a.last_login_at) : '—'}</span>` },
      { label: '', full: true, render: a => res.can_assign && String(a.id) !== String(S.me.id) && (a.admin_role !== 'super_admin' || isSuper()) ? `<button class="btn sm ghost" data-revoke="${a.id}" style="color:var(--danger)">${icon('x', 'sm')} لغو دسترسی</button>` : (String(a.id) === String(S.me.id) ? '<span class="badge">شما</span>' : '') },
    ], res.admins, { empty: 'مدیری ثبت نشده' });
    const matrix = `<div class="tbl-wrap"><table class="tbl matrix-tbl"><thead><tr><th>مجوز</th>${res.roles.map(r => `<th class="rot">${esc(r.title)}</th>`).join('')}</tr></thead><tbody>
      ${res.catalogue.map(g => `<tr><td colspan="${res.roles.length + 1}" style="background:var(--surface-2);font-weight:800;font-size:.78rem">${esc(g.title)}</td></tr>` +
        Object.entries(g.permissions).map(([k, l]) => `<tr><td><div class="small">${esc(l)}</div><div class="small muted ltr mono" style="text-align:right">${esc(k)}</div></td>${res.roles.map(r => `<td class="c">${has(r, k) ? `<span class="yes">${icon('check', 'sm')}</span>` : '<span class="no">·</span>'}</td>`).join('')}</tr>`).join('')).join('')}
      </tbody></table></div>`;
    const v = setView(`<div class="card"><div class="card-h"><div class="card-t">${icon('shield')}نقش‌ها</div><div class="btn-row">${res.can_manage ? `<button class="btn primary sm" data-newrole>${icon('plus', 'sm')} نقش جدید</button>` : ''}</div></div><div class="role-cards">${roleCards}</div></div>
      <div class="card mt"><div class="card-h"><div class="card-t">${icon('users')}مدیران سامانه</div>${res.can_assign ? `<button class="btn sm" data-assign>${icon('plus', 'sm')} افزودن مدیر</button>` : ''}</div>${admins}</div>
      <div class="card mt"><div class="card-h"><div class="card-t">${icon('checkSq')}ماتریس مجوزها (${num(all.length)} مجوز)</div></div>${matrix}</div>`);
    on(v, '[data-role]', (el) => openRoleEditor(res.roles.find(r => r.slug === el.dataset.role)));
    on(v, '[data-newrole]', () => openRoleEditor(null));
    on(v, '[data-assign]', () => assignAdminDialog());
    on(v, '[data-chrole]', async (el) => {
      const ok = await confirmDialog({ title: 'تغییر نقش مدیر', text: `نقش به «${roleName(el.value)}» تغییر می‌کند.`, okLabel: 'تغییر نقش' });
      if (ok) act(() => AdminAPI.assignAdmin({ user_id: +el.dataset.chrole, role: el.value }), 'نقش تغییر کرد'); else reload();
    }, 'change');
    on(v, '[data-revoke]', async (el) => {
      const r = await confirmDialog({ title: 'لغو دسترسی مدیریتی', text: 'این کاربر دیگر به پنل مدیریت دسترسی نخواهد داشت.', danger: true, okLabel: 'لغو دسترسی', reasonLabel: 'دلیل' });
      if (r) act(() => AdminAPI.revokeAdmin(el.dataset.revoke, r.reason || ''), 'دسترسی لغو شد');
    });
  };
  async function assignAdminDialog() {
    if (!S.rolesCache) { try { S.rolesCache = (await AdminAPI.roles()).roles; } catch (e) { return toast(e.message, 'err'); } }
    const vals = await formDialog({ title: 'اعطای نقش مدیریتی', icon: 'shield', okLabel: 'اعطای نقش', intro: 'کاربر باید حداقل یک‌بار وارد سامانه شده باشد.', fields: [
      { name: 'who', label: 'شماره موبایل یا شناسه کاربر', dir: 'ltr', required: true, placeholder: '09121234567 یا 42' },
      { name: 'role', label: 'نقش', type: 'select', value: 'support', options: S.rolesCache.filter(r => isSuper() || r.slug !== 'super_admin').map(r => [r.slug, r.title]) },
      { name: 'reason', label: 'دلیل', value: '' }],
      submit: async (v) => {
        const who = v.who.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
        const body = /^0?9\d{9}$/.test(who) ? { phone: who } : /^\d+$/.test(who) ? { user_id: +who } : null;
        if (!body) { toast('شماره یا شناسه معتبر وارد کنید', 'err'); return false; }
        await AdminAPI.assignAdmin(Object.assign(body, { role: v.role, reason: v.reason }));
        return v;
      } });
    if (vals) { toast('نقش مدیریتی اعطا شد'); if (S.sec === 'roles') reload(); }
  }
  async function openRoleEditor(role) {
    if (!S.catalogue) { try { const r = await AdminAPI.roles(); S.catalogue = r.catalogue; S.rolesRes = r; } catch (e) { return toast(e.message, 'err'); } }
    const isNew = !role;
    const manage = can('roles.manage') && (isNew || role.slug !== 'super_admin') && (isSuper() || !role || role.slug !== S.role);
    const sel = new Set(role ? role.permissions : []);
    const full = role && role.permissions.includes('*');
    const mine = (p) => isSuper() || can(p);
    const mods = S.catalogue.map(g => {
      const keys = Object.keys(g.permissions);
      return `<div class="pm-mod" data-mod="${esc(g.module)}"><div class="pm-mod-h"><label class="chk"><input type="checkbox" data-all="${esc(g.module)}" ${manage ? '' : 'disabled'}><span>${esc(g.title)}</span></label><span class="cnt" data-cnt="${esc(g.module)}"></span></div>
        <div class="pm-grid">${keys.map(k => `<label class="chk"><input type="checkbox" data-p="${esc(k)}" data-m="${esc(g.module)}" ${full || sel.has(k) ? 'checked' : ''} ${manage && !full && mine(k) ? '' : 'disabled'}><span>${esc(g.permissions[k])}<small>${esc(k)}</small></span></label>`).join('')}</div></div>`;
    }).join('');
    const dr = openDrawer(`<div class="drawer-h"><div class="modal-ic">${icon('shield')}</div><div class="grow"><b style="font-size:1.02rem">${isNew ? 'نقش سفارشی جدید' : esc(role.title)}</b><div class="small muted">${isNew ? 'مجوزهای نقش را انتخاب کنید' : `${num(role.users_count)} مدیر با این نقش`}</div></div><button class="icon-btn" data-close-drawer>${icon('x')}</button></div>
      <div class="drawer-b">
        ${full ? `<div class="banner warn">${icon('star', 'sm')} مدیر کل به همه بخش‌ها دسترسی دارد و قابل ویرایش نیست.</div>` : ''}
        ${!manage && !full ? `<div class="banner warn">${icon('lock', 'sm')} ${role && role.slug === S.role ? 'نقش خودتان را نمی‌توانید ویرایش کنید.' : 'فقط مشاهده — مجوز مدیریت نقش‌ها را ندارید.'}</div>` : ''}
        ${manage && !isSuper() ? `<div class="small muted">${icon('info', 'sm')} فقط مجوزهایی را می‌توانید اعطا کنید که خودتان دارید.</div>` : ''}
        <div class="form-grid">
          ${isNew ? `<div class="field"><label>شناسه (لاتین) *</label><input class="inp" id="rSlug" dir="ltr" placeholder="content_reviewer" maxlength="40"></div>` : ''}
          <div class="field"><label>عنوان *</label><input class="inp" id="rTitle" value="${esc(role ? role.title : '')}" ${manage ? '' : 'disabled'} maxlength="80"></div></div>
        <div class="field"><label>توضیحات</label><input class="inp" id="rDesc" value="${esc(role ? role.description || '' : '')}" ${manage ? '' : 'disabled'} maxlength="250"></div>
        <div class="btn-row" style="justify-content:space-between"><b>ماتریس مجوزها</b><span class="small muted" id="rTotal"></span></div>
        <div class="pm">${mods}</div>
        <div class="btn-row" style="position:sticky;bottom:-18px;background:var(--surface);padding:12px 0;border-top:1px solid var(--border);justify-content:space-between">
          <div>${!isNew && manage && !+role.is_system ? `<button class="btn danger" id="rDel">${icon('trash', 'sm')} حذف نقش</button>` : ''}</div>
          <div class="btn-row"><button class="btn ghost" data-close-drawer>انصراف</button>${manage ? `<button class="btn primary" id="rSave">${icon('check', 'sm')} ذخیره نقش</button>` : ''}</div></div>
      </div>`);
    const sync = () => {
      let total = 0;
      dr.querySelectorAll('[data-mod]').forEach(m => {
        const boxes = [...m.querySelectorAll('[data-p]')], n = boxes.filter(b => b.checked).length;
        total += n;
        const all = m.querySelector('[data-all]');
        all.checked = n === boxes.length; all.indeterminate = n > 0 && n < boxes.length;
        m.querySelector('[data-cnt]').textContent = `${num(n)} از ${num(boxes.length)}`;
      });
      dr.querySelector('#rTotal').textContent = `${num(total)} مجوز انتخاب شده`;
    };
    sync();
    on(dr, '[data-p]', sync, 'change');
    on(dr, '[data-all]', (el) => { dr.querySelectorAll(`[data-m="${el.dataset.all}"]`).forEach(b => { if (!b.disabled) b.checked = el.checked; }); sync(); }, 'change');
    const save = dr.querySelector('#rSave');
    if (save) save.onclick = async () => {
      const perms = [...dr.querySelectorAll('[data-p]:checked')].map(b => b.dataset.p);
      const title = dr.querySelector('#rTitle').value.trim(), description = dr.querySelector('#rDesc').value.trim();
      if (!title) return toast('عنوان نقش الزامی است', 'err');
      save.disabled = true;
      try {
        if (isNew) await AdminAPI.createRole({ slug: dr.querySelector('#rSlug').value.trim().toLowerCase(), title, description, permissions: perms });
        else await AdminAPI.updateRole(role.slug, { title, description, permissions: perms });
        toast(isNew ? 'نقش جدید ایجاد شد' : 'نقش بروزرسانی شد');
        closeDrawer(); S.rolesCache = null;
        if (S.sec === 'roles') reload();
      } catch (e) { toast(e.message, 'err'); save.disabled = false; }
    };
    const del = dr.querySelector('#rDel');
    if (del) del.onclick = async () => {
      const ok = await confirmDialog({ title: 'حذف نقش', text: `نقش «${role.title}» حذف می‌شود. نقش‌های اختصاص‌یافته به مدیران قابل حذف نیستند.`, danger: true, okLabel: 'حذف نقش' });
      if (!ok) return;
      try { await AdminAPI.deleteRole(role.slug); toast('نقش حذف شد'); closeDrawer(); S.rolesCache = null; reload(); } catch (e) { toast(e.message, 'err'); }
    };
  }

  /* ═════════ 13. Audit ═════════ */
  RENDER.audit = async () => {
    const f = F('audit', { q: '', action: '', actor: '', target_type: '', from: '', to: '', page: 1 });
    const res = await AdminAPI.audit({ q: f.q, action: f.action, actor: f.actor, target_type: f.target_type, from: f.from, to: f.to, page: f.page });
    const fc = res.facets || {};
    const cols = [
      { label: 'زمان', render: l => `<span class="small">${dateTime(l.created_at)}</span>` },
      { label: 'انجام‌دهنده', render: l => l.actor_id ? userCell(l.actor_name, l.actor_phone) : '<span class="muted">سیستم</span>' },
      { label: 'عملیات', render: l => `<span class="badge ${/denied|unauthorized|illegal|blocked|escalation/.test(l.action) ? 'red' : 'violet'} ltr">${esc(l.action)}</span>` },
      { label: 'هدف', render: l => `<span class="small">${esc(l.target_type)} ${l.target_id ? '#' + esc(l.target_id) : ''}</span>` },
      { label: 'IP', render: l => `<span class="mono ltr small">${esc(l.ip_address || '')}</span>` },
      { label: 'جزئیات', full: true, render: l => `${l.reason ? `<div class="small">${esc(l.reason)}</div>` : ''}${l.details_json ? `<details class="row-d"><summary>نمایش</summary><pre class="json">${esc(prettyJson(l.details_json))}</pre></details>` : ''}` },
    ];
    const v = setView(`<div class="card"><div class="toolbar">${searchBox(f.q, 'عملیات، دلیل، IP یا شناسه هدف…')}
        ${select('actor', [['', 'همه مدیران'], ...(fc.actors || []).map(a => [a.id, a.name || '#' + a.id])], f.actor)}
        ${select('action', [['', 'همه عملیات'], ...Object.entries(fc.actions || {}).map(([k, n]) => [k, `${k} (${num(n)})`])], f.action)}
        ${select('target_type', [['', 'همه اهداف'], ...(fc.target_types || []).map(t => [t, t])], f.target_type)}</div>
      <div class="toolbar"><div class="field"><label>از تاریخ (میلادی)</label><input type="date" class="inp" data-f="from" value="${esc(f.from)}" dir="ltr"></div><div class="field"><label>تا تاریخ (میلادی)</label><input type="date" class="inp" data-f="to" value="${esc(f.to)}" dir="ltr"></div>
        <span class="spacer"></span><button class="btn sm ghost" data-clear style="align-self:flex-end">${icon('x', 'sm')} پاک کردن فیلترها</button></div>
      ${table(cols, res.data, { empty: 'رویدادی با این فیلترها یافت نشد' })}${pager(res, pageFn(f))}</div>`);
    bindFilters(v, f);
    on(v, '[data-clear]', () => { S.f.audit = null; reload(); });
  };
  function prettyJson(s) { try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return s; } }

  /* ═════════ 14. Settings ═════════ */
  RENDER.settings = async () => {
    const s = await AdminAPI.settings();
    const c = s.can || {}, ro = c.manage ? '' : 'disabled';
    const fld = (k, l, hint = '', type = 'number') => `<div class="field"><label>${esc(l)}</label><input class="inp" data-k="${k}" type="${type}" value="${esc(s[k] ?? '')}" dir="ltr" ${ro}>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</div>`;
    const v = setView(`${!c.manage ? `<div class="banner warn">${icon('lock', 'sm')} حالت فقط‌خواندنی — مجوز تغییر تنظیمات را ندارید.</div>` : ''}
      ${s.maintenance_mode === '1' ? `<div class="banner warn">${icon('tools', 'sm')} حالت تعمیر فعال است.${can('system.health') ? ' <a href="#health">مدیریت در سلامت سیستم</a>' : ''}</div>` : ''}
      <div class="grid g-2">
        <div class="card"><div class="card-h"><div class="card-t">${icon('megaphone')}کارمزد و ارتقای آگهی (تومان)</div></div><div class="form-grid">
          ${fld('ad_fee', 'کارمزد ثبت آگهی')}${fld('pin_price', 'هزینه سنجاق')}${fld('urgent_price', 'هزینه فوری')}${fld('push_price', 'هزینه اعلان ویژه')}${fld('platform_commission', 'کمیسیون پلتفرم (٪)', '۰ تا ۵۰')}${fld('referral_reward', 'پاداش دعوت')}</div></div>
        <div class="card"><div class="card-h"><div class="card-t">${icon('wallet')}محدودیت‌های کیف‌پول (تومان)</div></div><div class="form-grid">
          ${fld('min_charge', 'حداقل شارژ')}${fld('max_charge', 'حداکثر شارژ')}${fld('min_withdraw', 'حداقل برداشت')}${fld('max_withdraw', 'حداکثر برداشت')}${fld('otp_ttl_seconds', 'اعتبار کد OTP (ثانیه)', '۶۰ تا ۶۰۰')}</div></div>
        <div class="card"><div class="card-h"><div class="card-t">${icon('crown')}قیمت طرح‌های پایه VIP</div>${can('vip.manage') || can('settings.view') ? '<a class="btn sm ghost" href="#vip">مدیریت کامل طرح‌ها</a>' : ''}</div><div class="form-grid">
          ${fld('vip_basic_price', 'پایه (نقره‌ای)')}${fld('vip_pro_price', 'حرفه‌ای (طلایی)')}${fld('vip_biz_price', 'تجاری (الماس)')}</div></div>
        <div class="card"><div class="card-h"><div class="card-t">${icon('gear')}عمومی و درگاه پرداخت</div></div><div class="form-grid">
          ${fld('site_name', 'نام سایت', '', 'text')}${fld('site_url', 'آدرس سایت', '', 'url')}
          <div class="field"><label>مرچنت‌کد زرین‌پال</label>${c.secrets ? `<input class="inp mono" data-k="zarinpal_merchant" value="${esc(s.zarinpal_merchant || '')}" dir="ltr" ${ro}>` : `<input class="inp mono" value="${esc(s.zarinpal_merchant_masked || '—')}" dir="ltr" disabled><span class="hint">${icon('lock', 'sm')} نمایش کامل نیازمند مجوز «کلیدهای محرمانه» است.</span>`}</div></div></div>
      </div>
      ${c.manage ? `<div class="btn-row mt" style="justify-content:flex-end"><button class="btn primary" id="sSave">${icon('check', 'sm')} ذخیره تغییرات</button></div>` : ''}
      <div class="card mt"><div class="card-h"><div class="card-t">${icon('scroll')}تاریخچه تغییرات</div></div>
        ${table([{ label: 'کلید', render: h => `<span class="mono ltr">${esc(h.setting_key)}</span>` }, { label: 'از', render: h => `<span class="mono ltr small">${esc(h.old_value ?? '—')}</span>` }, { label: 'به', render: h => `<span class="mono ltr small">${esc(h.new_value ?? '—')}</span>` }, { label: 'نسخه', render: h => num(h.version) }, { label: 'توسط', render: h => esc(h.admin_name || '—') }, { label: 'زمان', render: h => `<span class="small">${dateTime(h.created_at)}</span>` }], s.history || [], { empty: 'تغییری ثبت نشده' })}</div>`);
    const btn = v.querySelector('#sSave');
    if (btn) btn.onclick = async () => {
      const changed = {};
      v.querySelectorAll('[data-k]').forEach(i => { if (String(s[i.dataset.k] ?? '') !== i.value.trim()) changed[i.dataset.k] = i.value.trim(); });
      if (!Object.keys(changed).length) return toast('تغییری برای ذخیره وجود ندارد', 'info');
      const ok = await confirmDialog({ title: 'ذخیره تنظیمات', text: `${num(Object.keys(changed).length)} تنظیم تغییر می‌کند: ${Object.keys(changed).join('، ')}`, okLabel: 'ذخیره' });
      if (ok) act(() => AdminAPI.saveSettings(changed), 'تنظیمات ذخیره شد');
    };
  };

  /* ═════════ 15. Health ═════════ */
  RENDER.health = async () => {
    const h = await AdminAPI.health();
    const sm = h.summary;
    const ic = { ok: 'ok', warn: 'alert', error: 'x' };
    const v = setView(`${h.dangerous_files.length ? `<div class="banner danger">${icon('alert', 'sm')} فایل‌های خطرناک روی سرور: <span class="ltr mono">${esc(h.dangerous_files.join(', '))}</span></div>` : ''}
      ${h.dev_mode ? `<div class="banner warn">${icon('alert', 'sm')} DEV_MODE فعال است؛ در محیط عملیاتی حتماً خاموش شود.</div>` : ''}
      <div class="kpis"><div class="kpi" style="--k:${C.green}"><div class="kpi-top"><span class="kpi-ic">${icon('ok', 'sm')}</span>سالم</div><div class="kpi-v">${num(sm.ok)}</div></div>
        <div class="kpi" style="--k:${C.amber}"><div class="kpi-top"><span class="kpi-ic">${icon('alert', 'sm')}</span>هشدار</div><div class="kpi-v">${num(sm.warn)}</div></div>
        <div class="kpi" style="--k:${C.rose}"><div class="kpi-top"><span class="kpi-ic">${icon('x', 'sm')}</span>خطا</div><div class="kpi-v">${num(sm.error)}</div></div>
        <div class="kpi" style="--k:${C.cyan}"><div class="kpi-top"><span class="kpi-ic">${icon('pulse', 'sm')}</span>پایگاه داده</div><div class="kpi-v" style="font-size:1.1rem">${h.db.ok ? num(h.db.latency_ms) + '<small>میلی‌ثانیه</small>' : 'قطع'}</div><div class="kpi-s ltr">${esc(h.db.version || '')}</div></div></div>
      <div class="grid g-main"><div class="card"><div class="card-h"><div class="card-t">${icon('pulse')}بررسی‌ها</div><span class="small muted">زمان سرور: ${dateTime(h.server_time)}</span></div>
        <div class="grid g-2">${h.checks.map(c => `<div class="hc ${c.status}"><div class="st">${icon(ic[c.status], 'sm')}</div><div style="min-width:0"><b>${esc(c.title)}</b><span>${esc(c.detail)}</span></div></div>`).join('')}</div></div>
        <div class="stack">
          <div class="card"><div class="card-h"><div class="card-t">${icon('tools')}حالت تعمیر</div>${can('settings.manage') ? `<label class="switch"><input type="checkbox" id="mSw" ${h.maintenance_mode ? 'checked' : ''}><span></span></label>` : badge(h.maintenance_mode ? 'active' : 'closed')}</div>
            <p class="small muted">در حالت تعمیر، اپلیکیشن کاربری پیام تعمیرات را نمایش می‌دهد.</p>
            ${can('settings.manage') ? `<div class="field mt"><label>پیام تعمیرات</label><textarea class="inp" id="mMsg" rows="2" maxlength="300">${esc(h.maintenance_message || '')}</textarea></div><button class="btn sm mt" id="mSave">ذخیره پیام</button>` : ''}</div>
          <div class="card"><div class="card-h"><div class="card-t">${icon('scroll')}مهاجرت‌ها</div></div>
            <div class="list">${h.migrations.applied.map(m => `<div class="li">${icon('ok', 'sm')}<div class="grow"><b class="ltr mono" style="font-size:.74rem">${esc(m.version)}</b><small>${esc(m.description)}</small></div></div>`).join('')}
            ${h.migrations.pending.map(m => `<div class="li" style="color:var(--danger)">${icon('alert', 'sm')}<div class="grow"><b class="ltr mono">${esc(m)}</b><small>اجرا نشده</small></div></div>`).join('')}</div></div>
          <div class="card"><div class="card-h"><div class="card-t">${icon('gear')}PHP</div></div><dl class="kv"><dt>نسخه</dt><dd><span class="ltr">${esc(h.php.version)}</span></dd><dt>SAPI</dt><dd><span class="ltr">${esc(h.php.sapi)}</span></dd><dt>memory_limit</dt><dd><span class="ltr">${esc(h.php.memory_limit)}</span></dd><dt>upload_max</dt><dd><span class="ltr">${esc(h.php.upload_max_filesize)}</span></dd></dl></div>
        </div></div>`);
    const sw = v.querySelector('#mSw');
    if (sw) sw.onchange = async () => {
      const want = sw.checked;
      const ok = await confirmDialog({ title: want ? 'فعال‌سازی حالت تعمیر' : 'خروج از حالت تعمیر', text: want ? 'کاربران تا خاموش شدن این حالت پیام تعمیرات را می‌بینند.' : 'سامانه برای کاربران دوباره در دسترس قرار می‌گیرد.', danger: want, okLabel: want ? 'فعال‌سازی' : 'غیرفعال‌سازی' });
      if (!ok) { sw.checked = !want; return; }
      act(() => AdminAPI.maintenance(want, v.querySelector('#mMsg').value), want ? 'حالت تعمیر فعال شد' : 'حالت تعمیر غیرفعال شد');
    };
    const ms = v.querySelector('#mSave');
    if (ms) ms.onclick = () => act(() => AdminAPI.maintenance(h.maintenance_mode, v.querySelector('#mMsg').value), 'پیام ذخیره شد');
  };

  window.TBDAdmin = { go, openUser, openPalette, can };
})();
