/* ═══════════════════════════════════════════════════════════
   تبادل‌چی — Main App Logic (v4)
   - animated navigation + history/back-button support
   - skeleton loaders, double-submit guards, toasts, sheets
   ═══════════════════════════════════════════════════════════ */
'use strict';

/* ── Constants ───────────────────────────────────────────── */
const CATS = [
  { val:'telegram',  label:'تلگرام',    icon:'✈️', color:'#38BDF8' },
  { val:'join',      label:'عضویت',     icon:'🔗', color:'#34D399' },
  { val:'follow',    label:'فالو',      icon:'👤', color:'#A78BFA' },
  { val:'like',      label:'لایک',      icon:'❤️', color:'#FB7185' },
  { val:'app',       label:'اپلیکیشن',  icon:'📱', color:'#2DD4BF' },
  { val:'instagram', label:'اینستاگرام', icon:'📸', color:'#F472B6' },
  { val:'youtube',   label:'یوتیوب',    icon:'▶️', color:'#F87171' },
  { val:'other',     label:'سایر',      icon:'📌', color:'#94A3B8' },
];
const SORT_OPTIONS = [
  { val:'new',    label:'جدیدترین' },
  { val:'hot',    label:'داغ‌ترین' },
  { val:'reward', label:'بیشترین پاداش' },
  { val:'urgent', label:'فوری' },
];
const TX_ICONS = {
  charge:'💳', withdraw:'💸', lock:'🔒', unlock:'🔓', reward:'💰', fee:'🧾', refund:'↩️',
  dispute_credit:'⚖️', adjustment:'🛠️', vip_purchase:'👑', referral:'🎁', referral_reward:'🎁',
  commission:'🏦', promote:'📣', withdraw_reject:'↩️', withdraw_refund:'↩️',
};
const NOTIF_ICONS = { ok:'✅', warn:'⚠️', info:'ℹ️', ad:'📢', money:'💰' };
const ICON_BOOKMARK = '<svg viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>';

/* ── State ───────────────────────────────────────────────── */
const state = {
  user: null,
  phone: '',
  devCode: null,
  tfaRequired: false,
  currentTab: null,
  marketPage: 1, marketPages: 1, marketCat: 'all', marketSort: 'new', marketSub: 'all',
  adStep: 1, adCat: null, adPromo: { pin:false, urgent:false, push:false },
  adRewardType: 'cash', adVerifyMethod: 'auto', adSwapType: 'one',
  tfa: false, darkMode: true,
  actTab: 'ads', finTab: 'w',
  txFilter: 'all', notifFilter: 'all',
  savedTxs: [], savedNotifs: [],
  scrollPos: {},
  bookmarks: new Set(safeJson(localStorage.getItem('tbd_bookmarks'), [])),
  cfg: { ad_fee: 2000, pin_price: 10000, urgent_price: 15000, push_price: 50000, min_withdraw: 50000,
         max_withdraw: 0, min_charge: 10000, max_charge: 0, vip_plans: null, cfgLoaded: false },
};

function safeJson(s, fb) { try { const v = JSON.parse(s); return v ?? fb; } catch { return fb; } }

/* ── Double-submit guard ─────────────────────────────────── */
// Wraps an async handler: ignores re-entry while running and shows a spinner on the
// button that triggered it (inline onclick → window.event.currentTarget).
function lockable(fn) {
  let busy = false;
  return async function (...args) {
    if (busy) return;
    const ev = window.event;
    let btn = ev && ev.currentTarget instanceof Element ? ev.currentTarget : null;
    if (btn && !btn.matches('button, .setting-item, .vip-plan, .promote-item')) btn = null;
    busy = true;
    if (btn) { btn.classList.add('is-busy'); if ('disabled' in btn) btn.disabled = true; }
    try { return await fn.apply(this, args); }
    finally {
      busy = false;
      if (btn) { btn.classList.remove('is-busy'); if ('disabled' in btn) btn.disabled = false; }
    }
  };
}

/* ── Init ────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  // theme (default: dark)
  state.darkMode = localStorage.getItem('tbd_dark') !== '0';
  applyTheme();
  if (localStorage.getItem('tbd_hide_balance') === '1') document.documentElement.classList.add('balance-hidden');

  const urlParams = new URLSearchParams(location.search);
  const refCode   = urlParams.get('ref');
  if (refCode && /^[A-Za-z0-9-]{3,32}$/.test(refCode)) localStorage.setItem('tbd_ref', refCode);

  // Payment callback (?payment=success|failed&amount=N)
  const payRes = urlParams.get('payment');
  if (payRes === 'success') {
    const amt = Number(urlParams.get('amount') || 0);
    setTimeout(() => toast('کیف‌پول شارژ شد: ' + numFa(amt) + ' تومان', 'success'), 600);
  } else if (payRes === 'failed') {
    setTimeout(() => toast('پرداخت ناموفق بود یا لغو شد', 'error'), 600);
  }

  const updateNet = () => document.getElementById('netBanner')?.classList.toggle('offline', !navigator.onLine);
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);
  updateNet();

  buildCatFilter2();
  loadPublicSettings();
  initSheetGestures();
  window.addEventListener('popstate', onPopState);
  window.addEventListener('resize', debounce(() => { moveNavIndicator(); moveTabIndicators(); }, 120));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isSheetOpen()) closeSheet(); });

  if (getToken()) {
    showPage('page-app');
    initApp();
  } else {
    history.replaceState({ auth:'login' }, '', location.pathname);
    showPage('page-login');
  }
});

function loadPublicSettings() {
  return API.getPublicSettings().then(res => {
    const s = res?.settings || res || {};   // backend returns settings at top level
    const n = (v, d) => (v === undefined || v === null || v === '' || isNaN(Number(v))) ? d : Number(v);
    Object.assign(state.cfg, {
      ad_fee:       n(s.ad_fee, state.cfg.ad_fee),
      pin_price:    n(s.pin_price, state.cfg.pin_price),
      urgent_price: n(s.urgent_price, state.cfg.urgent_price),
      push_price:   n(s.push_price, state.cfg.push_price),
      min_withdraw: n(s.min_withdraw, state.cfg.min_withdraw),
      max_withdraw: n(s.max_withdraw, 0),
      min_charge:   n(s.min_charge, state.cfg.min_charge),
      max_charge:   n(s.max_charge, 0),
      vip_plans:    Array.isArray(s.vip_plans) ? s.vip_plans.filter(p => Number(p.is_active ?? 1) === 1) : null,
      cfgLoaded:    true,
    });
    calcBudget();
  }).catch(() => { calcBudget(); });
}

window.onSessionExpired = function (msg) {
  if (!getToken()) return;
  clearToken();
  state.user = null;
  hideSheet();
  showPage('page-login');
  history.replaceState({ auth:'login' }, '', location.pathname);
  toast(msg || 'نشست شما منقضی شده است؛ دوباره وارد شوید', 'warn');
};

/* ── Page nav ────────────────────────────────────────────── */
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === id));
  window.scrollTo(0, 0);
}

/* ── Auth ────────────────────────────────────────────────── */
const sendOtp = lockable(async function () {
  const phone = faToEn(document.getElementById('phoneInput').value.trim()).replace(/\D/g, '');
  if (!/^09\d{9}$/.test(phone)) { toast('شماره موبایل نامعتبر است (مثلاً ۰۹۱۲۱۲۳۴۵۶۷)', 'error'); shake('phoneInput'); return; }
  try {
    const res = await API.sendOtp(phone);
    state.phone = phone;
    state.tfaRequired = false;
    document.getElementById('tfaLoginField').style.display = 'none';
    setVal('tfaLoginPin', '');
    document.getElementById('otpPhoneShow').textContent = phone;
    clearOtpBoxes();
    resetOtpTimerRow();
    if (!document.getElementById('page-otp').classList.contains('active')) {
      history.pushState({ auth:'otp' }, '', location.pathname);
      showPage('page-otp');
    }
    startOtpTimer(Number(res.ttl) > 0 ? Math.min(Number(res.ttl), 300) : 120);
    setTimeout(() => document.querySelector('#otpBoxes input')?.focus(), 250);
    const hint = document.getElementById('otpDevHint');
    if (res.dev_code) {
      state.devCode = String(res.dev_code);
      toast('کد تایید (حالت تست): ' + res.dev_code, 'warn');
      if (hint) hint.style.display = '';
    } else {
      state.devCode = null;
      if (hint) hint.style.display = 'none';
    }
  } catch (e) { toast(e.message, 'error'); }
});

function backToLogin() {
  clearInterval(otpInterval);
  if (history.state?.auth === 'otp') history.back();
  else showPage('page-login');
}

const verifyOtp = lockable(async function () {
  const boxes = [...document.querySelectorAll('#otpBoxes input')];
  const code = boxes.map(b => b.value).join('');
  if (code.length !== 6) { toast('کد ۶ رقمی را کامل وارد کنید', 'error'); shake('otpBoxes'); return; }
  const pin = faToEn(document.getElementById('tfaLoginPin')?.value || '').trim();
  if (state.tfaRequired && !pin) { toast('رمز امنیتی دومرحله‌ای را وارد کنید', 'error'); document.getElementById('tfaLoginPin')?.focus(); return; }
  const btn = document.getElementById('btnVerifyOtp');
  btn?.classList.add('is-busy');
  try {
    const res = await API.verifyOtp(state.phone, code, localStorage.getItem('tbd_ref') || null, pin || null);
    if (res.requires_tfa && !res.token) {
      state.tfaRequired = true;
      document.getElementById('tfaLoginField').style.display = '';
      setTimeout(() => document.getElementById('tfaLoginPin')?.focus(), 50);
      toast(res.message || 'رمز امنیتی دومرحله‌ای خود را وارد کنید', 'warn');
      return;
    }
    if (!res.token) throw new Error('پاسخ نامعتبر از سرور');
    setToken(res.token);
    clearInterval(otpInterval);
    localStorage.removeItem('tbd_ref');
    if (res.user) localStorage.setItem('tbd_user', JSON.stringify(res.user));
    state.user = res.user || null;
    showPage('page-app');
    history.replaceState({ tab:'home', depth:0 }, '', location.pathname);
    initApp();
  } catch (e) {
    toast(e.message, 'error');
    if (!state.tfaRequired) { clearOtpBoxes(); boxes[0]?.focus(); shake('otpBoxes'); }
  } finally { btn?.classList.remove('is-busy'); }
});

function clearOtpBoxes() {
  document.querySelectorAll('#otpBoxes input').forEach(b => { b.value = ''; b.classList.remove('filled'); });
}
function autoFillOtp() {
  const code = state.devCode || '';
  if (!code) return;
  const boxes = [...document.querySelectorAll('#otpBoxes input')];
  code.split('').forEach((d, i) => { if (boxes[i]) { boxes[i].value = d; boxes[i].classList.add('filled'); } });
  boxes[boxes.length - 1]?.focus();
  maybeAutoVerify();
}
function otpInput(inp) {
  const v = faToEn(inp.value).replace(/\D/g, '');
  if (v.length > 1) { fillOtpFrom(inp, v); return; }   // Android autofill puts whole code in one box
  inp.value = v;
  inp.classList.toggle('filled', !!v);
  if (v && inp.nextElementSibling) inp.nextElementSibling.focus();
  maybeAutoVerify();
}
function fillOtpFrom(inp, digits) {
  const boxes = [...document.querySelectorAll('#otpBoxes input')];
  let i = boxes.indexOf(inp);
  for (const d of digits) { if (i >= boxes.length) break; boxes[i].value = d; boxes[i].classList.add('filled'); i++; }
  boxes[Math.min(i, boxes.length - 1)]?.focus();
  maybeAutoVerify();
}
function maybeAutoVerify() {
  const code = [...document.querySelectorAll('#otpBoxes input')].map(b => b.value).join('');
  if (code.length === 6 && !state.tfaRequired) verifyOtp();
}
function otpKey(e, inp) {
  if (e.key === 'Backspace' && !inp.value && inp.previousElementSibling) inp.previousElementSibling.focus();
  if (e.key === 'Enter') verifyOtp();
}
function otpPaste(e) {
  e.preventDefault();
  const digits = faToEn(e.clipboardData.getData('text')).replace(/\D/g, '').slice(0, 6);
  const first = document.querySelector('#otpBoxes input');
  if (digits && first) fillOtpFrom(first, digits);
}

let otpInterval;
function resetOtpTimerRow() {
  const timerTxt = document.getElementById('otpTimerTxt');
  if (timerTxt && !timerTxt.querySelector('#otpSec')) timerTxt.innerHTML = 'ارسال مجدد تا <b id="otpSec">02:00</b>';
}
function startOtpTimer(secs) {
  clearInterval(otpInterval);
  const total = secs;
  const ring  = document.getElementById('otpRing');
  const circ  = 100.5;
  function tick() {
    const txt = document.getElementById('otpSec');
    if (!txt || !ring) { clearInterval(otpInterval); return; }
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    txt.textContent = `${m}:${s}`;
    ring.style.strokeDashoffset = circ * (1 - secs / total);
    if (secs <= 0) {
      clearInterval(otpInterval);
      document.getElementById('otpTimerTxt').innerHTML = '<button class="link-btn" onclick="sendOtp()">ارسال مجدد کد</button>';
    }
    secs--;
  }
  tick();
  otpInterval = setInterval(tick, 1000);
}

function confirmLogout() {
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">خروج از حساب</div>
    <p class="confirm-text">از حساب کاربری خود خارج می‌شوید. ادامه می‌دهید؟</p>
    <div class="sheet-actions">
      <button class="btn-danger" onclick="logout()">بله، خروج</button>
      <button class="btn-outline" onclick="logout(true)">خروج از همه دستگاه‌ها</button>
      <button class="btn-ghost" onclick="closeSheet()">انصراف</button>
    </div>`);
}
function logout(allDevices = false) {
  API.logout(!!allDevices).catch(() => {});
  clearToken();
  state.user = null;
  state.currentTab = null;
  hideSheet();
  history.replaceState({ auth:'login' }, '', location.pathname);
  showPage('page-login');
  setVal('phoneInput', '');
  document.getElementById('bellBadge').style.display = 'none';
}

/* ── App Init ────────────────────────────────────────────── */
let appBuilt = false;
async function initApp() {
  if (!appBuilt) {
    buildBottomNav();
    buildCatFilter();
    buildSortRow();
    buildCatGrid();
    appBuilt = true;
  }
  const cached = safeJson(localStorage.getItem('tbd_user'), null);
  if (cached && !state.user) { state.user = cached; applyUserToUI(cached); }
  try {
    const me = await API.getMe();
    state.user = me;
    localStorage.setItem('tbd_user', JSON.stringify(me));
    applyUserToUI(me);
  } catch (e) {
    if (!getToken()) return;       // session expired → already sent to login
  }
  restoreAdDraft();

  // Deep-link: /frontend/?tab=wallet etc.
  let tab = new URLSearchParams(location.search).get('tab');
  if (!TAB_SCREENS[tab] || (ADMIN_TABS.has(tab) && !state.user?.is_admin)) tab = 'home';
  history.replaceState({ tab:'home', depth:0 }, '', location.pathname);
  state.currentTab = null;
  goTab('home', { fromPop:true });
  if (tab !== 'home') goTab(tab);
}

function avatarHtml(u) {
  return u?.avatar_url ? `<img src="${esc(u.avatar_url)}" alt="" loading="lazy" onerror="this.remove()">` : esc((u?.name || 'ک').trim()[0] || 'ک');
}
function setBalances(u) {
  const amt = `<span class="money-mask">${numFa(u.balance)}</span><small>تومان</small>`;
  setEl('walletAvail',  amt);
  setEl('walletAvail2', amt);
  const lk = `<span class="money-mask">${numFa(u.locked)}</span>`;
  const pd = `<span class="money-mask">${numFa(u.pending)}</span>`;
  setEl('walletLocked', lk);  setEl('walletLocked2', lk);
  setEl('walletPending', pd); setEl('walletPending2', pd);
}
function applyUserToUI(u) {
  if (!u) return;
  setEl('topAvatar', avatarHtml(u));
  setBalances(u);

  setEl('statRep', numFa(u.reputation ?? 0) + '٪');
  if (u.today_earned !== undefined) setEl('statToday', numFa(u.today_earned) + ' <small>ت</small>');
  if (u.tasks_active !== undefined) setEl('statActive', numFa(u.tasks_active));

  setEl('profAva', avatarHtml(u));
  setEl('profName', esc(u.name || 'کاربر جدید'));
  setEl('profPhone', esc(u.phone || ''));
  setEl('profRep', 'اعتبار: ' + numFa(u.reputation ?? 0) + '٪');
  const lp = document.getElementById('profLevel');
  const level = String(u.level || 'Bronze');
  if (lp) { lp.textContent = level; lp.className = 'level-pill level-' + level.toLowerCase(); }
  const vipActive = !!u.is_vip;
  const pv = document.getElementById('profVip'); if (pv) pv.style.display = vipActive ? '' : 'none';
  setEl('vipTitle', vipActive ? 'اشتراک VIP فعال است' : 'ارتقا به VIP');
  setEl('vipSub', vipActive && u.vip_until ? 'اعتبار تا ' + fmtDate(u.vip_until) : 'کارمزد کمتر، اولویت بیشتر، پشتیبانی ویژه');
  setEl('vipBtn', vipActive ? 'تمدید' : 'ارتقا');
  setEl('psAds',    numFa(u.ads_count || 0));
  setEl('psTasks',  numFa(u.tasks_done || 0));
  setEl('psEarned', numFa(u.total_earned || 0) + ' <small>ت</small>');

  setVal('editName', u.name);
  setVal('editBio', u.bio);
  setVal('editSheba', u.sheba);
  setVal('editBankName', u.bank_name);
  setEl('inviteCode', esc(u.referral_code || '—'));

  const isAdmin = !!u.is_admin;
  const adminRow = document.getElementById('adminRow');
  if (adminRow) adminRow.style.display = isAdmin ? '' : 'none';
  const adminFull = document.getElementById('adminFullLinkRow');
  if (adminFull) adminFull.style.display = isAdmin ? '' : 'none';

  state.tfa = !!u.tfa_enabled;
  document.getElementById('tfaToggle')?.classList.toggle('on', state.tfa);

  if (Array.isArray(u.achievements)) renderAchievements(u.achievements);
  setBellBadge(Number(u.unread) || 0);
}
function setBellBadge(n) {
  const b = document.getElementById('bellBadge');
  if (!b) return;
  if (n > 0) { b.textContent = n > 9 ? '۹+' : numFa(n); b.style.display = ''; }
  else b.style.display = 'none';
}

/* ── Bottom Nav ──────────────────────────────────────────── */
const NAV_ITEMS = [
  { id:'home',    icon:`<svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z"/></svg>`, label:'خانه' },
  { id:'market',  icon:`<svg viewBox="0 0 24 24"><path d="M3 9l1.5-5h15L21 9"/><path d="M3 9h18v2a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0z"/><path d="M5 13v8h14v-8"/></svg>`, label:'بازار' },
  { id:'createad',icon:'fab', label:'آگهی' },
  { id:'wallet',  icon:`<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="15" rx="3"/><path d="M16 12.5h2M2 9h20"/></svg>`, label:'کیف‌پول' },
  { id:'profile', icon:`<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 10-16 0"/></svg>`, label:'پروفایل' },
];
function buildBottomNav() {
  const nav = document.getElementById('bottomNav');
  nav.innerHTML = '<span class="nav-indicator" aria-hidden="true"></span>' + NAV_ITEMS.map(item => {
    if (item.icon === 'fab') return `
      <button class="nav-btn nav-btn--fab" onclick="goTab('createad')" id="nav-createad" aria-label="ثبت آگهی جدید">
        <span class="fab-inner"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
      </button>`;
    return `
      <button class="nav-btn" id="nav-${item.id}" onclick="goTab('${item.id}')">
        ${item.icon}
        <span>${item.label}</span>
      </button>`;
  }).join('');
}
function moveNavIndicator() {
  const isAdmin = ADMIN_TABS.has(state.currentTab);
  const nav = document.getElementById(isAdmin ? 'adminNav' : 'bottomNav');
  if (!nav) return;
  const ind = nav.querySelector('.nav-indicator');
  const btn = nav.querySelector(`#nav-${CSS.escape(state.currentTab || '')}:not(.nav-btn--fab)`);
  if (!ind) return;
  if (!btn) { ind.classList.remove('on'); return; }
  const w = Math.min(btn.offsetWidth - 6, 72);
  ind.style.width = w + 'px';
  ind.style.left = '0px';
  ind.style.right = 'auto';
  ind.style.transform = `translateX(${btn.offsetLeft + (btn.offsetWidth - w) / 2}px)`;
  ind.classList.add('on');
}

/* ── Tab Navigation (with history + transitions) ─────────── */
const TAB_SCREENS = {
  home:'screen-home', market:'screen-market', createad:'screen-createad',
  wallet:'screen-wallet', notifs:'screen-notifs', profile:'screen-profile',
  activity:'screen-activity', support:'screen-support',
  'admin-dash':'screen-admin-dash','admin-ads':'screen-admin-ads',
  'admin-users':'screen-admin-users','admin-finance':'screen-admin-finance',
  'admin-settings':'screen-admin-settings','admin-tickets':'screen-admin-tickets',
};
const TAB_TITLES = {
  home:'خانه', market:'بازار تسک‌ها', createad:'ثبت آگهی جدید',
  wallet:'کیف‌پول', notifs:'اعلان‌ها', profile:'پروفایل',
  activity:'فعالیت‌های من', support:'پشتیبانی',
  'admin-dash':'داشبورد مدیریت', 'admin-ads':'بررسی آگهی‌ها',
  'admin-users':'کاربران', 'admin-finance':'مالی', 'admin-settings':'تنظیمات',
  'admin-tickets':'تیکت‌های پشتیبانی',
};
const TAB_ORDER = { home:0, market:1, createad:2, wallet:3, profile:4, notifs:5, activity:6, support:7,
  'admin-dash':10, 'admin-ads':11, 'admin-users':12, 'admin-finance':13, 'admin-tickets':14, 'admin-settings':15 };
const MAIN_TABS  = new Set(['home','market','createad','wallet','profile']);
const ADMIN_TABS = new Set(['admin-dash','admin-ads','admin-users','admin-finance','admin-settings','admin-tickets']);
const BACK_TABS  = new Set(['notifs','activity','support']);

let _backPending = null, _resolveBack = null;
function histDepth() { return Number(history.state?.depth) || 0; }
function tabUrl(tab) { return location.pathname + (tab && tab !== 'home' ? '?tab=' + tab : ''); }

function goTab(tab, opts = {}) {
  if (!TAB_SCREENS[tab]) tab = 'home';
  if (ADMIN_TABS.has(tab) && state.user && !state.user.is_admin) tab = 'home';
  // wait for a programmatic history.back() (sheet close) to settle first
  if (_backPending && !opts.fromPop) { _backPending.then(() => goTab(tab, opts)); return; }
  if (isSheetOpen()) hideSheet();

  const prev = state.currentTab;
  if (!opts.fromPop) {
    if (prev === tab) {                         // re-tap → scroll top & refresh
      window.scrollTo({ top:0, behavior: prefersReduced() ? 'auto' : 'smooth' });
      runLoader(tab);
      return;
    }
    const d = histDepth();
    if (tab === 'home' && d > 0) { history.go(-d); return; }   // popstate renders home
    const replace = (MAIN_TABS.has(tab) && MAIN_TABS.has(prev) && prev !== 'home') ||
                    (ADMIN_TABS.has(tab) && ADMIN_TABS.has(prev));
    if (replace) history.replaceState({ tab, depth:d }, '', tabUrl(tab));
    else history.pushState({ tab, depth:d + 1 }, '', tabUrl(tab));
  }
  if (prev) state.scrollPos[prev] = window.scrollY;
  state.currentTab = tab;

  const isAdmin = ADMIN_TABS.has(tab);
  document.getElementById('bottomNav').classList.toggle('hidden', isAdmin);
  document.getElementById('adminNav').classList.toggle('hidden', !isAdmin);
  document.getElementById('topbar').classList.toggle('has-back', BACK_TABS.has(tab) || (isAdmin && tab !== 'admin-dash'));

  const dir = prev == null ? '' : ((TAB_ORDER[tab] ?? 0) >= (TAB_ORDER[prev] ?? 0) ? 'from-left' : 'from-right');
  const target = document.getElementById(TAB_SCREENS[tab]);
  document.querySelectorAll('.screen.active').forEach(s => { if (s !== target) s.classList.remove('active', 'from-left', 'from-right'); });
  if (target && !target.classList.contains('active')) {
    target.classList.remove('from-left', 'from-right');
    if (dir) target.classList.add(dir);
    target.classList.add('active');
  }
  const restore = opts.fromPop ? (state.scrollPos[tab] || 0) : 0;
  window.scrollTo(0, restore);

  document.querySelectorAll('.nav-btn[id]').forEach(b => {
    const on = b.id === 'nav-' + tab;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  requestAnimationFrame(moveNavIndicator);

  setEl('topbarTitle', TAB_TITLES[tab] || '');
  setEl('topbarSub', isAdmin ? 'پنل مدیریت' : 'تبادل‌چی');
  runLoader(tab);
}
function runLoader(tab) {
  const loaders = {
    home:         loadHome,
    market:       renderMarket,
    createad:     () => { calcBudget(); requestAnimationFrame(moveTabIndicators); },
    wallet:       loadWallet,
    notifs:       loadNotifs,
    profile:      loadProfile,
    activity:     loadActivity,
    support:      loadSupport,
    'admin-dash': loadAdminDash,
    'admin-ads':  loadAdminAds,
    'admin-users':loadAdminUsers,
    'admin-finance':() => loadAdminFinance(state.finTab),
    'admin-settings':loadAdminSettings,
    'admin-tickets':loadAdminTickets,
  };
  loaders[tab]?.();
}
function goAdminTab(tab) { goTab('admin-' + tab); }

function onPopState(e) {
  const st = e.state || {};
  if (_resolveBack) { const r = _resolveBack; _resolveBack = null; _backPending = null; r(); return; }
  if (isSheetOpen()) { hideSheet(); return; }
  if (!getToken()) {
    clearInterval(otpInterval);
    showPage(st.auth === 'otp' && state.phone ? 'page-otp' : 'page-login');
    return;
  }
  if (!document.getElementById('page-app').classList.contains('active')) showPage('page-app');
  if (st.sheet) { history.back(); return; }        // forward into a closed sheet entry → skip
  const tab = st.tab || 'home';
  if (!st.tab) history.replaceState({ tab:'home', depth:0 }, '', location.pathname);
  goTab(tab, { fromPop:true });
}

/* ── Skeletons & states ──────────────────────────────────── */
function skelCards(n = 3, horizontal = false) {
  return Array.from({ length:n }, () => `
    <div class="skel-card${horizontal ? ' skel-h' : ''}" aria-hidden="true">
      <div class="skel-row"><span class="skel skel-ico"></span>
        <div class="skel-col"><span class="skel skel-line" style="width:80%"></span><span class="skel skel-line" style="width:45%;height:10px"></span></div></div>
      <div class="skel-row" style="justify-content:space-between"><span class="skel skel-line" style="width:90px;height:16px"></span><span class="skel skel-line" style="width:70px;height:8px"></span></div>
    </div>`).join('');
}
function skelRows(n = 4) {
  return Array.from({ length:n }, () => `
    <div class="skel-card" aria-hidden="true" style="padding:12px"><div class="skel-row"><span class="skel skel-ico" style="width:42px;height:42px"></span>
      <div class="skel-col"><span class="skel skel-line" style="width:70%"></span><span class="skel skel-line" style="width:35%;height:10px"></span></div>
      <span class="skel skel-line" style="width:56px;height:14px"></span></div></div>`).join('');
}
function loadingHtml() { return `<div class="loading"><div class="spinner"></div>در حال بارگذاری…</div>`; }
function errorHtml(msg, retry) {
  return `<div class="empty-state"><div class="empty-state-ico">⚠️</div><div class="empty-state-title">خطا در دریافت اطلاعات</div><div class="empty-state-sub">${esc(msg)}</div>${retry ? `<button class="btn-outline sm" style="margin-top:14px" onclick="${retry}">تلاش دوباره</button>` : ''}</div>`;
}
function emptyState(ico, title, sub, cta) {
  return `<div class="empty-state"><div class="empty-state-ico">${ico}</div><div class="empty-state-title">${title}</div>${sub ? `<div class="empty-state-sub">${sub}</div>` : ''}${cta ? `<button class="btn-primary sm" onclick="${cta.on}">${cta.label}</button>` : ''}</div>`;
}

/* ── HOME ────────────────────────────────────────────────── */
let homeSeq = 0;
function loadHome() {
  const seq = ++homeSeq;
  const hl = document.getElementById('homeAdList');
  if (hl && !hl.children.length) hl.innerHTML = skelCards(3);
  const ul = document.getElementById('urgentList');
  if (ul && !ul.children.length) ul.innerHTML = skelCards(2, true);
  const pl = document.getElementById('pinnedList');
  if (pl && !pl.children.length) pl.innerHTML = skelCards(2, true);

  API.getUrgent().then(r => { if (seq === homeSeq) renderUrgentStrip(r.data || []); })
    .catch(() => { if (seq === homeSeq) renderUrgentStrip([]); });
  API.getPinned().then(r => { if (seq === homeSeq) renderPinnedStrip(r.data || []); })
    .catch(() => { if (seq === homeSeq) renderPinnedStrip([]); });
  API.getAds({ sort:'new', page:1 }).then(r => { if (seq === homeSeq) renderHomeAds((r.data || []).slice(0, 6), r.total); })
    .catch(e => { if (seq === homeSeq && hl) hl.innerHTML = errorHtml(e.message, 'loadHome()'); });

  API.getMe().then(me => {
    state.user = me;
    localStorage.setItem('tbd_user', JSON.stringify(me));
    applyUserToUI(me);
    if (me.today_earned === undefined || me.tasks_active === undefined) loadHomeTaskStats();
  }).catch(() => {});
}
function loadHomeTaskStats() {
  API.getMyTasks().then(r => {
    const list = r.data || [];
    setEl('statActive', numFa(list.filter(t => t.status === 'progress').length));
    const today = new Date(); const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const earned = list.filter(t => t.status === 'done' && String(t.updated_at || '').startsWith(ymd)).reduce((s, t) => s + (Number(t.reward_paid) || 0), 0);
    setEl('statToday', numFa(earned) + ' <small>ت</small>');
  }).catch(() => {});
}
function renderUrgentStrip(ads) {
  const el = document.getElementById('urgentList');
  if (!el) return;
  document.getElementById('urgentBlock')?.classList.toggle('empty', !ads.length);
  el.innerHTML = ads.length ? ads.map(a => adCardHtml(a, true)).join('') : '';
}
function renderPinnedStrip(ads) {
  const el = document.getElementById('pinnedList');
  if (!el) return;
  document.getElementById('pinnedBlock')?.classList.toggle('empty', !ads.length);
  el.innerHTML = ads.length ? ads.map(a => adCardHtml(a, true)).join('') : '';
}
function renderHomeAds(ads, total) {
  setEl('homeAdCount', total ? numFa(total) : '');
  const el = document.getElementById('homeAdList');
  if (!el) return;
  el.innerHTML = ads.length
    ? ads.map(a => adCardHtml(a)).join('') + (Number(total) > ads.length ? `<button class="btn-outline" onclick="goTab('market')">مشاهده همه در بازار</button>` : '')
    : emptyState('📭', 'هنوز آگهی فعالی نیست', 'اولین نفری باش که درخواست ثبت می‌کند', { label:'ثبت آگهی', on:"goTab('createad')" });
}

/* ── MARKET ──────────────────────────────────────────────── */
let marketDebounce, marketSeq = 0;
function renderMarket() {
  clearTimeout(marketDebounce);
  const el = document.getElementById('marketList');
  if (el && !el.querySelector('.skel-card')) el.innerHTML = skelCards(4);
  marketDebounce = setTimeout(_renderMarket, 280);
}
function marketParams(page) {
  const q = (document.getElementById('searchInput')?.value || '').trim();
  const p = { cat: state.marketCat, sort: state.marketSub === 'urgent' ? 'urgent' : state.marketSort, page };
  if (q) p.q = q;
  if (state.marketSub === 'saved') p.bookmarked = 1;
  return p;
}
function filterMarket(list) {
  if (state.marketSub === 'cash')   return list.filter(a => a.reward_type === 'cash' || a.reward_type === 'both');
  if (state.marketSub === 'swap')   return list.filter(a => a.reward_type === 'swap' || a.reward_type === 'both');
  if (state.marketSub === 'urgent') return list.filter(a => Number(a.is_urgent) === 1);
  return list;
}
async function _renderMarket() {
  const seq = ++marketSeq;
  const el = document.getElementById('marketList');
  state.marketPage = 1;
  try {
    const res = await API.getAds(marketParams(1));
    if (seq !== marketSeq) return;
    (res.data || []).forEach(a => syncBookmark(a));
    const list = filterMarket(res.data || []);
    const serverSide = state.marketSub === 'all' || state.marketSub === 'saved';
    setEl('marketCount', numFa(serverSide ? (res.total ?? list.length) : list.length));
    state.marketPages = res.pages || 1;
    if (el) el.innerHTML = list.length
      ? list.map(a => adCardHtml(a)).join('') + loadMoreBtn(state.marketPages > 1 && serverSide)
      : (state.marketSub === 'saved'
          ? emptyState('🔖', 'هنوز آگهی‌ای نشان نکرده‌اید', 'روی آیکن نشان در هر آگهی بزنید تا اینجا ذخیره شود')
          : emptyState('🔍', 'نتیجه‌ای یافت نشد', 'فیلترها را تغییر دهید یا عبارت دیگری جستجو کنید'));
  } catch (e) {
    if (seq === marketSeq && el) el.innerHTML = errorHtml(e.message, 'renderMarket()');
  }
}
function loadMoreBtn(show) {
  return show ? `<button class="btn-outline" id="loadMoreAds" onclick="loadMoreAds()">نمایش بیشتر</button>` : '';
}
const loadMoreAds = lockable(async function () {
  const btn = document.getElementById('loadMoreAds');
  const next = state.marketPage + 1;
  try {
    const res = await API.getAds(marketParams(next));
    state.marketPage = next;
    (res.data || []).forEach(a => syncBookmark(a));
    const html = filterMarket(res.data || []).map(a => adCardHtml(a)).join('');
    btn?.remove();
    document.getElementById('marketList')?.insertAdjacentHTML('beforeend', html + loadMoreBtn(next < (res.pages || 1)));
  } catch (e) { toast(e.message, 'error'); }
});

function buildCatFilter() {
  const el = document.getElementById('catFilter');
  if (!el) return;
  const all = [{ val:'all', label:'همه', icon:'✨' }, ...CATS];
  el.innerHTML = all.map(c => `
    <button class="cat-chip${c.val === state.marketCat ? ' active' : ''}" data-cat="${c.val}" onclick="setMarketCat('${c.val}')">
      <span>${c.icon}</span>${c.label}
    </button>`).join('');
}
function buildSortRow() {
  const el = document.getElementById('sortRow');
  if (!el) return;
  el.innerHTML = SORT_OPTIONS.map(s => `
    <button class="sort-btn${s.val === state.marketSort ? ' active' : ''}" data-sort="${s.val}" onclick="setMarketSort('${s.val}')">${s.label}</button>`).join('');
}
function setMarketCat(cat) {
  state.marketCat = cat;
  state.marketPage = 1;
  document.querySelectorAll('#catFilter .cat-chip').forEach(b => {
    const on = b.dataset.cat === cat;
    b.classList.toggle('active', on);
    if (on) b.scrollIntoView({ block:'nearest', inline:'center', behavior: prefersReduced() ? 'auto' : 'smooth' });
  });
  if (state.currentTab === 'market') renderMarket();
}
function setMarketSort(sort) {
  state.marketSort = sort;
  state.marketPage = 1;
  document.querySelectorAll('#sortRow .sort-btn').forEach(b => b.classList.toggle('active', b.dataset.sort === sort));
  renderMarket();
}
function setMarketSub(sub) {
  state.marketSub = sub;
  document.querySelectorAll('#marketSubFilter .sub-filter-pill').forEach(b => b.classList.toggle('active', b.dataset.sub === sub));
  if (state.currentTab === 'market') renderMarket();
}
function syncBookmark(a) {
  if (a && a.is_bookmarked !== undefined) {
    const id = Number(a.id);
    if (Number(a.is_bookmarked) > 0 || a.is_bookmarked === true) state.bookmarks.add(id); else state.bookmarks.delete(id);
  }
}
function persistBookmarks() { localStorage.setItem('tbd_bookmarks', JSON.stringify([...state.bookmarks])); }
function toggleBookmark(e, adId) {
  e?.stopPropagation?.();
  const id = Number(adId);
  const on = !state.bookmarks.has(id);
  if (on) state.bookmarks.add(id); else state.bookmarks.delete(id);
  persistBookmarks();
  document.querySelectorAll(`.bookmark-btn[data-id="${id}"]`).forEach(b => b.classList.toggle('active', on));
  toast(on ? 'به نشان‌شده‌ها اضافه شد' : 'از نشان‌شده‌ها حذف شد', on ? 'success' : '');
  API.toggleBookmark(id).then(r => {
    if (r && typeof r.bookmarked === 'boolean' && r.bookmarked !== on) {
      if (r.bookmarked) state.bookmarks.add(id); else state.bookmarks.delete(id);
      persistBookmarks();
      document.querySelectorAll(`.bookmark-btn[data-id="${id}"]`).forEach(b => b.classList.toggle('active', r.bookmarked));
    }
  }).catch(() => {});
  if (state.currentTab === 'market' && state.marketSub === 'saved') renderMarket();
}

// Home category tiles
function buildCatFilter2() {
  const el = document.getElementById('homeCats');
  if (!el) return;
  el.innerHTML = CATS.map(c => `
    <button class="cat-chip" onclick="state.marketCat='${c.val}';buildCatFilter();goTab('market')">
      <span class="cc-ico">${c.icon}</span>${c.label}
    </button>`).join('');
}

/* ── AD CARD HTML ────────────────────────────────────────── */
function catOf(v) { return CATS.find(c => c.val === v) || CATS[CATS.length - 1]; }
function adCardHtml(a, isH = false) {
  const cat   = catOf(a.category);
  const need  = Number(a.need) || 1, done = Number(a.done) || 0;
  const prog  = Math.min(100, Math.round((done / need) * 100));
  const remain= Math.max(0, need - done);
  const swap  = a.reward_type === 'swap';
  const reward= !swap ? `<span class="grad-text">${numFa(a.reward_amount)}</span> <small>تومان / نفر</small>` : `<span class="grad-text">تبادلی</span>`;
  const isSaved = state.bookmarks.has(Number(a.id));
  const pinned = Number(a.is_pinned) === 1, urgent = Number(a.is_urgent) === 1;
  const cls   = ['ad-card', isH ? 'ad-card-h' : '', pinned ? 'pinned' : '', urgent ? 'urgent' : ''].filter(Boolean).join(' ');
  const badges = [
    urgent ? '<span class="tag tag-urgent">🔥 فوری</span>' : '',
    pinned ? '<span class="tag tag-pin">📌 ویژه</span>' : '',
    a.reward_type === 'both' ? '<span class="tag tag-swap">+ تبادل</span>' : '',
  ].join('');
  return `
<div class="${cls}" onclick="openAdDetail(${Number(a.id)})" role="button" tabindex="0">
  <div class="ad-card-head">
    <div class="ad-cat-icon" style="background:${cat.color}22;color:${cat.color}">${cat.icon}</div>
    <div class="ad-card-info">
      <div class="ad-card-title">${esc(a.title)}</div>
      <div class="ad-card-owner">
        <span>${esc(a.owner_name || 'ناشناس')}</span>
        <span class="ad-card-rep">★ ${numFa(a.owner_rep ?? 60)}٪</span>
      </div>
      ${badges.trim() ? `<div class="ad-badges">${badges}</div>` : ''}
    </div>
    <button class="bookmark-btn${isSaved ? ' active' : ''}" data-id="${Number(a.id)}" onclick="toggleBookmark(event,${Number(a.id)})" aria-label="نشان کردن">${ICON_BOOKMARK}</button>
  </div>
  <div class="ad-card-foot">
    <div class="ad-reward">${reward}</div>
    <div class="ad-meta">
      <div class="ad-prog">
        <span>${numFa(remain)} نفر مانده</span>
        <div class="ad-prog-bar"><div class="ad-prog-fill" style="width:${prog}%"></div></div>
      </div>
      <span class="tag tag-verify">${verifyLabel(a.verify_method)}</span>
    </div>
  </div>
</div>`;
}
function verifyLabel(m) { return ({ auto:'خودکار', screenshot:'اسکرین‌شات', code:'کد', manual:'دستی' })[m] || '—'; }

const openAdDetail = lockable(async function (id) {
  try {
    const ad = await API.getAd(id);
    syncBookmark(ad);
    const cat = catOf(ad.category);
    const myTask = ad.my_task || null;
    const isOwn  = Number(ad.owner_id) === Number(state.user?.id);
    const isFull = Number(ad.done) >= Number(ad.need);
    const canStart = !myTask && !isOwn && !isFull && ad.status === 'approved';
    const linkUrl  = safeUrl(ad.link);
    const swapUrl  = safeUrl(ad.swap_link);
    const canResubmit = myTask && (myTask.status === 'progress' || myTask.status === 'rejected');
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="detail-head">
        <div class="ad-cat-icon" style="background:${cat.color}22;color:${cat.color}">${cat.icon}</div>
        <div style="min-width:0">
          <div class="detail-title">${esc(ad.title)}</div>
          <div class="detail-sub">${esc(ad.owner_name || 'ناشناس')} · اعتبار ${numFa(ad.owner_rep ?? 0)}٪${ad.approval_rate !== undefined ? ' · نرخ تایید ' + numFa(ad.approval_rate) + '٪' : ''}</div>
        </div>
      </div>
      ${ad.description ? `<p class="detail-desc">${esc(ad.description)}</p>` : ''}
      <div class="info-grid">
        ${infoBox('💰', 'پاداش', ad.reward_type !== 'swap' ? numFa(ad.reward_amount) + ' تومان' : 'تبادلی')}
        ${infoBox('👥', 'ظرفیت باقی‌مانده', numFa(Math.max(0, Number(ad.need) - Number(ad.done))) + ' از ' + numFa(ad.need))}
        ${infoBox('✅', 'روش تایید', verifyLabel(ad.verify_method))}
        ${infoBox('📂', 'دسته', cat.label)}
      </div>
      <div class="sheet-actions">
        ${linkUrl ? `<a href="${esc(linkUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline">🔗 باز کردن لینک</a>` : ''}
        ${swapUrl && !isOwn ? `<a href="${esc(swapUrl)}" target="_blank" rel="noopener noreferrer" class="btn-outline">🔄 لینک تبادل کارفرما</a>` : ''}
        ${myTask ? `<div class="status-banner">وضعیت شما: ${taskStatusLabel(myTask.status)}</div>` : ''}
        ${canResubmit ? `<button class="btn-primary" onclick="openSubmitTask(${Number(ad.id)},${Number(myTask.id)},'${esc(ad.verify_method)}')">${myTask.status === 'rejected' ? 'ارسال مجدد مدرک' : 'ارسال مدرک انجام تسک'}</button>` : ''}
        ${canStart ? `<button class="btn-primary" onclick="startTask(${Number(ad.id)})">شروع این تسک</button>` : ''}
        ${isFull && !isOwn ? `<div class="status-banner muted">⛔ ظرفیت این آگهی تکمیل شده است</div>` : ''}
        ${!isOwn && !myTask && !isFull && ad.status !== 'approved' ? `<div class="status-banner muted">این آگهی در حال حاضر فعال نیست</div>` : ''}
        ${isOwn ? `
          <div class="status-banner own">این آگهی متعلق به شماست · ${adStatusLabel(ad.status)}</div>
          <div class="row">
            ${['approved', 'paused'].includes(ad.status) ? `<button class="btn-outline sm" style="width:100%" onclick="toggleAdStatus(${Number(ad.id)})">${ad.status === 'approved' ? '⏸ توقف موقت' : '▶️ فعال‌سازی'}</button>` : '<span></span>'}
            ${!['completed', 'cancelled', 'rejected'].includes(ad.status) ? `<button class="btn-danger sm" style="width:100%" onclick="confirmCancelAd(${Number(ad.id)})">لغو و استرداد</button>` : ''}
          </div>` : `
          <button class="report-link" onclick="openReportSheet('ad',${Number(ad.id)})">🚩 گزارش تخلف آگهی</button>`}
      </div>
    `);
  } catch (e) { toast(e.message, 'error'); }
});

const toggleAdStatus = lockable(async function (adId) {
  try {
    const r = await API.toggleAdStatus(adId);
    toast(r.status === 'paused' ? 'آگهی متوقف شد' : 'آگهی دوباره فعال شد', 'success');
    closeSheet();
    if (state.currentTab === 'activity') loadMyAds();
  } catch (e) { toast(e.message, 'error'); }
});
function confirmCancelAd(adId) {
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">لغو آگهی</div>
    <p class="confirm-text">آگهی لغو و بودجه باقی‌مانده به کیف‌پول شما بازگردانده می‌شود. این کار قابل بازگشت نیست.</p>
    <div class="sheet-actions">
      <button class="btn-danger" onclick="cancelAd(${Number(adId)})">بله، لغو شود</button>
      <button class="btn-ghost" onclick="closeSheet()">انصراف</button>
    </div>`);
}
const cancelAd = lockable(async function (adId) {
  try {
    const r = await API.toggleAdStatus(adId, { action:'cancel' });
    toast('آگهی لغو شد' + (r.refunded ? ' · ' + numFa(r.refunded) + ' تومان بازگشت' : ''), 'success');
    closeSheet();
    if (state.currentTab === 'activity') loadMyAds();
    refreshMe();
  } catch (e) { toast(e.message, 'error'); }
});

function infoBox(ico, label, val) {
  return `<div class="info-box"><div class="ib-ico">${ico}</div><div class="ib-lbl">${label}</div><div class="ib-val">${val}</div></div>`;
}

const startTask = lockable(async function (adId) {
  try {
    await API.startTask(adId);
    closeSheet();
    toast('تسک شروع شد! لینک را باز کنید و سپس مدرک را ارسال کنید.', 'success');
    state.actTab = 'tasks';
    goTab('activity');
  } catch (e) { toast(e.message, 'error'); }
});

function openSubmitTask(adId, taskId, method) {
  const render = (m) => openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">ارسال مدرک انجام تسک</div>
    ${m === 'code' ? `<div class="field-row"><label for="proofCode">کد تایید تسک</label>
      <input class="inp ltr" id="proofCode" maxlength="40" placeholder="کدی که در مقصد دیدید" autocomplete="off"></div>` : ''}
    <div class="field-row"><label for="proofUrl">لینک اسکرین‌شات / مدرک ${m === 'screenshot' ? '' : '(اختیاری)'}</label>
      <input class="inp ltr" id="proofUrl" type="url" inputmode="url" placeholder="https://..."></div>
    <div class="field-row"><label for="doerNote">توضیح ${m === 'screenshot' ? '(یا لینک بالا)' : '(اختیاری)'}</label>
      <textarea class="inp" id="doerNote" rows="2" maxlength="400" placeholder="مثلاً نام کاربری که با آن عضو شدید…"></textarea></div>
    <button class="btn-primary" onclick="submitTask(${Number(adId)},${Number(taskId)},'${esc(m || '')}')">ارسال و انتظار برای تایید</button>
  `);
  if (method) { render(method); return; }
  API.getAd(adId).then(ad => render(ad.verify_method)).catch(() => render(''));
}
const submitTask = lockable(async function (adId, taskId, method) {
  const proofUrl = (document.getElementById('proofUrl')?.value || '').trim();
  const note = (document.getElementById('doerNote')?.value || '').trim();
  const code = faToEn((document.getElementById('proofCode')?.value || '').trim());
  if (proofUrl && !safeUrl(proofUrl)) { toast('لینک مدرک باید با http:// یا https:// شروع شود', 'error'); return; }
  if (method === 'code' && !code) { toast('کد تایید را وارد کنید', 'error'); return; }
  if (method === 'screenshot' && !proofUrl && !note) { toast('لینک اسکرین‌شات یا توضیح مدرک را وارد کنید', 'error'); return; }
  try {
    const r = await API.submitTask(adId, taskId, { proof_url: proofUrl, doer_note: note, proof_code: code || undefined });
    closeSheet();
    toast(r?.auto_approved || r?.status === 'done' ? 'تسک تایید و پاداش واریز شد! 🎉' : 'مدرک ارسال شد؛ منتظر تایید کارفرما باشید.', 'success');
    if (state.currentTab === 'activity') loadActivity();
  } catch (e) { toast(e.message, 'error'); }
});

/* ── CREATE AD ───────────────────────────────────────────── */
function buildCatGrid() {
  const el = document.getElementById('catSelectGrid');
  if (!el) return;
  el.innerHTML = CATS.map(c => `
    <button class="cat-tile" data-cat="${c.val}" onclick="selectAdCat('${c.val}')">
      <span class="cat-tile-ico">${c.icon}</span>
      <span class="cat-tile-lbl">${c.label}</span>
    </button>`).join('');
  document.querySelectorAll('#verifySegs .seg-btn').forEach(b => b.addEventListener('click', () => setVerifyMethod(b.dataset.val)));
  document.querySelectorAll('#swapTypeSegs .seg-btn').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#swapTypeSegs .seg-btn').forEach(x => x.classList.toggle('active', x === b));
    state.adSwapType = b.dataset.val;
  }));
}
function setVerifyMethod(v) {
  state.adVerifyMethod = v;
  document.querySelectorAll('#verifySegs .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.val === v));
  const w = document.getElementById('secretCodeWrap');
  if (w) w.style.display = v === 'code' ? '' : 'none';
  calcBudget();
}
function selectAdCat(cat) {
  document.querySelectorAll('.cat-tile').forEach(t => t.classList.toggle('active', t.dataset.cat === cat));
  state.adCat = cat;
  calcBudget();
}
function setRewardType(type) {
  state.adRewardType = type;
  document.querySelectorAll('.reward-card').forEach(c => c.classList.toggle('active', c.dataset.type === type));
  document.getElementById('cashSection').style.display = type !== 'swap' ? '' : 'none';
  document.getElementById('swapSection').style.display = type === 'swap' || type === 'both' ? '' : 'none';
  calcBudget();
}
function togglePromote(key) {
  state.adPromo[key] = !state.adPromo[key];
  const K = key[0].toUpperCase() + key.slice(1);
  document.getElementById('pro' + K)?.classList.toggle('selected', state.adPromo[key]);
  document.getElementById('ck' + K)?.classList.toggle('checked', state.adPromo[key]);
  calcBudget();
}
function vipFeeDiscount() {
  const u = state.user;
  if (!u?.is_vip) return 0;
  const plan = (state.cfg.vip_plans || []).find(p => p.code === u.vip_plan);
  return plan ? Number(plan.fee_discount_pct) || 0 : 0;
}
function calcBudget() {
  const need   = parseNum(document.getElementById('adNeed')?.value);
  const reward = parseNum(document.getElementById('rewardAmt')?.value);
  const budget = state.adRewardType !== 'swap' ? need * reward : 0;
  const c = state.cfg;
  const promote = (state.adPromo.pin ? c.pin_price : 0) + (state.adPromo.urgent ? c.urgent_price : 0) + (state.adPromo.push ? c.push_price : 0);
  const disc   = vipFeeDiscount();
  const fee    = Math.max(0, Math.round(c.ad_fee * (100 - disc) / 100));
  const total  = fee + budget + promote;
  setEl('budgetTotal', numFa(budget) + ' تومان');
  setEl('sumFee',     disc ? `<s style="opacity:.5;font-weight:500">${numFa(c.ad_fee)}</s> ${numFa(fee)} ت` : numFa(fee) + ' ت');
  setEl('sumBudget',  numFa(budget) + ' ت');
  setEl('sumPromote', numFa(promote) + ' ت');
  setEl('sumTotal',   numFa(total) + ' ت');
  setEl('pricePin',    numFa(c.pin_price) + ' ت');
  setEl('priceUrgent', numFa(c.urgent_price) + ' ت');
  setEl('pricePush',   numFa(c.push_price) + ' ت');
  const bal = Number(state.user?.balance);
  setEl('sumNote', disc ? `👑 ${numFa(disc)}٪ تخفیف کارمزد VIP اعمال شد` : '');
  if (!isNaN(bal) && state.user && total > bal) setEl('sumNote', `⚠️ موجودی کیف‌پول (${numFa(bal)} ت) کافی نیست؛ ابتدا شارژ کنید.`);

  const catObj = CATS.find(x => x.val === state.adCat);
  setEl('prevTitle', esc(document.getElementById('adTitle')?.value.trim() || '—'));
  setEl('prevCatVerify', (catObj ? catObj.label : '—') + ' · ' + verifyLabel(state.adVerifyMethod));
  const rLbl = state.adRewardType === 'swap' ? 'تبادلی' : numFa(reward) + ' ت' + (state.adRewardType === 'both' ? ' + تبادل' : '');
  setEl('prevCapReward', numFa(need) + ' نفر · ' + rLbl);
  saveAdDraft();
}
function saveAdDraft() {
  const title = document.getElementById('adTitle')?.value || '';
  if (!title && !state.adCat) return;
  localStorage.setItem('tbd_ad_draft', JSON.stringify({
    cat: state.adCat,
    title,
    link: document.getElementById('adLink')?.value || '',
    need: document.getElementById('adNeed')?.value || '',
    desc: document.getElementById('adDesc')?.value || '',
    rewardAmt: document.getElementById('rewardAmt')?.value || '',
    verify: state.adVerifyMethod,
    rewardType: state.adRewardType,
  }));
}
function restoreAdDraft() {
  const d = safeJson(localStorage.getItem('tbd_ad_draft'), null);
  if (!d || (!d.title && !d.cat)) return;
  setVal('adTitle', d.title); setVal('adLink', d.link); setVal('adNeed', d.need);
  setVal('adDesc', d.desc); setVal('rewardAmt', d.rewardAmt);
  if (d.cat) selectAdCat(d.cat);
  if (d.verify) setVerifyMethod(d.verify);
  if (d.rewardType) setRewardType(d.rewardType);
  const b = document.getElementById('draftBanner');
  if (b) b.style.display = '';
}
function clearAdDraft() {
  localStorage.removeItem('tbd_ad_draft');
  const b = document.getElementById('draftBanner');
  if (b) b.style.display = 'none';
  resetAdForm();
  toast('پیش‌نویس حذف شد');
}
function adGoStep(step) {
  if (step > 1) {
    if (!state.adCat) { toast('دسته‌بندی را انتخاب کنید', 'error'); return adGoStep(1); }
    const title = document.getElementById('adTitle').value.trim();
    if (title.length < 4) { toast('عنوان باید حداقل ۴ کاراکتر باشد', 'error'); shake('adTitle'); return; }
    const link = document.getElementById('adLink').value.trim();
    if (!safeUrl(link)) { toast('لینک معتبر با http:// یا https:// وارد کنید', 'error'); shake('adLink'); return; }
    if (parseNum(document.getElementById('adNeed').value) < 1) { toast('تعداد نفرات را وارد کنید', 'error'); shake('adNeed'); return; }
    if (state.adVerifyMethod === 'code' && (document.getElementById('adSecretCode')?.value.trim().length || 0) < 2) {
      toast('برای تایید با کد، کد مخفی (حداقل ۲ کاراکتر) را وارد کنید', 'error'); shake('adSecretCode'); return;
    }
  }
  if (step > 2) {
    if (state.adRewardType !== 'swap' && parseNum(document.getElementById('rewardAmt').value) < 1000) {
      toast('حداقل پاداش نقدی هر نفر ۱٬۰۰۰ تومان است', 'error'); shake('rewardAmt'); return;
    }
    if (state.adRewardType !== 'cash' && !safeUrl(document.getElementById('swapLink').value.trim())) {
      toast('لینک رفرال معتبر خود را برای تبادل وارد کنید', 'error'); shake('swapLink'); return;
    }
  }
  const prev = state.adStep;
  state.adStep = step;
  [1, 2, 3].forEach(i => {
    const p = document.getElementById('adStep' + i);
    if (!p) return;
    p.style.display = i === step ? '' : 'none';
    if (i === step && prev !== step) { p.classList.remove('fwd', 'back'); void p.offsetWidth; p.classList.add(step > prev ? 'fwd' : 'back'); }
  });
  ['ws1', 'ws2', 'ws3'].forEach((id, i) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('active', i + 1 === step);
    el.classList.toggle('done', i + 1 < step);
  });
  document.querySelectorAll('#wizardSteps .wizard-line').forEach((l, i) => l.classList.toggle('done', i + 1 < step));
  calcBudget();
  if (prev !== step && state.currentTab === 'createad') window.scrollTo({ top:0, behavior: prefersReduced() ? 'auto' : 'smooth' });
}
const submitAd = lockable(async function () {
  if (!state.user) return;
  const payload = {
    category:      state.adCat,
    title:         document.getElementById('adTitle').value.trim(),
    description:   document.getElementById('adDesc').value.trim(),
    link:          document.getElementById('adLink').value.trim(),
    need:          parseNum(document.getElementById('adNeed').value) || 1,
    reward_type:   state.adRewardType,
    reward_amount: state.adRewardType === 'swap' ? 0 : parseNum(document.getElementById('rewardAmt')?.value),
    swap_link:     state.adRewardType === 'cash' ? null : (document.getElementById('swapLink')?.value.trim() || null),
    swap_type:     state.adSwapType,
    verify_method: state.adVerifyMethod,
    secret_code:   state.adVerifyMethod === 'code' ? document.getElementById('adSecretCode')?.value.trim() : undefined,
    pin:           state.adPromo.pin,
    urgent:        state.adPromo.urgent,
    push:          state.adPromo.push,
  };
  try {
    const res = await API.createAd(payload);
    localStorage.removeItem('tbd_ad_draft');
    document.getElementById('draftBanner').style.display = 'none';
    toast('آگهی ثبت شد و در انتظار تایید مدیریت است' + (res.total_cost !== undefined ? ' · هزینه: ' + numFa(res.total_cost) + ' ت' : ''), 'success');
    resetAdForm();
    refreshMe();
    state.actTab = 'ads';
    goTab('activity');
  } catch (e) { toast(e.message, 'error'); }
});
function resetAdForm() {
  ['adTitle', 'adLink', 'adNeed', 'adDesc', 'rewardAmt', 'swapLink', 'adSecretCode'].forEach(id => setVal(id, ''));
  state.adCat = null;
  state.adPromo = { pin:false, urgent:false, push:false };
  document.querySelectorAll('.cat-tile').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.promote-item').forEach(t => t.classList.remove('selected'));
  document.querySelectorAll('.pro-check').forEach(t => t.classList.remove('checked'));
  setVerifyMethod('auto');
  setRewardType('cash');
  adGoStep(1);
}

/* ── WALLET ──────────────────────────────────────────────── */
function refreshMe() {
  return API.getMe().then(me => { state.user = me; localStorage.setItem('tbd_user', JSON.stringify(me)); applyUserToUI(me); return me; }).catch(() => null);
}
async function loadWallet() {
  if (state.user) setBalances(state.user);
  const el = document.getElementById('txList');
  if (el && !state.savedTxs.length) el.innerHTML = skelRows(5);
  refreshMe();
  API.getTransactions().then(res => {
    state.savedTxs = res.data || [];
    renderTxList();
  }).catch(e => { if (el) el.innerHTML = errorHtml(e.message, 'loadWallet()'); });

  const wEl = document.getElementById('withdrawListMine');
  API.getWithdrawals().then(w => {
    const list = w.data || [];
    document.getElementById('withdrawBlock').style.display = list.length ? '' : 'none';
    if (!wEl) return;
    wEl.innerHTML = list.slice(0, 5).map(x => {
      const st = { wait:['lock', '⏳', 'در انتظار پرداخت'], paid:['in', '✅', 'پرداخت شد'], rejected:['out', '❌', 'رد شد'] }[x.status] || ['lock', '⏳', x.status];
      return `<div class="tx-item">
        <div class="tx-icon ${st[0]}">${st[1]}</div>
        <div class="tx-info">
          <div class="tx-desc">برداشت به ${esc(x.bank_name || 'حساب بانکی')}</div>
          <div class="tx-date">${st[2]}${x.tracking_ref ? ' · پیگیری: ' + esc(x.tracking_ref) : ''} · ${timeAgo(x.created_at)}</div>
        </div>
        <div class="tx-amount ${st[0]}">${numFa(x.amount)} ت</div>
      </div>`;
    }).join('');
  }).catch(() => { document.getElementById('withdrawBlock').style.display = 'none'; });
}
function applyWalletFromUser(u) { setBalances(u); }
function setTxFilter(f) {
  state.txFilter = f;
  document.querySelectorAll('#txSubFilter .sub-filter-pill').forEach(b => b.classList.toggle('active', b.dataset.tx === f));
  renderTxList();
}
function renderTxList() {
  const el = document.getElementById('txList');
  if (!el) return;
  let list = state.savedTxs || [];
  if (state.txFilter === 'in')   list = list.filter(t => Number(t.amount) > 0 && t.type !== 'unlock');
  if (state.txFilter === 'out')  list = list.filter(t => Number(t.amount) < 0 && t.type !== 'lock');
  if (state.txFilter === 'lock') list = list.filter(t => t.type === 'lock' || t.type === 'unlock' || t.type === 'refund');
  el.innerHTML = list.length
    ? list.map(tx => {
        const amt = Number(tx.amount) || 0;
        const cls = tx.type === 'lock' ? 'lock' : (amt > 0 ? 'in' : 'out');
        const sign = amt > 0 ? '+' : (amt < 0 ? '−' : '');
        return `<div class="tx-item">
          <div class="tx-icon ${cls}">${TX_ICONS[tx.type] || '💫'}</div>
          <div class="tx-info">
            <div class="tx-desc">${esc(tx.description || tx.type)}</div>
            <div class="tx-date">${timeAgo(tx.created_at)}</div>
          </div>
          <div class="tx-amount ${cls}">${sign}${numFa(Math.abs(amt))} ت</div>
        </div>`;
      }).join('')
    : emptyState('💸', state.txFilter === 'all' ? 'هنوز تراکنشی ندارید' : 'تراکنشی در این فیلتر نیست', state.txFilter === 'all' ? 'با شارژ کیف‌پول یا انجام تسک شروع کنید' : '');
}

function openCharge() {
  const presets = [50000, 100000, 200000, 500000];
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">💳 شارژ کیف‌پول</div>
    <div class="field-row"><label for="chargeAmt">مبلغ (تومان)</label>
      <input class="inp ltr" id="chargeAmt" inputmode="numeric" placeholder="50,000" oninput="fmtNumInput(this);amountWords(this,'chargeWords')" onkeydown="if(event.key==='Enter')doCharge()"></div>
    <div class="amount-words" id="chargeWords"></div>
    <div class="preset-row">
      ${presets.map(v => `<button class="preset-btn" onclick="setAmount('chargeAmt',${v},'chargeWords')">${numFa(v / 1000)} هزار</button>`).join('')}
    </div>
    <button class="btn-primary" onclick="doCharge()">پرداخت با زرین‌پال</button>
    <p class="sheet-note">حداقل ${numFa(state.cfg.min_charge || 10000)} تومان · پرداخت امن از درگاه زرین‌پال</p>
  `);
}
function setAmount(id, v, wordsId) {
  const el = document.getElementById(id);
  if (!el) return;
  el.value = Number(v).toLocaleString('en-US');
  if (wordsId) amountWords(el, wordsId);
}
function amountWords(inp, id) {
  const n = parseNum(inp.value);
  setEl(id, n ? numFa(n) + ' تومان' : '');
}
const doCharge = lockable(async function () {
  const amt = parseNum(document.getElementById('chargeAmt')?.value);
  const min = state.cfg.min_charge || 10000, max = state.cfg.max_charge || 0;
  if (amt < min) { toast('حداقل مبلغ شارژ ' + numFa(min) + ' تومان است', 'error'); shake('chargeAmt'); return; }
  if (max && amt > max) { toast('حداکثر مبلغ شارژ ' + numFa(max) + ' تومان است', 'error'); return; }
  try {
    const res = await API.chargeRequest(amt);
    if (res.payment_url) { toast('در حال انتقال به درگاه پرداخت…'); window.location.href = res.payment_url; await new Promise(r => setTimeout(r, 4000)); }
    else toast(res.message || 'درخواست ثبت شد', 'success');
  } catch (e) { toast(e.message, 'error'); }
});

function openWithdraw() {
  const u = state.user || {};
  const bal = Number(u.balance) || 0;
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">💸 درخواست برداشت</div>
    <div class="field-row"><label for="wdAmt">مبلغ (تومان) · موجودی: ${numFa(bal)}</label>
      <input class="inp ltr" id="wdAmt" inputmode="numeric" placeholder="100,000" oninput="fmtNumInput(this);amountWords(this,'wdWords')"></div>
    <div class="amount-words" id="wdWords"></div>
    <div class="preset-row" style="grid-template-columns:1fr 1fr">
      <button class="preset-btn" onclick="setAmount('wdAmt',${Math.floor(bal / 2)},'wdWords')">نصف موجودی</button>
      <button class="preset-btn" onclick="setAmount('wdAmt',${bal},'wdWords')">کل موجودی</button>
    </div>
    <div class="field-row"><label for="wdSheba">شماره شبا</label>
      <input class="inp ltr" id="wdSheba" maxlength="26" placeholder="IR000000000000000000000000" value="${esc(u.sheba || '')}" oninput="this.value=faToEn(this.value).toUpperCase().replace(/\\s/g,'')"></div>
    <div class="field-row"><label for="wdBank">نام بانک</label>
      <input class="inp" id="wdBank" maxlength="60" placeholder="ملی، ملت، صادرات…" value="${esc(u.bank_name || '')}"></div>
    <div class="field-row"><label for="wdOwner">نام صاحب حساب</label>
      <input class="inp" id="wdOwner" maxlength="80" placeholder="نام و نام‌خانوادگی" value="${esc(u.account_owner || u.name || '')}"></div>
    ${state.tfa ? `<div class="field-row"><label for="wdPin">رمز امنیتی دومرحله‌ای</label>
      <input class="inp ltr" id="wdPin" type="password" inputmode="numeric" maxlength="8" placeholder="••••"></div>` : ''}
    <button class="btn-primary" onclick="doWithdraw()">ثبت درخواست برداشت</button>
    <p class="sheet-note">حداقل برداشت ${numFa(state.cfg.min_withdraw)} تومان · معمولاً ظرف ۲۴ ساعت کاری واریز می‌شود</p>
  `);
}
const doWithdraw = lockable(async function () {
  const amt   = parseNum(document.getElementById('wdAmt')?.value);
  const sheba = (document.getElementById('wdSheba')?.value || '').trim().toUpperCase();
  const min = state.cfg.min_withdraw || 50000, max = state.cfg.max_withdraw || 0;
  if (amt < min) { toast('حداقل برداشت ' + numFa(min) + ' تومان است', 'error'); shake('wdAmt'); return; }
  if (max && amt > max) { toast('حداکثر برداشت ' + numFa(max) + ' تومان است', 'error'); return; }
  if (state.user && amt > Number(state.user.balance)) { toast('مبلغ از موجودی قابل برداشت بیشتر است', 'error'); return; }
  if (!/^IR\d{24}$/.test(sheba)) { toast('شماره شبا باید با IR و ۲۴ رقم باشد', 'error'); shake('wdSheba'); return; }
  const pin = faToEn(document.getElementById('wdPin')?.value || '').trim();
  if (state.tfa && !pin) { toast('رمز امنیتی را وارد کنید', 'error'); return; }
  try {
    await API.withdraw({ amount:amt, sheba, bank_name: document.getElementById('wdBank')?.value.trim(), owner_name: document.getElementById('wdOwner')?.value.trim(), tfa_pin: pin || undefined });
    closeSheet();
    toast('درخواست برداشت ثبت شد؛ معمولاً ظرف ۲۴ ساعت پرداخت می‌شود.', 'success');
    if (state.currentTab === 'wallet') loadWallet(); else refreshMe();
  } catch (e) { toast(e.message, 'error'); }
});

/* ── NOTIFS ──────────────────────────────────────────────── */
async function loadNotifs() {
  const el = document.getElementById('notifList');
  if (!el) return;
  if (!state.savedNotifs.length) el.innerHTML = skelRows(5);
  try {
    const res = await API.getNotifications();
    state.savedNotifs = res.data || [];
    renderNotifList();
    setBellBadge(0);
    if (state.savedNotifs.some(n => !Number(n.is_read))) API.markNotifsRead().catch(() => {});
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadNotifs()'); }
}
function setNotifFilter(f) {
  state.notifFilter = f;
  document.querySelectorAll('#notifSubFilter .sub-filter-pill').forEach(b => b.classList.toggle('active', b.dataset.nf === f));
  renderNotifList();
}
function renderNotifList() {
  const el = document.getElementById('notifList');
  if (!el) return;
  let list = state.savedNotifs || [];
  if (state.notifFilter === 'unread')  list = list.filter(n => !Number(n.is_read));
  if (state.notifFilter === 'finance') list = list.filter(n => n.icon === 'money' || /تومان|شارژ|برداشت|پاداش|واریز/.test(n.title || ''));
  if (state.notifFilter === 'task')    list = list.filter(n => n.icon === 'ad' || n.icon === 'ok' || n.icon === 'warn' || /تسک|آگهی|مدرک/.test(n.title || ''));
  el.innerHTML = list.length
    ? list.map(n => {
        const unread = !Number(n.is_read);
        const link = n.link_screen && TAB_SCREENS[n.link_screen] ? n.link_screen : '';
        return `
        <div class="notif-item${unread ? ' unread' : ''}"${link ? ` role="button" onclick="goTab('${link}')"` : ''}>
          <div class="notif-ico ${esc(n.icon || '')}">${NOTIF_ICONS[n.icon] || 'ℹ️'}</div>
          <div class="notif-body">
            <div class="notif-title">${esc(n.title)}</div>
            ${n.body ? `<div class="notif-text">${esc(n.body)}</div>` : ''}
            <div class="notif-time">${timeAgo(n.created_at)}</div>
          </div>
          ${unread ? '<div class="notif-dot"></div>' : ''}
        </div>`;
      }).join('')
    : emptyState('🔔', state.notifFilter === 'unread' ? 'همه اعلان‌ها خوانده شده‌اند' : 'اعلانی نیست', 'اعلان‌های جدید اینجا نمایش داده می‌شوند');
}
const markNotifsRead = lockable(async function () {
  await API.markNotifsRead().catch(() => {});
  state.savedNotifs.forEach(n => { n.is_read = 1; });
  renderNotifList();
  setBellBadge(0);
  toast('همه اعلان‌ها خوانده شدند', 'success');
});

/* ── PROFILE ─────────────────────────────────────────────── */
async function loadProfile() {
  await refreshMe();
}
const saveProfile = lockable(async function () {
  const sheba = (document.getElementById('editSheba')?.value || '').trim().toUpperCase();
  if (sheba && !/^IR\d{24}$/.test(sheba)) { toast('شماره شبا باید با IR و ۲۴ رقم باشد', 'error'); shake('editSheba'); return; }
  try {
    await API.updateMe({
      name:      document.getElementById('editName')?.value.trim(),
      bio:       document.getElementById('editBio')?.value.trim(),
      sheba,
      bank_name: document.getElementById('editBankName')?.value.trim(),
    });
    toast('پروفایل با موفقیت ذخیره شد', 'success');
    refreshMe();
  } catch (e) { toast(e.message, 'error'); }
});
function openAvatarEdit() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast('حجم تصویر باید کمتر از ۵ مگابایت باشد', 'error'); return; }
    const fd = new FormData();
    fd.append('avatar', f);
    toast('در حال آپلود تصویر…');
    try {
      const res = await API.updateAvatar(fd);
      if (res.avatar_url) {
        const html = `<img src="${esc(res.avatar_url)}?t=${Date.now()}" alt="">`;
        setEl('profAva', html); setEl('topAvatar', html);
        if (state.user) { state.user.avatar_url = res.avatar_url; localStorage.setItem('tbd_user', JSON.stringify(state.user)); }
        toast('تصویر پروفایل به‌روزرسانی شد', 'success');
      }
    } catch (e) { toast(e.message, 'error'); }
  };
  inp.click();
}
function renderAchievements(achs) {
  const el = document.getElementById('achGrid');
  if (!el) return;
  el.innerHTML = achs.map(a => `
    <div class="ach-item ${Number(a.unlocked) ? 'unlocked' : 'locked'}" title="${esc(a.description || a.title)}">
      <div class="ach-emoji">${esc(a.emoji || '🏅')}</div>
      <div class="ach-name">${esc(a.title)}</div>
    </div>`).join('');
}
function copyText(text, okMsg) {
  const done = () => toast(okMsg || 'کپی شد!', 'success');
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text) ? done() : toast('کپی انجام نشد', 'error'));
  } else if (fallbackCopy(text)) done();
  else toast('کپی انجام نشد', 'error');
}
function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}
function inviteUrl() {
  return window.location.origin + '/frontend/?ref=' + encodeURIComponent(state.user?.referral_code || '');
}
function copyInvite() {
  const code = state.user?.referral_code;
  if (code) copyText(code, 'کد دعوت کپی شد');
}
function openInvite() {
  const code = state.user?.referral_code || '—';
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">🎁 دعوت دوستان</div>
    <div class="invite-hero">
      <div class="ih-lbl">کد دعوت اختصاصی شما</div>
      <div class="ih-code">${esc(code)}</div>
      <div class="ih-url">${esc(inviteUrl())}</div>
    </div>
    <div class="sheet-actions">
      <button class="btn-primary" onclick="shareInvite()">📤 اشتراک‌گذاری لینک دعوت</button>
      <button class="btn-outline" onclick="copyText(inviteUrl(),'لینک دعوت کپی شد')">📋 کپی لینک</button>
      <button class="btn-ghost" onclick="openReferralsSheet()">مشاهده زیرمجموعه‌ها</button>
    </div>
  `);
}
function shareInvite() {
  const url = inviteUrl();
  if (navigator.share) navigator.share({ title:'تبادل‌چی', text:'با کد دعوت من در تبادل‌چی ثبت‌نام کن:', url }).catch(() => {});
  else copyText(url, 'لینک دعوت کپی شد');
}
const VIP_PLANS = [
  { key:'basic', name:'پایه',    price:'۴۹٬۰۰۰ ت',  desc:'کارمزد کمتر، اولویت ارسال بالاتر' },
  { key:'pro',   name:'حرفه‌ای', price:'۹۹٬۰۰۰ ت',  desc:'همه امکانات پایه + پشتیبانی اختصاصی' },
  { key:'biz',   name:'تجاری',   price:'۲۹۹٬۰۰۰ ت', desc:'همه امکانات + آگهی ویژه' },
];
function vipPlans() {
  if (state.cfg.vip_plans && state.cfg.vip_plans.length) {
    return state.cfg.vip_plans.map(p => ({
      key: p.code, name: p.title, price: numFa(p.price) + ' ت', priceNum: Number(p.price),
      desc: p.duration_days ? numFa(p.duration_days) + ' روزه' : '', features: Array.isArray(p.features) ? p.features : [],
    }));
  }
  return VIP_PLANS;
}
function openVip() {
  const u = state.user || {};
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">👑 اشتراک VIP</div>
    ${u.is_vip && u.vip_until ? `<div class="status-banner own">اشتراک فعال شما تا ${fmtDate(u.vip_until)}</div>` : ''}
    ${vipPlans().map(p => `
    <button class="vip-plan${u.is_vip && u.vip_plan === p.key ? ' current' : ''}" onclick="confirmVip('${esc(p.key)}')">
      <div class="vip-plan-top"><span class="vip-plan-name">${esc(p.name)}</span><span class="vip-plan-price grad-text">${esc(p.price)}</span></div>
      ${p.desc ? `<div class="vip-plan-desc">${esc(p.desc)}</div>` : ''}
      ${p.features?.length ? `<ul>${p.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    </button>`).join('')}
    <p class="sheet-note">هزینه از کیف‌پول کسر می‌شود · موجودی: <b>${numFa(u.balance || 0)} ت</b></p>
  `);
}
function confirmVip(plan) {
  const p = vipPlans().find(x => x.key === plan);
  if (!p) return;
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">تایید خرید اشتراک</div>
    <p class="confirm-text">اشتراک <b>${esc(p.name)}</b> به مبلغ <b>${esc(p.price)}</b> از کیف‌پول شما کسر و فعال می‌شود.</p>
    <div class="sheet-actions">
      <button class="btn-gold" onclick="buyVip('${esc(plan)}')">پرداخت و فعال‌سازی</button>
      <button class="btn-ghost" onclick="openVip()">بازگشت</button>
    </div>`);
}
const buyVip = lockable(async function (plan) {
  try {
    await API.buyVip(plan);
    closeSheet();
    toast('اشتراک VIP شما فعال شد! 👑', 'success');
    refreshMe();
  } catch (e) { toast(e.message, 'error'); }
});
function toggle2fa() {
  if (!state.tfa) {
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="sheet-title">🔐 فعال‌سازی تایید دومرحله‌ای</div>
      <p class="confirm-text">یک رمز امنیتی ۴ تا ۸ رقمی تعیین کنید. هنگام ورود و برداشت وجه از شما پرسیده می‌شود.</p>
      <div class="field-row"><label for="tfaPin1">رمز امنیتی</label><input class="inp ltr" id="tfaPin1" type="password" inputmode="numeric" maxlength="8" placeholder="••••"></div>
      <div class="field-row"><label for="tfaPin2">تکرار رمز</label><input class="inp ltr" id="tfaPin2" type="password" inputmode="numeric" maxlength="8" placeholder="••••"></div>
      <button class="btn-primary" onclick="saveTfa(true)">فعال‌سازی</button>`);
  } else {
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="sheet-title">غیرفعال‌سازی تایید دومرحله‌ای</div>
      <div class="field-row"><label for="tfaCur">رمز امنیتی فعلی</label><input class="inp ltr" id="tfaCur" type="password" inputmode="numeric" maxlength="8" placeholder="••••"></div>
      <div class="sheet-actions"><button class="btn-danger" onclick="saveTfa(false)">غیرفعال شود</button><button class="btn-ghost" onclick="closeSheet()">انصراف</button></div>`);
  }
}
const saveTfa = lockable(async function (enable) {
  try {
    if (enable) {
      const p1 = faToEn(document.getElementById('tfaPin1')?.value || '').trim();
      const p2 = faToEn(document.getElementById('tfaPin2')?.value || '').trim();
      if (!/^\d{4,8}$/.test(p1)) { toast('رمز باید ۴ تا ۸ رقم باشد', 'error'); return; }
      if (p1 !== p2) { toast('تکرار رمز مطابقت ندارد', 'error'); return; }
      await API.toggle2fa(true, p1);
    } else {
      const cur = faToEn(document.getElementById('tfaCur')?.value || '').trim();
      if (!cur) { toast('رمز فعلی را وارد کنید', 'error'); return; }
      await API.toggle2fa(false, '', cur);
    }
    state.tfa = enable;
    document.getElementById('tfaToggle')?.classList.toggle('on', enable);
    if (state.user) state.user.tfa_enabled = enable;
    closeSheet();
    toast(enable ? 'تایید دومرحله‌ای فعال شد' : 'تایید دومرحله‌ای غیرفعال شد', 'success');
  } catch (e) { toast(e.message, 'error'); }
});
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.darkMode ? 'dark' : 'light');
  document.getElementById('themeToggle')?.classList.toggle('on', state.darkMode);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.darkMode ? '#0A0A1F' : '#F4F4FB');
}
function toggleTheme() {
  state.darkMode = !state.darkMode;
  applyTheme();
  localStorage.setItem('tbd_dark', state.darkMode ? '1' : '0');
}
function toggleBalanceHidden() {
  const on = document.documentElement.classList.toggle('balance-hidden');
  localStorage.setItem('tbd_hide_balance', on ? '1' : '0');
}

/* ── ACTIVITY ─────────────────────────────────────────────── */
function loadActivity() { setActTab(state.actTab); }
function setActTab(tab) {
  state.actTab = tab;
  ['ads', 'tasks', 'review'].forEach(t => {
    const K = t[0].toUpperCase() + t.slice(1);
    const el = document.getElementById('act' + K);
    if (el) el.style.display = t === tab ? '' : 'none';
    document.getElementById('actTab' + K)?.classList.toggle('active', t === tab);
  });
  moveTabIndicators();
  if (tab === 'ads')    loadMyAds();
  if (tab === 'tasks')  loadMyTasks();
  if (tab === 'review') loadPendingReview();
}
function moveTabIndicators() {
  document.querySelectorAll('.tab-bar').forEach(bar => {
    const ind = bar.querySelector('.tab-ind');
    const btn = bar.querySelector('.tab-btn.active');
    if (!ind || !btn || !bar.offsetParent) return;
    ind.style.left = '0px'; ind.style.right = 'auto';
    ind.style.width = btn.offsetWidth + 'px';
    ind.style.transform = `translateX(${btn.offsetLeft}px)`;
  });
}
async function loadMyAds() {
  const el = document.getElementById('actAds');
  if (!el) return;
  el.innerHTML = skelCards(2);
  try {
    const res = await API.getMyAds();
    const list = res.data || [];
    el.innerHTML = list.length
      ? list.map(a => {
          const cat = catOf(a.category);
          const need = Number(a.need) || 1, done = Number(a.done) || 0;
          const pend = Number(a.pending_tasks) || 0;
          return `
          <div class="task-card" onclick="openAdDetail(${Number(a.id)})" role="button" style="cursor:pointer">
            <div class="task-card-head">
              <div class="ad-cat-icon" style="background:${cat.color}22;color:${cat.color};width:42px;height:42px;border-radius:13px;font-size:1.15rem">${cat.icon}</div>
              <div class="tc-main">
                <div class="tc-title">${esc(a.title)}</div>
                <div class="tc-sub">${numFa(done)} از ${numFa(need)} انجام‌شده · ${timeAgo(a.created_at)}</div>
              </div>
              <span class="ad-status ${esc(a.status)}">${adStatusLabel(a.status)}</span>
            </div>
            <div class="tc-prog"><i style="width:${Math.min(100, Math.round(done / need * 100))}%"></i></div>
            ${a.admin_note && ['rejected', 'revision'].includes(a.status) ? `<div class="tc-note">💬 ${esc(a.admin_note)}</div>` : ''}
            ${pend > 0 ? `<div class="tc-alert" onclick="event.stopPropagation();setActTab('review')">${numFa(pend)} تسک در انتظار تایید شما ←</div>` : ''}
          </div>`;
        }).join('')
      : emptyState('📭', 'هنوز آگهی ثبت نکرده‌اید', 'اولین آگهی خود را ثبت کنید و کاربر جذب کنید', { label:'ثبت آگهی', on:"goTab('createad')" });
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadMyAds()'); }
}
async function loadMyTasks() {
  const el = document.getElementById('actTasks');
  if (!el) return;
  el.innerHTML = skelCards(2);
  try {
    const res = await API.getMyTasks();
    const list = res.data || [];
    el.innerHTML = list.length
      ? list.map(t => {
          const pUrl = safeUrl(t.proof_url);
          const paid = Number(t.reward_paid) || 0;
          return `
          <div class="task-card">
            <div class="task-card-head">
              <div class="tc-main">
                <div class="tc-title">${esc(t.ad_title || 'آگهی')}</div>
                <div class="tc-sub">${esc(t.owner_name || '')}</div>
              </div>
              <span class="task-status ${esc(t.status)}">${taskStatusLabel(t.status)}</span>
            </div>
            <div class="tc-row">
              <span>${timeAgo(t.updated_at)}</span>
              ${paid ? `<b style="color:var(--success)">+${numFa(paid)} ت</b>` : ''}
            </div>
            ${pUrl ? `<a href="${esc(pUrl)}" target="_blank" rel="noopener noreferrer" class="tc-link">مشاهده مدرک ↗</a>` : ''}
            ${t.owner_note ? `<div class="tc-note">💬 ${esc(t.owner_note)}</div>` : ''}
            ${t.status === 'progress' ? `<div class="admin-action-bar">
                ${safeUrl(t.link) ? `<a class="btn-outline sm" href="${esc(safeUrl(t.link))}" target="_blank" rel="noopener noreferrer">🔗 باز کردن لینک</a>` : ''}
                <button class="btn-primary sm" onclick="openSubmitTask(${Number(t.ad_id)},${Number(t.id)})">ارسال مدرک</button></div>` : ''}
            ${t.status === 'rejected' ? `<div class="admin-action-bar">
                <button class="btn-outline sm" onclick="openSubmitTask(${Number(t.ad_id)},${Number(t.id)})">ارسال مجدد</button>
                <button class="btn-danger sm" onclick="openDispute(${Number(t.id)})">اعتراض</button></div>` : ''}
            ${t.status === 'dispute' ? `<div class="tc-alert" style="background:var(--danger-tint);color:var(--danger)">⚖️ اعتراض شما در حال بررسی است</div>` : ''}
          </div>`;
        }).join('')
      : emptyState('📝', 'هنوز تسکی انجام نداده‌اید', 'از بازار یک تسک انتخاب کنید و درآمد کسب کنید', { label:'رفتن به بازار', on:"goTab('market')" });
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadMyTasks()'); }
}
async function loadPendingReview() {
  const el = document.getElementById('actReview');
  if (!el) return;
  el.innerHTML = skelCards(2);
  try {
    const res = await API.getPendingReview();
    const list = res.data || [];
    el.innerHTML = list.length
      ? list.map(t => {
          const pUrl = safeUrl(t.proof_url);
          return `
          <div class="task-card">
            <div class="task-card-head">
              <div class="tc-main">
                <div class="tc-title">${esc(t.ad_title)}</div>
                <div class="tc-sub">توسط: ${esc(t.doer_name || 'کاربر')} · اعتبار ${numFa(t.doer_rep ?? 0)}٪</div>
              </div>
              <span class="task-status wait">در انتظار</span>
            </div>
            ${pUrl ? `<a href="${esc(pUrl)}" target="_blank" rel="noopener noreferrer" class="tc-link">مشاهده مدرک ↗</a>` : ''}
            ${t.proof_code ? `<div class="tc-note">کد ارسالی: <b class="ltr-num">${esc(t.proof_code)}</b></div>` : ''}
            ${t.doer_note ? `<div class="tc-note">${esc(t.doer_note)}</div>` : ''}
            <div class="admin-action-bar">
              <button class="btn-primary sm" onclick="reviewTask(${Number(t.ad_id)},${Number(t.id)},'approved')">✅ تایید و پرداخت</button>
              <button class="btn-outline sm" onclick="openRejectTask(${Number(t.ad_id)},${Number(t.id)})">رد</button>
            </div>
          </div>`;
        }).join('')
      : emptyState('✅', 'تسکی در انتظار تایید نیست', 'همه کارها بررسی شده‌اند');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadPendingReview()'); }
}
function openRejectTask(adId, taskId) {
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">رد مدرک تسک</div>
    <div class="field-row"><label for="rejNote">دلیل رد (برای انجام‌دهنده نمایش داده می‌شود)</label>
      <textarea class="inp" id="rejNote" rows="3" maxlength="400" placeholder="مثلاً: عضویت در کانال مشاهده نشد"></textarea></div>
    <div class="sheet-actions"><button class="btn-danger" onclick="reviewTask(${Number(adId)},${Number(taskId)},'rejected')">رد تسک</button><button class="btn-ghost" onclick="closeSheet()">انصراف</button></div>`);
}
const reviewTask = lockable(async function (adId, taskId, decision) {
  const note = (document.getElementById('rejNote')?.value || '').trim();
  try {
    await API.reviewTask(adId, taskId, { decision, owner_note: decision === 'rejected' ? note : undefined });
    if (isSheetOpen()) closeSheet();
    toast(decision === 'approved' ? 'تسک تایید و پاداش واریز شد!' : 'تسک رد شد.', decision === 'approved' ? 'success' : 'warn');
    loadPendingReview();
  } catch (e) { toast(e.message, 'error'); }
});
function openDispute(taskId) {
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">⚖️ اعتراض به رد تسک</div>
    <div class="field-row"><label for="disputeReason">دلیل اعتراض</label>
      <textarea class="inp" id="disputeReason" rows="3" maxlength="600" placeholder="توضیح دهید چرا تسک را درست انجام داده‌اید…"></textarea></div>
    <button class="btn-primary" onclick="submitDispute(${Number(taskId)})">ارسال اعتراض</button>
  `);
}
const submitDispute = lockable(async function (taskId) {
  const reason = document.getElementById('disputeReason')?.value.trim();
  if (!reason || reason.length < 5) { toast('دلیل اعتراض را کامل‌تر بنویسید', 'error'); return; }
  try {
    await API.raiseDispute(taskId, reason);
    closeSheet();
    toast('اعتراض ثبت شد و توسط مدیریت بررسی می‌شود.', 'success');
    loadMyTasks();
  } catch (e) { toast(e.message, 'error'); }
});

/* ── SUPPORT ─────────────────────────────────────────────── */
async function loadSupport() {
  const el = document.getElementById('ticketList');
  if (!el) return;
  el.innerHTML = skelRows(2);
  try {
    const res = await API.getTickets();
    const list = res.data || [];
    el.innerHTML = list.length
      ? list.map(t => `
          <div class="ticket-card" onclick="openTicket(${Number(t.id)})" role="button">
            <div class="tc-main">
              <div class="tc-title" style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(t.subject)}</div>
              ${t.last_msg ? `<div class="tc-sub" style="overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(t.last_msg)}</div>` : `<div class="tc-sub">${timeAgo(t.updated_at || t.created_at)}</div>`}
            </div>
            <span class="ticket-status ${esc(t.status)}">${ticketStatusLabel(t.status)}</span>
          </div>`).join('')
      : emptyState('🎫', 'هنوز تیکتی ندارید', 'اگر سوال یا مشکلی داشتید از فرم بالا برای ما بنویسید');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadSupport()'); }
}
const submitTicket = lockable(async function () {
  const subject = document.getElementById('ticketSubject')?.value.trim();
  const body    = document.getElementById('ticketBody')?.value.trim();
  if (!subject || !body) { toast('موضوع و پیام الزامی است', 'error'); return; }
  try {
    await API.createTicket({ subject, body });
    setVal('ticketSubject', ''); setVal('ticketBody', '');
    toast('تیکت ارسال شد؛ به‌زودی پاسخ می‌دهیم.', 'success');
    loadSupport();
  } catch (e) { toast(e.message, 'error'); }
});
function ticketThreadHtml(messages, isAdminView) {
  return (messages || []).map(m => `
    <div class="ticket-msg ${Number(m.is_admin) ? 'admin' : 'user'}">
      <div class="ticket-msg-body">${esc(m.body)}</div>
      <div class="ticket-msg-meta">${Number(m.is_admin) ? 'پشتیبانی' : (isAdminView ? 'کاربر' : 'شما')} · ${timeAgo(m.created_at)}</div>
    </div>`).join('');
}
const openTicket = lockable(async function (id) {
  try {
    const { ticket, messages } = await API.getTicketMsgs(id);
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="sheet-title">🎫 ${esc(ticket.subject)}</div>
      <div style="margin:-6px 0 12px"><span class="ticket-status ${esc(ticket.status)}">${ticketStatusLabel(ticket.status)}</span></div>
      <div class="ticket-thread" id="ticketThread">${ticketThreadHtml(messages, false)}</div>
      ${ticket.status !== 'closed' ? `
        <div class="ticket-reply-row">
          <input class="inp" id="ticketReply" maxlength="2000" placeholder="پیام خود را بنویسید…" onkeydown="if(event.key==='Enter')sendTicketReply(${Number(id)})">
          <button class="btn-primary sm" onclick="sendTicketReply(${Number(id)})">ارسال</button>
        </div>` : '<div class="empty-inline" style="text-align:center">این تیکت بسته شده است</div>'}
    `);
    const th = document.getElementById('ticketThread');
    if (th) th.scrollTop = th.scrollHeight;
  } catch (e) { toast(e.message, 'error'); }
});
const sendTicketReply = lockable(async function (id) {
  const inp = document.getElementById('ticketReply');
  const body = inp?.value.trim();
  if (!body) return;
  try {
    await API.replyTicket(id, body);
    inp.value = '';
    const { messages } = await API.getTicketMsgs(id);
    const th = document.getElementById('ticketThread');
    if (th) { th.innerHTML = ticketThreadHtml(messages, false); th.scrollTop = th.scrollHeight; }
  } catch (e) { toast(e.message, 'error'); }
});
function ticketStatusLabel(s) { return { open:'باز', answered:'پاسخ داده‌شده', closed:'بسته', pending:'در انتظار' }[s] || s; }

/* ── ADMIN ───────────────────────────────────────────────── */
async function loadAdminDash() {
  const el = document.getElementById('dasPendingList');
  if (el && !el.children.length) el.innerHTML = skelCards(2);
  try {
    const d = await API.adminDashboard();
    const s = d.stats || {};
    setEl('dasUsers',    numFa(s.users ?? s.users_total ?? 0));
    setEl('dasPending',  numFa(s.pending_ads ?? 0));
    setEl('dasDisputes', numFa(s.open_disputes ?? 0));
    setEl('dasWithdraw', numFa(s.pending_withdrawals ?? 0));
    const list = d.recent_pending_ads || [];
    if (el) el.innerHTML = list.length ? list.map(a => adminAdCard(a)).join('') : emptyState('✅', 'همه آگهی‌ها بررسی شده‌اند', '');
  } catch (e) { if (el) el.innerHTML = errorHtml(e.message, 'loadAdminDash()'); }
}
async function loadAdminAds() {
  const el = document.getElementById('pendingList');
  if (!el) return;
  el.innerHTML = skelCards(2);
  try {
    const res = await API.adminAds({ status:'pending' });
    setEl('pendingBadge', numFa(res.total || 0));
    el.innerHTML = (res.data || []).length ? res.data.map(a => adminAdCard(a)).join('') : emptyState('✅', 'همه آگهی‌ها بررسی شده‌اند', '');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadAdminAds()'); }
}
function adminAdCard(a) {
  const link = safeUrl(a.link);
  return `<div class="task-card">
    <div class="task-card-head">
      <div class="tc-main">
        <div class="tc-title">${esc(a.title)}</div>
        <div class="tc-sub">${esc(a.owner_name || '')} · ${catOf(a.category).label}${a.reward_amount ? ' · ' + numFa(a.reward_amount) + ' ت × ' + numFa(a.need) : ''}</div>
      </div>
      <span class="task-status wait">در انتظار</span>
    </div>
    ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer" class="tc-link">مشاهده لینک ↗</a>` : ''}
    <div class="admin-action-bar">
      <button class="btn-primary sm" onclick="adminReviewAd(${Number(a.id)},'approved')">✅ تایید</button>
      <button class="btn-outline sm" onclick="adminReviewAd(${Number(a.id)},'rejected')">❌ رد</button>
    </div>
  </div>`;
}
const adminReviewAd = lockable(async function (id, decision) {
  try {
    await API.adminReviewAd(id, { decision });
    toast(decision === 'approved' ? 'آگهی تایید شد!' : 'آگهی رد شد.', decision === 'approved' ? 'success' : 'warn');
    if (state.currentTab === 'admin-dash') loadAdminDash(); else loadAdminAds();
  } catch (e) { toast(e.message, 'error'); }
});

let usersDebounce;
async function loadAdminUsers() {
  const el = document.getElementById('usersList');
  if (!el) return;
  el.innerHTML = skelRows(4);
  try {
    const q = document.getElementById('usersSearch')?.value.trim() || '';
    const res = await API.adminUsers({ q: faToEn(q) });
    setEl('usersBadge', numFa(res.total ?? (res.data || []).length));
    el.innerHTML = (res.data || []).length
      ? res.data.map(u => `
          <div class="task-card">
            <div class="task-card-head">
              <div class="tc-main">
                <div class="tc-title">${esc(u.name || '—')} <span class="level-pill level-${esc(String(u.level || '').toLowerCase())}">${esc(u.level || '')}</span>${Number(u.is_vip) ? ' <span class="vip-pill">VIP</span>' : ''}</div>
                <div class="tc-sub ltr-num" style="text-align:right">${esc(u.phone)}</div>
              </div>
              <span class="task-status ${u.status === 'active' ? 'done' : u.status === 'blocked' ? 'rejected' : 'wait'}">${{ active:'فعال', blocked:'مسدود', pending:'در انتظار' }[u.status] || esc(u.status)}</span>
            </div>
            <div class="tc-row"><span>موجودی: <b>${numFa(u.balance)} ت</b></span><span>اعتبار: ${numFa(u.reputation)}٪</span></div>
            <div class="admin-action-bar">
              ${u.status !== 'blocked' ? `<button class="btn-danger sm" onclick="adminPatchUser(${Number(u.id)},{status:'blocked'})">مسدود</button>` : `<button class="btn-primary sm" onclick="adminPatchUser(${Number(u.id)},{status:'active'})">رفع مسدودیت</button>`}
              ${!Number(u.is_admin) ? `<button class="btn-outline sm" onclick="adminPatchUser(${Number(u.id)},{is_admin:1})">ادمین کن</button>` : ''}
            </div>
          </div>`).join('')
      : emptyState('👤', 'کاربری یافت نشد', '');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadAdminUsers()'); }
}
const adminPatchUser = lockable(async function (id, data) {
  try { await API.adminPatchUser(id, data); toast('به‌روزرسانی شد', 'success'); loadAdminUsers(); }
  catch (e) { toast(e.message, 'error'); }
});
function renderAdminUsers() { clearTimeout(usersDebounce); usersDebounce = setTimeout(loadAdminUsers, 300); }

function setFinTab(tab) {
  state.finTab = tab;
  document.getElementById('finTabW').classList.toggle('active', tab === 'w');
  document.getElementById('finTabD').classList.toggle('active', tab === 'd');
  document.getElementById('withdrawList').style.display = tab === 'w' ? '' : 'none';
  document.getElementById('disputeList').style.display  = tab === 'd' ? '' : 'none';
  moveTabIndicators();
  if (tab === 'w') loadAdminWithdrawals();
  if (tab === 'd') loadAdminDisputes();
}
function loadAdminFinance(tab) { setFinTab(tab); }
async function loadAdminWithdrawals() {
  const el = document.getElementById('withdrawList');
  if (!el) return;
  el.innerHTML = skelRows(3);
  try {
    const res = await API.adminWithdrawals({ status:'wait' });
    el.innerHTML = (res.data || []).length
      ? res.data.map(w => `
          <div class="task-card">
            <div class="task-card-head">
              <div class="tc-main"><div class="tc-title">${esc(w.user_name || '')}</div><div class="tc-sub ltr-num" style="text-align:right">${esc(w.user_phone || '')}</div></div>
              <b style="color:var(--success);white-space:nowrap">${numFa(w.amount)} ت</b>
            </div>
            <div class="tc-note">شبا: <b class="ltr-num">${esc(w.sheba)}</b><br>${esc(w.bank_name || '')} · ${esc(w.owner_name || '')}</div>
            <div class="admin-action-bar">
              <button class="btn-primary sm" onclick="adminResolveW(${Number(w.id)},'paid')">💳 پرداخت شد</button>
              <button class="btn-outline sm" onclick="adminResolveW(${Number(w.id)},'rejected')">❌ رد</button>
            </div>
          </div>`).join('')
      : emptyState('💸', 'درخواست برداشت در انتظاری نیست', '');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadAdminWithdrawals()'); }
}
const adminResolveW = lockable(async function (id, decision) {
  try {
    await API.adminResolveW(id, { decision });
    toast(decision === 'paid' ? 'پرداخت ثبت شد!' : 'درخواست رد شد.', decision === 'paid' ? 'success' : 'warn');
    loadAdminWithdrawals();
  } catch (e) { toast(e.message, 'error'); }
});
async function loadAdminDisputes() {
  const el = document.getElementById('disputeList');
  if (!el) return;
  el.innerHTML = skelRows(3);
  try {
    const res = await API.adminDisputes();
    el.innerHTML = (res.data || []).length
      ? res.data.map(d => {
          const pUrl = safeUrl(d.proof_url);
          return `
          <div class="task-card">
            <div class="task-card-head">
              <div class="tc-main"><div class="tc-title">${esc(d.ad_title)}</div>
                <div class="tc-sub">انجام‌دهنده: ${esc(d.doer_name)} · کارفرما: ${esc(d.owner_name)}</div>
              </div>
              <span class="task-status dispute">باز</span>
            </div>
            ${pUrl ? `<a href="${esc(pUrl)}" target="_blank" rel="noopener noreferrer" class="tc-link">مدرک ↗</a>` : ''}
            ${d.reason ? `<div class="tc-note">${esc(d.reason)}</div>` : ''}
            <div class="admin-action-bar">
              <button class="btn-primary sm" onclick="adminResolveD(${Number(d.id)},'doer')">✅ حق با انجام‌دهنده</button>
              <button class="btn-outline sm" onclick="adminResolveD(${Number(d.id)},'owner')">حق با کارفرما</button>
            </div>
          </div>`;
        }).join('')
      : emptyState('⚖️', 'اختلاف بازی وجود ندارد', '');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadAdminDisputes()'); }
}
const adminResolveD = lockable(async function (id, winner) {
  try { await API.adminResolveD(id, { winner }); toast('رای صادر شد.', 'success'); loadAdminDisputes(); }
  catch (e) { toast(e.message, 'error'); }
});
async function loadAdminSettings() {
  try {
    const cfg = await API.adminSettings();
    setVal('cfgFee',    cfg.ad_fee);
    setVal('cfgPin',    cfg.pin_price);
    setVal('cfgUrgent', cfg.urgent_price);
    setVal('cfgPush',   cfg.push_price);
    setVal('cfgMinW',   cfg.min_withdraw);
  } catch (e) { toast(e.message, 'error'); }
}
const saveAdminSettings = lockable(async function () {
  const v = id => String(parseNum(document.getElementById(id)?.value));
  try {
    await API.adminSaveSettings({
      ad_fee: v('cfgFee'), pin_price: v('cfgPin'), urgent_price: v('cfgUrgent'), push_price: v('cfgPush'), min_withdraw: v('cfgMinW'),
    });
    toast('تنظیمات ذخیره شد', 'success');
    loadPublicSettings();
  } catch (e) { toast(e.message, 'error'); }
});
function openMassNotif() {
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">📣 ارسال نوتیفیکیشن همگانی</div>
    <div class="field-row"><label for="massTitle">عنوان</label><input class="inp" id="massTitle" maxlength="120" placeholder="عنوان پیام…"></div>
    <div class="field-row"><label for="massBody">متن</label><textarea class="inp" id="massBody" rows="3" maxlength="600" placeholder="متن پیام…"></textarea></div>
    <button class="btn-primary" onclick="sendMassNotif()">ارسال به همه کاربران</button>
  `);
}
const sendMassNotif = lockable(async function () {
  const title = document.getElementById('massTitle')?.value.trim();
  const body  = document.getElementById('massBody')?.value.trim();
  if (!title) { toast('عنوان الزامی است', 'error'); return; }
  try {
    const res = await API.adminMassNotif({ title, body });
    closeSheet();
    toast(`پیام برای ${numFa(res.sent_to ?? 0)} نفر ارسال شد.`, 'success');
  } catch (e) { toast(e.message, 'error'); }
});

/* ── SHEET (bottom sheet + history + swipe) ──────────────── */
function isSheetOpen() { return document.getElementById('overlay')?.classList.contains('open'); }
function openSheet(html) {
  const overlay = document.getElementById('overlay');
  const sheet   = document.getElementById('sheet');
  if (isSheetOpen()) {                         // swap content in place
    sheet.classList.remove('swap'); void sheet.offsetWidth;
    sheet.innerHTML = html;
    sheet.classList.add('swap');
    sheet.scrollTop = 0;
    return;
  }
  sheet.classList.remove('swap');
  sheet.style.transform = '';
  sheet.innerHTML = html;
  sheet.scrollTop = 0;
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  const push = () => history.pushState({ ...(history.state || {}), sheet:1, depth: histDepth() + 1 }, '', location.href);
  if (_backPending) _backPending.then(push); else push();
}
function hideSheet() {
  const overlay = document.getElementById('overlay');
  if (!overlay) return;
  overlay.classList.remove('open');
  overlay.setAttribute('aria-hidden', 'true');
  document.getElementById('sheet').style.transform = '';
  document.body.style.overflow = '';
}
function closeSheet() {
  if (!isSheetOpen()) return;
  hideSheet();
  if (history.state?.sheet) {
    if (!_backPending) _backPending = new Promise(res => { _resolveBack = res; });
    history.back();
    // safety: never block navigation if popstate is swallowed
    const p = _backPending;
    setTimeout(() => { if (_backPending === p && _resolveBack) { const r = _resolveBack; _resolveBack = null; _backPending = null; r(); } }, 600);
  }
}
function closeSheetOutside(e) { if (e.target.id === 'overlay') closeSheet(); }
function initSheetGestures() {
  const sheet = document.getElementById('sheet');
  if (!sheet) return;
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', e => {
    if (sheet.scrollTop > 0 || e.target.closest('input,textarea,.ticket-thread')) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0;
  }, { passive:true });
  sheet.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) { sheet.classList.add('dragging'); sheet.style.transform = `translate3d(-50%,${dy}px,0)`; }
  }, { passive:true });
  const end = () => {
    if (y0 == null) return;
    sheet.classList.remove('dragging');
    if (dy > 110) closeSheet(); else sheet.style.transform = '';
    y0 = null; dy = 0;
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

/* ── TOAST ───────────────────────────────────────────────── */
let lastToast = { msg:'', t:0 };
function toast(msg, type = '') {
  const c = document.getElementById('toastContainer');
  if (!c || !msg) return;
  const now = Date.now();
  if (lastToast.msg === msg && now - lastToast.t < 1500) return;
  lastToast = { msg, t:now };
  while (c.children.length >= 3) c.firstElementChild.remove();
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const icons = { success:'✓', error:'!', warn:'!' };
  t.innerHTML = `<span class="t-ico">${icons[type] || 'i'}</span><span class="t-msg">${esc(msg)}</span>`;
  t.onclick = () => dismiss();
  c.appendChild(t);
  const dismiss = () => { if (!t.isConnected) return; t.classList.add('out'); setTimeout(() => t.remove(), 220); };
  setTimeout(dismiss, type === 'error' ? 4500 : 3200);
}

/* ── HELPERS ─────────────────────────────────────────────── */
function numFa(n) {
  const v = Number(n);
  return (isFinite(v) ? v : 0).toLocaleString('fa-IR');
}
function parseNum(str) {
  return Number(faToEn(String(str ?? '')).replace(/[^\d]/g, '')) || 0;
}
function fmtNumInput(el) {
  const n = faToEn(el.value).replace(/[^\d]/g, '').slice(0, 12);
  el.value = n ? Number(n).toLocaleString('en-US') : '';
}
function faToEn(str) {
  const map = { '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9','٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9' };
  return String(str ?? '').replace(/[۰-۹٠-٩]/g, d => map[d] || d);
}
window.faToEn = faToEn;
function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Only allow http(s) links (or same-origin uploads) — blocks javascript:/data: XSS
function safeUrl(url) {
  const u = String(url || '').trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (/^\/uploads\/[\w./-]+$/.test(u)) return u;
  return '';
}
function setEl(id, html) { const el = document.getElementById(id); if (el) el.innerHTML = html; }
function setVal(id, val) { const el = document.getElementById(id); if (el) el.value = val ?? ''; }
function setLoading(id, on) {
  const el = document.getElementById(id);
  if (!el) return;
  el.disabled = on;
  el.classList.toggle('is-busy', !!on && el.tagName === 'BUTTON');
}
function shake(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.focus({ preventScroll:false });
  setTimeout(() => el.classList.remove('shake'), 420);
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
function prefersReduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
function parseDate(s) {
  if (!s) return null;
  const d = new Date(String(s).replace(' ', 'T'));
  return isNaN(d) ? null : d;
}
function fmtDate(s) {
  const d = parseDate(s);
  if (!d) return '';
  try { return d.toLocaleDateString('fa-IR', { year:'numeric', month:'long', day:'numeric' }); } catch { return s; }
}
function timeAgo(dateStr) {
  const d = parseDate(dateStr);
  if (!d) return '';
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60)    return 'همین الان';
  if (diff < 3600)  return numFa(Math.floor(diff / 60)) + ' دقیقه پیش';
  if (diff < 86400) return numFa(Math.floor(diff / 3600)) + ' ساعت پیش';
  if (diff < 86400 * 30) return numFa(Math.floor(diff / 86400)) + ' روز پیش';
  return fmtDate(dateStr);
}
function taskStatusLabel(s) {
  return ({ progress:'در حال انجام', wait:'در انتظار تایید', done:'تایید شده', rejected:'رد شده', dispute:'اعتراض', cancelled:'لغو شده', expired:'منقضی' })[s] || s;
}
function adStatusLabel(s) {
  return ({ pending:'در انتظار بررسی', approved:'فعال', rejected:'رد شده', paused:'متوقف', completed:'تکمیل شده', cancelled:'لغو شده', revision:'نیاز به اصلاح' })[s] || s;
}
function adStatusColor(s) {
  return ({ pending:'var(--warning)', approved:'var(--success)', rejected:'var(--danger)', paused:'var(--text3)', completed:'var(--primary)' })[s] || 'var(--text3)';
}

/* ── ADMIN TICKETS ────────────────────────────────────────── */
async function loadAdminTickets() {
  const el = document.getElementById('adminTicketList');
  if (!el) return;
  el.innerHTML = skelRows(3);
  try {
    const res = await API.adminTickets();
    el.innerHTML = (res.data || []).length
      ? res.data.map(t => `
          <div class="task-card">
            <div class="task-card-head">
              <div class="tc-main">
                <div class="tc-title">${esc(t.subject)}</div>
                <div class="tc-sub">${esc(t.user_name || '')} · <span class="ltr-num">${esc(t.user_phone || '')}</span></div>
              </div>
              <span class="ticket-status ${esc(t.status)}">${ticketStatusLabel(t.status)}</span>
            </div>
            ${t.last_msg ? `<div class="tc-note">${esc(t.last_msg)}</div>` : ''}
            <div class="admin-action-bar">
              <button class="btn-primary sm" onclick="openAdminTicket(${Number(t.id)})">💬 مشاهده و پاسخ</button>
              ${t.status !== 'closed' ? `<button class="btn-outline sm" onclick="adminTicketAction(${Number(t.id)},'close')">بستن</button>` : `<button class="btn-outline sm" onclick="adminTicketAction(${Number(t.id)},'open')">بازگشایی</button>`}
            </div>
          </div>`).join('')
      : emptyState('🎫', 'تیکتی وجود ندارد', '');
  } catch (e) { el.innerHTML = errorHtml(e.message, 'loadAdminTickets()'); }
}
const openAdminTicket = lockable(async function (id) {
  try {
    const { ticket, messages } = await API.getTicketMsgs(id);
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="sheet-title">🎫 ${esc(ticket.subject)}</div>
      <div class="ticket-thread" id="adminTicketThread">${ticketThreadHtml(messages, true)}</div>
      ${ticket.status !== 'closed' ? `
        <div class="ticket-reply-row">
          <input class="inp" id="adminTicketReply" maxlength="2000" placeholder="پاسخ پشتیبانی…" onkeydown="if(event.key==='Enter')sendAdminTicketReply(${Number(id)})">
          <button class="btn-primary sm" onclick="sendAdminTicketReply(${Number(id)})">ارسال</button>
        </div>` : ''}
    `);
    const th = document.getElementById('adminTicketThread');
    if (th) th.scrollTop = th.scrollHeight;
  } catch (e) { toast(e.message, 'error'); }
});
const sendAdminTicketReply = lockable(async function (id) {
  const inp = document.getElementById('adminTicketReply');
  const body = inp?.value.trim();
  if (!body) return;
  try {
    await API.adminTicketAction(id, { action:'reply', body });
    inp.value = '';
    const { messages } = await API.getTicketMsgs(id);
    const th = document.getElementById('adminTicketThread');
    if (th) { th.innerHTML = ticketThreadHtml(messages, true); th.scrollTop = th.scrollHeight; }
    loadAdminTickets();
  } catch (e) { toast(e.message, 'error'); }
});
const adminTicketAction = lockable(async function (id, action) {
  try { await API.adminTicketAction(id, { action }); loadAdminTickets(); toast('انجام شد', 'success'); }
  catch (e) { toast(e.message, 'error'); }
});

/* ── SESSIONS, REFERRALS & REPORTS ───────────────────────── */
async function openSessionsSheet() {
  openSheet(`<div class="sheet-drag"></div><div class="sheet-title">🖥️ نشست‌های فعال</div>${skelRows(3)}`);
  try {
    const res = await API.getSessions();
    if (!isSheetOpen()) return;
    const list = res.data || [];
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="sheet-title">🖥️ نشست‌های فعال</div>
      <p class="confirm-text" style="font-size:.82rem">دستگاه‌هایی که با حساب شما وارد شده‌اند. نشست ناشناس را فوراً ببندید.</p>
      ${list.length ? list.map(s => `
        <div class="session-card">
          <div>
            <div class="sc-title">${deviceIcon(s.device_label || s.user_agent)} ${esc(shortDevice(s.device_label || s.user_agent))} ${Number(s.is_current) ? '<span class="pill-current">همین دستگاه</span>' : ''}</div>
            <div class="sc-sub">${esc(s.ip_address || '')}</div>
            <div class="tc-sub">آخرین فعالیت: ${timeAgo(s.last_active_at || s.created_at)}</div>
          </div>
          ${Number(s.is_current) ? '' : `<button class="btn-danger sm" onclick="revokeSessionItem(${Number(s.id)})">خروج</button>`}
        </div>`).join('') : emptyState('🔒', 'نشست دیگری ثبت نشده', 'نشست فعلی شما امن است')}
      ${list.filter(s => !Number(s.is_current)).length > 1 ? `<button class="btn-outline" onclick="logout(true)">خروج از همه دستگاه‌ها</button>` : ''}
    `);
  } catch (e) { toast(e.message, 'error'); closeSheet(); }
}
function shortDevice(ua) {
  const s = String(ua || '');
  if (!s) return 'مرورگر وب';
  const os = /Android/i.test(s) ? 'Android' : /iPhone|iPad|iOS/i.test(s) ? 'iOS' : /Windows/i.test(s) ? 'Windows' : /Mac OS/i.test(s) ? 'macOS' : /Linux/i.test(s) ? 'Linux' : '';
  const br = /Edg\//.test(s) ? 'Edge' : /Chrome\//.test(s) ? 'Chrome' : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : '';
  return (br || os) ? [br, os].filter(Boolean).join(' · ') : s.slice(0, 40);
}
function deviceIcon(ua) { return /Android|iPhone|Mobile/i.test(String(ua || '')) ? '📱' : '💻'; }
const revokeSessionItem = lockable(async function (id) {
  try {
    await API.revokeSession(id);
    toast('نشست بسته شد', 'success');
    openSessionsSheet();
  } catch (e) { toast(e.message, 'error'); }
});

async function openReferralsSheet() {
  openSheet(`<div class="sheet-drag"></div><div class="sheet-title">👥 زیرمجموعه‌ها</div>${skelRows(2)}`);
  try {
    const res = await API.getReferrals();
    if (!isSheetOpen()) return;
    const s = res.stats || {};
    const invited = Number(res.total_invited ?? s.total_invited ?? 0);
    const earned  = Number(res.total_earned ?? s.total_reward_paid ?? 0);
    const list = res.invited_users || res.data || [];
    openSheet(`
      <div class="sheet-drag"></div>
      <div class="sheet-title">👥 دعوت و زیرمجموعه‌ها</div>
      <div class="info-grid">
        ${infoBox('👤', 'دعوت‌شده‌ها', numFa(invited) + ' نفر')}
        ${infoBox('🎁', 'پاداش دریافتی', numFa(earned) + ' تومان')}
      </div>
      ${res.reward_per_invite ? `<p class="confirm-text" style="font-size:.82rem">به ازای هر دعوت موفق ${numFa(res.reward_per_invite)} تومان پاداش می‌گیرید.</p>` : ''}
      ${list.length ? list.map(r => `
        <div class="session-card">
          <div>
            <div class="sc-title">${esc(r.referred_name || r.name || 'کاربر جدید')}</div>
            <div class="sc-sub">${esc(r.referred_phone || r.phone || '')}</div>
          </div>
          <div style="text-align:left">
            ${Number(r.reward_amount) ? `<div style="font-weight:900;color:var(--success);font-size:.82rem">+${numFa(r.reward_amount)} ت</div>` : ''}
            <div class="tc-sub">${timeAgo(r.created_at)}</div>
          </div>
        </div>`).join('') : emptyState('🎁', 'هنوز کسی را دعوت نکرده‌اید', 'لینک دعوت خود را برای دوستانتان بفرستید', { label:'دعوت دوستان', on:'openInvite()' })}
    `);
  } catch (e) { toast(e.message, 'error'); closeSheet(); }
}

function openReportSheet(type, id) {
  openSheet(`
    <div class="sheet-drag"></div>
    <div class="sheet-title">🚩 گزارش تخلف</div>
    <div class="field-row"><label for="repReason">علت گزارش</label>
      <textarea class="inp" id="repReason" rows="3" maxlength="400" placeholder="لینک خراب، کلاهبرداری، محتوای نامناسب…"></textarea>
    </div>
    <button class="btn-primary" onclick="submitReportItem('${esc(type)}',${Number(id)})">ثبت گزارش</button>
  `);
}
const submitReportItem = lockable(async function (type, id) {
  const reason = document.getElementById('repReason')?.value.trim();
  if (!reason) { toast('علت گزارش را بنویسید', 'error'); return; }
  try {
    await API.submitReport(type, id, reason);
    closeSheet();
    toast('گزارش شما ثبت شد و توسط مدیریت بررسی می‌شود', 'success');
  } catch (e) { toast(e.message, 'error'); }
});

window.toast = toast;
