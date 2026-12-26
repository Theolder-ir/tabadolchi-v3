<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin    = requireAdmin('tickets.assign');
$ticketId = (int)($_GET['ticketId'] ?? 0);
$ticket   = DB::row('SELECT * FROM tickets WHERE id=? LIMIT 1', [$ticketId]);
if (!$ticket) fail('تیکت یافت نشد', 404);

$raw = input('admin_id');
$assigneeId = ($raw === null || $raw === '' || $raw === 0 || $raw === '0') ? null : (int)$raw;

if ($assigneeId !== null) {
    $assignee = DB::row('SELECT id, name, status, is_admin, admin_role FROM users WHERE id=? LIMIT 1', [$assigneeId]);
    if (!$assignee || Security::roleOf($assignee) === '') fail('مدیر انتخاب‌شده معتبر نیست', 404);
    if ($assignee['status'] !== 'active') fail('مدیر انتخاب‌شده فعال نیست', 409);
    if (!Security::hasPermission($assignee, 'tickets.view')) fail('مدیر انتخاب‌شده مجوز مشاهده تیکت‌ها را ندارد', 409);
}

DB::run('UPDATE tickets SET assigned_admin_id=?, updated_at=? WHERE id=?', [$assigneeId, date('Y-m-d H:i:s'), $ticketId]);
if ($assigneeId !== null && $assigneeId !== (int)$admin['id']) {
    notify($assigneeId, 'info', 'ارجاع تیکت 🎫', 'تیکت #' . $ticketId . ' («' . $ticket['subject'] . '») به شما ارجاع شد.', 'system');
}
Security::audit((int)$admin['id'], $assigneeId ? 'ticket.assign' : 'ticket.unassign', 'ticket', $ticketId,
    ['from' => $ticket['assigned_admin_id'] ? (int)$ticket['assigned_admin_id'] : null, 'to' => $assigneeId]);
ok(['ticket_id' => $ticketId, 'assigned_admin_id' => $assigneeId]);
