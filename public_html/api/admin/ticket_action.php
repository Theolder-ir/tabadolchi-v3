<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$admin    = requireAdmin('tickets.reply');
$ticketId = (int)($_GET['ticketId'] ?? 0);
$action   = trim((string)input('action', ''));

$ticket = DB::row('SELECT * FROM tickets WHERE id=? LIMIT 1', [$ticketId]);
if (!$ticket) fail('تیکت یافت نشد', 404);
$now = date('Y-m-d H:i:s');

if ($action === 'reply') {
    $body = mb_substr(trim((string)input('body', '')), 0, 2000);
    if ($body === '') fail('متن پاسخ نمی‌تواند خالی باشد');
    DB::run(
        'INSERT INTO ticket_messages (ticket_id, sender_id, body, is_admin, created_at) VALUES (?,?,?,1,?)',
        [$ticketId, $admin['id'], $body, $now]
    );
    DB::run("UPDATE tickets SET status='answered', assigned_admin_id=COALESCE(assigned_admin_id, ?), updated_at=? WHERE id=?", [$admin['id'], $now, $ticketId]);
    notify((int)$ticket['user_id'], 'info', 'پاسخ جدید پشتیبانی 💬', 'به تیکت «' . $ticket['subject'] . '» پاسخ داده شد.');
    Security::audit((int)$admin['id'], 'ticket.reply', 'ticket', $ticketId);
    ok();
}

if ($action === 'close') {
    DB::run("UPDATE tickets SET status='closed', updated_at=? WHERE id=?", [$now, $ticketId]);
    notify((int)$ticket['user_id'], 'info', 'تیکت بسته شد', 'تیکت «' . $ticket['subject'] . '» توسط پشتیبانی بسته شد.');
    Security::audit((int)$admin['id'], 'ticket.close', 'ticket', $ticketId);
    ok();
}

if ($action === 'open') {
    DB::run("UPDATE tickets SET status='open', updated_at=? WHERE id=?", [$now, $ticketId]);
    Security::audit((int)$admin['id'], 'ticket.reopen', 'ticket', $ticketId);
    ok();
}

if ($action === 'note') {
    $note = mb_substr(trim((string)input('internal_note', '')), 0, 400);
    DB::run('UPDATE tickets SET admin_internal_note=? WHERE id=?', [$note, $ticketId]);
    Security::audit((int)$admin['id'], 'ticket.note', 'ticket', $ticketId);
    ok();
}

fail('عملیات نامعتبر است');
