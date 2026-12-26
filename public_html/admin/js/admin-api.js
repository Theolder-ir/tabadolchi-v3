/* تبادل‌چی — Admin API layer (v3). Uses apiRequest()/getToken() from ../frontend/js/api.js */
(function () {
  const qs = (p = {}) => {
    const o = {};
    Object.keys(p).forEach(k => { if (p[k] !== '' && p[k] !== null && p[k] !== undefined) o[k] = p[k]; });
    const s = new URLSearchParams(o).toString();
    return s ? '?' + s : '';
  };
  const req = (m, path, body) => apiRequest(m, path, body || null);

  window.AdminAPI = {
    me:            () => req('GET', '/users/me'),
    permissions:   () => req('GET', '/admin/permissions'),
    dashboard:     (range = '30d') => req('GET', '/admin/dashboard' + qs({ range })),

    ads:           (p) => req('GET', '/admin/ads' + qs(p)),
    reviewAd:      (id, d) => req('POST', `/admin/ads/${id}/review`, d),
    editAd:        (id, d) => req('PATCH', `/admin/ads/${id}`, d),
    pinAd:         (id, d) => req('POST', `/admin/ads/${id}/pin`, d),
    deleteAd:      (id, reason) => req('DELETE', `/admin/ads/${id}`, { reason }),

    tasks:         (p) => req('GET', '/admin/tasks' + qs(p)),
    disputes:      (p) => req('GET', '/admin/disputes' + qs(p)),
    resolveDispute:(id, d) => req('POST', `/admin/disputes/${id}/resolve`, d),

    users:         (p) => req('GET', '/admin/users' + qs(p)),
    user:          (id) => req('GET', `/admin/users/${id}`),
    patchUser:     (id, d) => req('PATCH', `/admin/users/${id}`, d),
    revokeSessions:(id, d) => req('POST', `/admin/users/${id}/sessions/revoke`, d),

    withdrawals:   (p) => req('GET', '/admin/withdrawals' + qs(p)),
    resolveW:      (id, d) => req('POST', `/admin/withdrawals/${id}/resolve`, d),
    finance:       (p) => req('GET', '/admin/finance' + qs(p)),

    tickets:       (p) => req('GET', '/admin/tickets' + qs(p)),
    ticket:        (id) => req('GET', `/admin/tickets/${id}`),
    ticketAction:  (id, d) => req('POST', `/admin/tickets/${id}/action`, d),
    assignTicket:  (id, adminId) => req('POST', `/admin/tickets/${id}/assign`, { admin_id: adminId }),

    reports:       (p) => req('GET', '/admin/reports' + qs(p)),
    resolveReport: (d) => req('POST', '/admin/reports', d),
    massNotify:    (d) => req('POST', '/admin/notifications/mass', d),

    roles:         () => req('GET', '/admin/roles'),
    createRole:    (d) => req('POST', '/admin/roles', d),
    updateRole:    (slug, d) => req('PATCH', `/admin/roles/${encodeURIComponent(slug)}`, d),
    deleteRole:    (slug) => req('DELETE', `/admin/roles/${encodeURIComponent(slug)}`),
    assignAdmin:   (d) => req('POST', '/admin/admins', d),
    revokeAdmin:   (id, reason) => req('DELETE', `/admin/admins/${id}`, { reason }),

    vipPlans:      () => req('GET', '/admin/vip-plans'),
    createVip:     (d) => req('POST', '/admin/vip-plans', d),
    updateVip:     (code, d) => req('PATCH', `/admin/vip-plans/${encodeURIComponent(code)}`, d),
    deleteVip:     (code) => req('DELETE', `/admin/vip-plans/${encodeURIComponent(code)}`),

    audit:         (p) => req('GET', '/admin/audit-logs' + qs(p)),
    settings:      () => req('GET', '/admin/settings'),
    saveSettings:  (d) => req('PATCH', '/admin/settings', d),
    health:        () => req('GET', '/admin/system/health'),
    maintenance:   (enabled, message) => req('POST', '/admin/system/maintenance', { enabled, message }),

    /** دانلود CSV با توکن (fetch → blob) */
    async exportCsv(type, p = {}) {
      const res = await fetch(API_BASE + '/admin/export' + qs(Object.assign({ type }, p)), {
        headers: { Authorization: 'Bearer ' + getToken() },
      });
      if (!res.ok) {
        let msg = 'خطا در دریافت خروجی';
        try { msg = (await res.json()).error || msg; } catch (e) { /* not json */ }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const m = cd.match(/filename="([^"]+)"/);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = m ? m[1] : `tabadolchi-${type}.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    },
  };
})();
