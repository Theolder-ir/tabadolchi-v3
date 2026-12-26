/* تبادل‌چی — Admin UI kit v3: icons, format, toasts, dialogs, drawer, tables, pure-SVG charts */
(function () {
  /* ── Icons (stroke, 24 grid) ── */
  const P = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
    megaphone: '<path d="M3 11v3a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 8a5 5 0 0 1 0 8"/><path d="M18 5a9 9 0 0 1 0 14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkSq: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
    scale: '<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 0 0 6 0L6 7zM18 7l-3 7a3 3 0 0 0 6 0l-3-7z"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/><path d="M6 6V5a2 2 0 0 1 2-2h9"/>',
    bank: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12" stroke-dasharray="2 2"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    crown: '<path d="m3 7 4 4 5-7 5 7 4-4-2 12H5z"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    scroll: '<path d="M8 3h11a2 2 0 0 1 2 2v2h-4"/><path d="M17 7v12a2 2 0 0 1-4 0v-2H3v2a2 2 0 0 0 2 2h10"/><path d="M8 3a2 2 0 0 0-2 2v12M10 8h4M10 12h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17 5 12l5-5M5 12h11"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    pin: '<path d="M9 4h6l-1 5 3 3H7l3-3zM12 15v6"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
    device: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.4-.4-2.6z"/>',
    filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    arrowL: '<path d="M15 6l-6 6 6 6"/>',
    arrowR: '<path d="M9 6l6 6-6 6"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>',
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.info}</svg>`;
  const hydrateIcons = (root = document) => root.querySelectorAll('[data-ic]').forEach(el => {
    el.outerHTML = icon(el.dataset.ic, el.dataset.sm ? 'sm' : '');
  });

  /* ── Format ── */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n === null || n === undefined || n === '') ? '—' : Number(n).toLocaleString('fa-IR');
  const toman = (n) => (n === null || n === undefined) ? '—' : num(n) + ' ت';
  const short = (n) => {
    n = Number(n || 0);
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' میلیارد';
    if (a >= 1e6) return (n / 1e6).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' میلیون';
    if (a >= 1e4) return (n / 1e3).toLocaleString('fa-IR', { maximumFractionDigits: 0 }) + ' هزار';
    return n.toLocaleString('fa-IR');
  };
  const parseDate = (s) => s ? new Date(String(s).replace(' ', 'T')) : null;
  const date = (s) => { const d = parseDate(s); return d && !isNaN(d) ? d.toLocaleDateString('fa-IR') : '—'; };
  const dateTime = (s) => {
    const d = parseDate(s);
    if (!d || isNaN(d)) return '—';
    return d.toLocaleDateString('fa-IR') + ' · ' + d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  };
  const ago = (s) => {
    const d = parseDate(s);
    if (!d || isNaN(d)) return '—';
    const sec = Math.round((Date.now() - d.getTime()) / 1000);
    if (sec < 60) return 'لحظاتی پیش';
    if (sec < 3600) return num(Math.floor(sec / 60)) + ' دقیقه پیش';
    if (sec < 86400) return num(Math.floor(sec / 3600)) + ' ساعت پیش';
    if (sec < 86400 * 30) return num(Math.floor(sec / 86400)) + ' روز پیش';
    return date(s);
  };
  const initial = (name) => esc((String(name || '؟').trim()[0] || '؟').toUpperCase());

  const STATUS = {
    active: ['فعال', 'green'], blocked: ['مسدود', 'red'], pending: ['در انتظار', 'amber'], restricted: ['محدود', 'amber'],
    approved: ['تاییدشده', 'green'], rejected: ['ردشده', 'red'], revision: ['نیازمند اصلاح', 'amber'], paused: ['متوقف', 'blue'],
    completed: ['تکمیل', 'violet'], cancelled: ['لغوشده', ''], expired: ['منقضی', ''],
    progress: ['در حال انجام', 'blue'], wait: ['منتظر بررسی', 'amber'], done: ['انجام‌شده', 'green'], dispute: ['در اختلاف', 'red'],
    paid: ['پرداخت‌شده', 'green'], open: ['باز', 'amber'], answered: ['پاسخ داده شد', 'blue'], closed: ['بسته', ''],
    resolved: ['مختومه', 'green'], need_info: ['نیاز به اطلاعات', 'amber'], reviewed: ['بررسی‌شده', 'blue'], dismissed: ['ردشده', ''],
    action_taken: ['اقدام شد', 'green'], failed: ['ناموفق', 'red'], reversed: ['برگشتی', 'amber'],
  };
  const badge = (st) => { const [t, c] = STATUS[st] || [st || '—', '']; return `<span class="badge ${c}">${esc(t)}</span>`; };

  /* ── Toasts ── */
  function toast(msg, type = 'ok', ms = 3600) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = icon(type === 'err' ? 'alert' : type === 'info' ? 'info' : 'ok') + `<div>${esc(msg)}</div>`;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms);
  }

  /* ── Scrim (shared by drawer/modal/palette/mobile nav) ── */
  const layers = [];
  function scrimSync() { document.getElementById('scrim').classList.toggle('on', layers.length > 0); }
  function pushLayer(name, close) { layers.push({ name, close }); scrimSync(); }
  function popLayer(name) { const i = layers.map(l => l.name).lastIndexOf(name); if (i >= 0) layers.splice(i, 1); scrimSync(); }
  function closeTop() { const l = layers[layers.length - 1]; if (l) l.close(); }

  /* ── Modal ── */
  let modalSeq = 0;
  function modal({ title, body = '', icon: ic = 'info', danger = false, wide = false, actions = [], onMount }) {
    return new Promise((resolve) => {
      const id = 'm' + (++modalSeq);
      const wrap = document.getElementById('modalWrap');
      const el = document.createElement('div');
      el.className = 'modal' + (wide ? ' wide' : '');
      el.setAttribute('role', 'dialog');
      el.innerHTML = `
        <div class="modal-h"><div class="modal-ic ${danger ? 'danger' : ''}">${icon(ic)}</div><h3>${esc(title)}</h3>
          <button class="icon-btn" data-x type="button" aria-label="بستن">${icon('x', 'sm')}</button></div>
        <div class="modal-b">${body}</div>
        <div class="modal-f">${actions.map((a, i) => `<button type="button" class="btn ${a.cls || ''}" data-a="${i}">${esc(a.label)}</button>`).join('')}</div>`;
      wrap.appendChild(el);
      requestAnimationFrame(() => el.classList.add('on'));
      const close = (val) => {
        popLayer(id);
        el.classList.remove('on');
        setTimeout(() => el.remove(), 230);
        resolve(val);
      };
      pushLayer(id, () => close(null));
      el.querySelector('[data-x]').onclick = () => close(null);
      el.querySelectorAll('[data-a]').forEach(b => {
        b.onclick = async () => {
          const a = actions[+b.dataset.a];
          if (a.handler) {
            b.disabled = true;
            try {
              const r = await a.handler(el);
              if (r !== false) close(r === undefined ? true : r);
            } catch (e) { toast(e.message, 'err'); }
            b.disabled = false;
          } else close(a.value === undefined ? null : a.value);
        };
      });
      if (onMount) onMount(el);
      const f = el.querySelector('input,select,textarea');
      if (f) setTimeout(() => f.focus(), 60);
    });
  }
  function confirmDialog({ title, text, okLabel = 'تایید', danger = false, reasonLabel = null, reasonRequired = false }) {
    const body = `<p>${esc(text)}</p>${reasonLabel ? `<div class="field mt"><label>${esc(reasonLabel)}</label><textarea class="inp" data-reason rows="3"></textarea></div>` : ''}`;
    return modal({
      title, body, icon: danger ? 'alert' : 'info', danger,
      actions: [
        { label: 'انصراف', cls: 'ghost', value: null },
        { label: okLabel, cls: danger ? 'danger' : 'primary', handler: (el) => {
          if (!reasonLabel) return true;
          const v = el.querySelector('[data-reason]').value.trim();
          if (reasonRequired && v.length < 3) { toast('لطفاً دلیل را (حداقل ۳ کاراکتر) بنویسید', 'err'); return false; }
          return { reason: v };
        } },
      ],
    });
  }
  /** فرم در مودال؛ fields: [{name,label,type,value,options,hint,required,dir}] → Promise<values|null> */
  function formDialog({ title, fields, okLabel = 'ذخیره', icon: ic = 'edit', danger = false, wide = false, intro = '', submit }) {
    const body = (intro ? `<p style="margin-bottom:12px">${intro}</p>` : '') + `<div class="form-grid" style="grid-template-columns:1fr">` + fields.map(f => fieldHtml(f)).join('') + `</div>`;
    return modal({
      title, body, icon: ic, danger, wide,
      actions: [
        { label: 'انصراف', cls: 'ghost', value: null },
        { label: okLabel, cls: danger ? 'danger' : 'primary', handler: async (el) => {
          const vals = readFields(el, fields);
          for (const f of fields) {
            if (f.required && (vals[f.name] === '' || vals[f.name] === null)) { toast(`«${f.label}» الزامی است`, 'err'); return false; }
          }
          if (submit) { const r = await submit(vals); return r === undefined ? vals : r; }
          return vals;
        } },
      ],
    });
  }
  function fieldHtml(f) {
    const v = f.value ?? '';
    let inp;
    if (f.type === 'select') {
      inp = `<select class="sel" name="${f.name}">${f.options.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      inp = `<textarea class="inp" name="${f.name}" rows="${f.rows || 3}" ${f.dir ? `dir="${f.dir}"` : ''}>${esc(v)}</textarea>`;
    } else if (f.type === 'switch') {
      inp = `<label class="chk"><span class="switch"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}><span></span></span>${esc(f.switchLabel || '')}</label>`;
    } else {
      inp = `<input class="inp" name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.dir ? `dir="${f.dir}"` : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''}>`;
    }
    return `<div class="field"><label>${esc(f.label)}${f.required ? ' *' : ''}</label>${inp}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`;
  }
  function readFields(root, fields) {
    const out = {};
    fields.forEach(f => {
      const el = root.querySelector(`[name="${f.name}"]`);
      if (!el) return;
      if (f.type === 'switch') out[f.name] = el.checked;
      else out[f.name] = el.value.trim();
    });
    return out;
  }

  /* ── Drawer ── */
  function openDrawer(html) {
    const d = document.getElementById('drawer');
    d.innerHTML = html;
    d.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => d.classList.add('on'));
    if (!layers.some(l => l.name === 'drawer')) pushLayer('drawer', closeDrawer);
    d.querySelectorAll('[data-close-drawer]').forEach(b => b.onclick = closeDrawer);
    return d;
  }
  function closeDrawer() {
    const d = document.getElementById('drawer');
    d.classList.remove('on');
    d.setAttribute('aria-hidden', 'true');
    popLayer('drawer');
  }

  /* ── Table + pager ── */
  /** cols: [{label, key?, render?(row), cls?, full?}] */
  function table(cols, rows, { onRow = null, empty = 'موردی یافت نشد', rowId = 'id' } = {}) {
    if (!rows || !rows.length) return `<div class="tbl-wrap"><div class="empty">${icon('search')}<div>${esc(empty)}</div></div></div>`;
    return `<div class="tbl-wrap"><table class="tbl resp"><thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>` +
      rows.map(r => `<tr ${onRow ? `class="click" data-row="${esc(r[rowId])}"` : ''}>` +
        cols.map(c => `<td data-l="${esc(c.label)}" class="${c.cls || ''} ${c.full ? 'full' : ''}">${String(c.render ? c.render(r) : esc(r[c.key])).trim()}</td>`).join('') +
        `</tr>`).join('') + `</tbody></table></div>`;
  }
  function bindRows(root, handler) {
    root.querySelectorAll('tr[data-row]').forEach(tr => tr.addEventListener('click', (e) => {
      if (e.target.closest('button,a,select,input,label')) return;
      handler(tr.dataset.row);
    }));
  }
  function pager(res, onPage) {
    if (!res || !res.pages || res.pages <= 1) return res && res.total !== undefined ? `<div class="pager"><span>${num(res.total)} مورد</span></div>` : '';
    const p = res.page, n = res.pages;
    const pages = [];
    for (let i = Math.max(1, p - 2); i <= Math.min(n, p + 2); i++) pages.push(i);
    const id = 'pg' + Math.random().toString(36).slice(2, 7);
    setTimeout(() => document.querySelectorAll(`[data-pg="${id}"]`).forEach(b => b.onclick = () => onPage(+b.dataset.p)), 0);
    return `<div class="pager"><span>${num(res.total)} مورد · صفحه ${num(p)} از ${num(n)}</span><div class="btn-row">
      <button class="btn sm pg" data-pg="${id}" data-p="${p - 1}" ${p <= 1 ? 'disabled' : ''} aria-label="قبلی">${icon('arrowR', 'sm')}</button>
      ${pages.map(i => `<button class="btn sm pg ${i === p ? 'active' : ''}" data-pg="${id}" data-p="${i}">${num(i)}</button>`).join('')}
      <button class="btn sm pg" data-pg="${id}" data-p="${p + 1}" ${p >= n ? 'disabled' : ''} aria-label="بعدی">${icon('arrowL', 'sm')}</button></div></div>`;
  }
  const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const skeleton = (rows = 5) => `<div class="card"><div class="sk" style="height:22px;width:40%;margin-bottom:16px"></div>${Array.from({ length: rows }, () => '<div class="sk" style="height:40px;margin-bottom:8px"></div>').join('')}</div>`;

  /* ── Charts (pure SVG) ── */
  const C = { violet: '#7c5cff', blue: '#5b8cff', cyan: '#22d3ee', green: '#22c55e', amber: '#f5a524', rose: '#f43f5e' };
  let chartSeq = 0;
  /** series: [{key,label,color}], data: rows with .label */
  function lineChart(data, series, { height = 220, money = false } = {}) {
    const id = 'ch' + (++chartSeq);
    const W = chartW(), H = height, pl = 8, pr = 44, pt = 14, pb = 26;
    const max = Math.max(1, ...data.flatMap(d => series.map(s => Number(d[s.key] || 0))));
    const nice = niceMax(max);
    const x = (i) => pl + (data.length <= 1 ? 0 : i * (W - pl - pr) / (data.length - 1));
    const y = (v) => pt + (H - pt - pb) * (1 - v / nice);
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const v = nice * i / 4, yy = y(v);
      g += `<line class="grid-l" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/><text class="ax" x="${W - pr + 6}" y="${yy + 3}">${money ? short(v) : num(Math.round(v))}</text>`;
    }
    const step = Math.max(1, Math.ceil(data.length / 8));
    const showLbl = (i) => i === data.length - 1 || (i % step === 0 && data.length - 1 - i >= step * 0.7);
    data.forEach((d, i) => { if (showLbl(i)) g += `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(faDigits(d.label))}</text>`; });
    let paths = '';
    series.forEach((s, si) => {
      const pts = data.map((d, i) => [x(i), y(Number(d[s.key] || 0))]);
      const line = smooth(pts, y(0), pt);
      const len = Math.round(pathLen(pts) * 1.15 + 20);
      paths += `<defs><linearGradient id="${id}g${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".28"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>`;
      paths += `<path class="area" d="${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="url(#${id}g${si})"/>`;
      paths += `<path class="ln draw" style="--len:${len}" d="${line}" stroke="${s.color}"/>`;
    });
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار">${g}${paths}<line class="guide" x1="0" x2="0" y1="${pt}" y2="${H - pb}"/>${series.map((s, si) => `<circle class="pt" data-s="${si}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2" style="opacity:0" cx="0" cy="0"/>`).join('')}<rect class="hit" x="${pl}" y="0" width="${W - pl - pr}" height="${H}" fill="transparent"/></svg>`;
    setTimeout(() => bindLineHover(id, data, series, { x, y, money }), 0);
    return `<div class="chart" id="${id}">${svg}<div class="chart-tip"></div></div><div class="legend mt">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>`;
  }
  function bindLineHover(id, data, series, { x, y, money }) {
    const root = document.getElementById(id);
    if (!root) return;
    const svg = root.querySelector('svg'), tip = root.querySelector('.chart-tip'), guide = root.querySelector('.guide');
    const pts = root.querySelectorAll('.pt');
    const vb = svg.viewBox.baseVal;
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      const sx = (e.clientX - r.left) / r.width * vb.width;
      let best = 0, bd = Infinity;
      data.forEach((_, i) => { const d = Math.abs(x(i) - sx); if (d < bd) { bd = d; best = i; } });
      const px = x(best);
      guide.setAttribute('x1', px); guide.setAttribute('x2', px); guide.style.opacity = .4;
      pts.forEach((c, si) => { c.setAttribute('cx', px); c.setAttribute('cy', y(Number(data[best][series[si].key] || 0))); c.style.opacity = 1; });
      tip.innerHTML = `<b>${esc(data[best].date ? date(data[best].date) : data[best].label)}</b>` + series.map(s => `<div><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-inline-end:6px"></i>${esc(s.label)}: <b>${money ? toman(data[best][s.key]) : num(data[best][s.key])}</b></div>`).join('');
      const tx = px / vb.width * r.width;
      const tw = tip.offsetWidth;
      const left = Math.min(Math.max(4, tx - tw / 2), r.width - tw - 4);
      tip.style.transform = `translate(${left}px, 0)`;
      tip.style.opacity = 1;
    };
    const leave = () => { tip.style.opacity = 0; guide.style.opacity = 0; pts.forEach(c => c.style.opacity = 0); };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerleave', leave);
  }
  function barChart(data, key, { color = C.cyan, height = 200, money = false, label = '' } = {}) {
    const id = 'ch' + (++chartSeq);
    const W = chartW(), H = height, pl = 8, pr = 44, pt = 12, pb = 26;
    const max = niceMax(Math.max(1, ...data.map(d => Number(d[key] || 0))));
    const bw = (W - pl - pr) / Math.max(1, data.length);
    const y = (v) => pt + (H - pt - pb) * (1 - v / max);
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line class="grid-l" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${W - pr + 6}" y="${y(v) + 3}">${money ? short(v) : num(Math.round(v))}</text>`; }
    const step = Math.max(1, Math.ceil(data.length / 8));
    const bars = data.map((d, i) => {
      const v = Number(d[key] || 0), h = Math.max(v > 0 ? 2 : 0, (H - pt - pb) - (y(v) - pt));
      const bx = pl + i * bw + bw * .18;
      return `<rect class="bar" style="animation-delay:${Math.min(i * 18, 500)}ms" x="${bx}" y="${H - pb - h}" width="${bw * .64}" height="${h}" rx="${Math.min(5, bw * .25)}" fill="url(#${id}bg)"><title>${esc(d.label)}: ${money ? toman(v) : num(v)}</title></rect>` +
        ((i === data.length - 1 || (i % step === 0 && data.length - 1 - i >= step * 0.7)) ? `<text class="ax" x="${bx + bw * .32}" y="${H - 6}" text-anchor="middle">${esc(faDigits(d.label))}</text>` : '');
    }).join('');
    return `<div class="chart" id="${id}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><defs><linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${C.violet}" stop-opacity=".55"/></linearGradient></defs>${g}${bars}</svg></div>`;
  }
  function donut(items, { center = '', sub = '' } = {}) {
    const total = items.reduce((a, b) => a + Number(b.value || 0), 0);
    const R = 60, r = 42, cx = 80, cy = 80;
    let a0 = -Math.PI / 2, segs = '';
    if (total <= 0) segs = `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="var(--surface-3)" stroke-width="${R - r}"/>`;
    else items.forEach(it => {
      const v = Number(it.value || 0);
      if (v <= 0) return;
      const a1 = a0 + v / total * Math.PI * 2 - (items.length > 1 ? 0.02 : 0);
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (a, rad) => `${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`;
      if (v === total) segs += `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="${it.color}" stroke-width="${R - r}"/>`;
      else segs += `<path class="donut-seg" fill="${it.color}" d="M${p(a0, R)} A${R},${R} 0 ${large} 1 ${p(a1, R)} L${p(a1, r)} A${r},${r} 0 ${large} 0 ${p(a0, r)} Z"><title>${esc(it.label)}: ${toman(v)}</title></path>`;
      a0 = a1 + (items.length > 1 ? 0.02 : 0);
    });
    return `<div class="donut-wrap"><svg viewBox="0 0 160 160" role="img" aria-label="ترکیب">${segs}<text x="80" y="78" text-anchor="middle" style="fill:var(--text);font-weight:900;font-size:15px">${esc(center)}</text><text x="80" y="96" text-anchor="middle" style="fill:var(--text-3);font-size:10px">${esc(sub)}</text></svg>
      <div class="legend" style="flex-direction:column;gap:8px">${items.map(it => `<span><i style="background:${it.color}"></i>${esc(it.label)}: <b>${toman(it.value)}</b> <span class="muted">(${total ? num(Math.round(it.value / total * 100)) : '۰'}٪)</span></span>`).join('')}</div></div>`;
  }
  function hbars(items) {
    const max = Math.max(1, ...items.map(i => Number(i.value || 0)));
    return `<div class="hbar">${items.map((it, i) => `<div class="hbar-row"><span>${esc(it.label)}</span><div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(2, it.value / max * 100)}%;animation-delay:${i * 60}ms"></div></div><b style="text-align:end">${num(it.value)}</b></div>`).join('')}</div>`;
  }
  function chartW() { return window.innerWidth < 700 ? 380 : 640; }
  function niceMax(v) { if (v <= 4) return 4; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  function smooth(pts, yMax = Infinity, yMin = -Infinity) {
    const cl = (v) => Math.min(yMax, Math.max(yMin, v));
    if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[Math.max(0, i - 1)], [x1, y1] = pts[i], [x2, y2] = pts[i + 1], [x3, y3] = pts[Math.min(pts.length - 1, i + 2)];
      const t = .18;
      d += ` C${(x1 + (x2 - x0) * t).toFixed(1)},${cl(y1 + (y2 - y0) * t).toFixed(1)} ${(x2 - (x3 - x1) * t).toFixed(1)},${cl(y2 - (y3 - y1) * t).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`;
    }
    return d;
  }
  function pathLen(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; }
  const faDigits = (s) => String(s ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

  window.UI = {
    icon, hydrateIcons, esc, num, toman, short, date, dateTime, ago, initial, badge, STATUS, faDigits,
    toast, modal, confirmDialog, formDialog, fieldHtml, readFields, openDrawer, closeDrawer, closeTop, pushLayer, popLayer,
    table, bindRows, pager, debounce, skeleton, lineChart, barChart, donut, hbars, C,
  };
})();
