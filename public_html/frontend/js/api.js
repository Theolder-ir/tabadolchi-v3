/* ═══════════════════════════════════════════════════════════
   تبادل‌چی v2 — Unified Client API Layer
   متصل به بک‌اند واقعی (PHP / REST API)
   ═══════════════════════════════════════════════════════════ */
const API_BASE = window.location.origin + '/api';

function getToken() { return localStorage.getItem('tbd_token') || ''; }
function setToken(t) { localStorage.setItem('tbd_token', t); }
function clearToken() {
  localStorage.removeItem('tbd_token');
  localStorage.removeItem('tbd_user');
}

async function apiRequest(method, path, body = null, raw = false) {
  const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;

  const opts = { method, headers, cache: 'no-store' };
  if (body && method !== 'GET') opts.body = JSON.stringify(body);

  let res;
  try {
    res = await fetch(API_BASE + path, opts);
  } catch (e) {
    throw new Error('اتصال به سرور برقرار نشد. وضعیت اینترنت خود را بررسی کنید.');
  }
  if (raw) return res;

  let json = null;
  try { json = await res.json(); } catch (e) { json = null; }

  if (res.status === 401 && path !== '/auth/verify-otp') {
    // اگر نشست منقضی یا ابطال شده باشد
    if (window.onSessionExpired) window.onSessionExpired(json && json.error);
  }
  if (res.status === 503 && json && json.maintenance) showMaintenanceOverlay(json.error);
  if (!res.ok || !json) {
    const msg = (json && json.error) ||
      (res.status === 429 ? 'تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.' :
       res.status >= 500 ? 'خطای موقت سرور (' + res.status + ')؛ لطفاً دوباره تلاش کنید.' :
       'خطا در ارتباط با سرور');
    const err = new Error(msg);
    err.status = res.status;
    err.data = json;
    throw err;
  }
  return json;
}

// پوشش تمام‌صفحه حالت تعمیر و نگهداری (وقتی ادمین maintenance_mode را روشن کند)
function showMaintenanceOverlay(msg) {
  if (document.getElementById('tbd-maint')) return;
  const d = document.createElement('div');
  d.id = 'tbd-maint';
  d.setAttribute('role', 'alertdialog');
  d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(8,8,20,.92);color:#fff;text-align:center;font-family:Vazirmatn,Tahoma,sans-serif';
  const box = document.createElement('div');
  box.style.cssText = 'max-width:360px';
  box.innerHTML = '<div style="font-size:3rem;margin-bottom:12px">🛠️</div><h2 style="margin:0 0 10px;font-size:1.2rem">در حال به‌روزرسانی</h2><p style="opacity:.8;line-height:1.9;margin:0 0 18px"></p><button style="font:inherit;padding:12px 22px;border-radius:14px;border:0;background:linear-gradient(135deg,#7c3aed,#06b6d4);color:#fff;font-weight:700">تلاش دوباره</button>';
  box.querySelector('p').textContent = msg || 'سامانه موقتاً در دسترس نیست. لطفاً دقایقی دیگر مراجعه کنید.';
  box.querySelector('button').onclick = () => location.reload();
  d.appendChild(box);
  document.body.appendChild(d);
}

const API = {
  // Public Config & Pricing
  getPublicSettings: () => apiRequest('GET', '/settings/public'),

  // Auth & Sessions
  sendOtp:     (phone) => apiRequest('POST', '/auth/send-otp', { phone }),
  verifyOtp:   (phone, code, invite, tfaPin) => apiRequest('POST', '/auth/verify-otp', {
    phone,
    code,
    invite_code: invite || undefined,
    tfa_pin: tfaPin || undefined,
  }),
  logout:      (allDevices = false) => apiRequest('POST', '/auth/logout', { all_devices: allDevices }),
  getSessions: () => apiRequest('GET', '/users/me/sessions'),
  revokeSession: (sessionId) => apiRequest('POST', '/users/me/sessions/revoke', { session_id: sessionId }),

  // User / Profile
  getMe:       () => apiRequest('GET', '/users/me'),
  updateMe:    (data) => apiRequest('PATCH', '/users/me', data),
  updateAvatar:(form) => fetch(API_BASE + '/users/me/avatar', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + getToken() },
    body: form,
  }).then(async r => {
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'خطا در آپلود تصویر');
    return j;
  }),
  buyVip:          (plan) => apiRequest('POST', '/users/me/vip', { plan }),
  getTransactions: (params = {}) => apiRequest('GET', '/users/me/transactions?' + new URLSearchParams(params)),
  getNotifications:(params = {}) => apiRequest('GET', '/users/me/notifications?' + new URLSearchParams(params)),
  markNotifsRead:  (id = null) => apiRequest('POST', '/users/me/notifications/read-all', id ? { id } : {}),
  toggle2fa:       (enabled, pin = '', currentPin = '') => apiRequest('PATCH', '/users/me/tfa', { enabled, pin, current_pin: currentPin }),
  getReferrals:    () => apiRequest('GET', '/users/me/referrals'),

  // Ads
  getAds:         (params = {}) => apiRequest('GET', '/ads?' + new URLSearchParams(params)),
  getUrgent:      () => apiRequest('GET', '/ads/urgent'),
  getPinned:      () => apiRequest('GET', '/ads/pinned'),
  getMyAds:       () => apiRequest('GET', '/ads/mine'),
  getAd:          (id) => apiRequest('GET', `/ads/${id}`),
  createAd:       (data) => apiRequest('POST', '/ads', data),
  startTask:      (adId) => apiRequest('POST', `/ads/${adId}/start`),
  toggleAdStatus: (adId, data = {}) => apiRequest('POST', `/ads/${adId}/status`, data),
  toggleBookmark: (adId) => apiRequest('POST', `/ads/${adId}/bookmark`),
  submitTask:     (adId, taskId, data) => apiRequest('POST', `/ads/${adId}/tasks/${taskId}/submit`, data),
  reviewTask:     (adId, taskId, data) => apiRequest('POST', `/ads/${adId}/tasks/${taskId}/review`, data),

  // Tasks
  getMyTasks:       () => apiRequest('GET', '/tasks/mine'),
  getPendingReview: () => apiRequest('GET', '/tasks/pending-review'),
  raiseDispute:     (id, reason) => apiRequest('POST', `/tasks/${id}/dispute`, { reason }),

  // Wallet
  chargeRequest:  (amount) => apiRequest('POST', '/wallet/charge/request', { amount }),
  withdraw:       (data) => apiRequest('POST', '/wallet/withdraw', data),
  getWithdrawals: () => apiRequest('GET', '/wallet/withdrawals/mine'),

  // Support Tickets
  getTickets:    () => apiRequest('GET', '/tickets/mine'),
  createTicket:  (data) => apiRequest('POST', '/tickets', data),
  getTicketMsgs: (id) => apiRequest('GET', `/tickets/${id}/messages`),
  replyTicket:   (id, body, action = 'reply', rating = null) =>
    apiRequest('POST', `/tickets/${id}/reply`, { body, action, rating }),

  // Social & Abuse Reports
  reportAbuse:   (data) => apiRequest('POST', '/social/report', data),
  submitReport:  (type, id, reason, reasonCode = 'other') => apiRequest('POST', '/social/report', {
    target_type: type, target_id: id, reason_code: reasonCode, description: reason,
  }),

  // Admin APIs
  adminDashboard:    (range = '30d') => apiRequest('GET', `/admin/dashboard?range=${range}`),
  adminAds:          (p = {}) => apiRequest('GET', '/admin/ads?' + new URLSearchParams(p)),
  adminReviewAd:     (id, data) => apiRequest('POST', `/admin/ads/${id}/review`, data),
  adminTasks:        (p = {}) => apiRequest('GET', '/admin/tasks?' + new URLSearchParams(p)),
  adminUsers:        (p = {}) => apiRequest('GET', '/admin/users?' + new URLSearchParams(p)),
  adminPatchUser:    (id, data) => apiRequest('PATCH', `/admin/users/${id}`, data),
  adminWithdrawals:  (p = {}) => apiRequest('GET', '/admin/withdrawals?' + new URLSearchParams(p)),
  adminResolveW:     (id, data) => apiRequest('POST', `/admin/withdrawals/${id}/resolve`, data),
  adminDisputes:     (p = {}) => apiRequest('GET', '/admin/disputes?' + new URLSearchParams(p)),
  adminResolveD:     (id, data) => apiRequest('POST', `/admin/disputes/${id}/resolve`, data),
  adminFinance:      (p = {}) => apiRequest('GET', '/admin/finance?' + new URLSearchParams(p)),
  adminSettings:     () => apiRequest('GET', '/admin/settings'),
  adminSaveSettings: (data) => apiRequest('PATCH', '/admin/settings', data),
  adminMassNotif:    (data) => apiRequest('POST', '/admin/notifications/mass', data),
  adminTickets:      (p = {}) => apiRequest('GET', '/admin/tickets?' + new URLSearchParams(p)),
  adminTicketAction: (id, data) => apiRequest('POST', `/admin/tickets/${id}/action`, data),
  adminRoles:        () => apiRequest('GET', '/admin/roles'),
  adminSaveRole:     (data) => apiRequest('POST', '/admin/roles', data),
  adminAuditLogs:    (p = {}) => apiRequest('GET', '/admin/audit-logs?' + new URLSearchParams(p)),
  adminReports:      (p = {}) => apiRequest('GET', '/admin/reports?' + new URLSearchParams(p)),
  adminResolveReport:(data) => apiRequest('POST', '/admin/reports', data),
};

window.API = API;
window.getToken = getToken;
window.setToken = setToken;
window.clearToken = clearToken;
