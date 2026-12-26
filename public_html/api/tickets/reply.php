<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

if (method() !== 'POST') fail('متد نامعتبر', 405);
$user     = requireAuth();
$ticketId = (int)($_GET['ticketId'] ?? 0);
$action   = trim((string)input('action', 'reply'));

$ticket = DB::row('SELECT * FROM tickets WHERE id=? AND user_id=? LIMIT 1', [$ticketId, $user['id']]);
if (!$ticket) fail('تیکت یافت نشد', 404);

if ($action === 'rate') {
    $rating = max(1, min(5, (int)input('rating', 5)));
    DB::run('UPDATE tickets SET satisfaction_rating=? WHERE id=?', [$rating, $ticketId]);
    ok(['satisfaction_rating' => $rating]);
}

if ($action === 'close') {
    DB::run("UPDATE tickets SET status='closed', updated_at=? WHERE id=?", [date('Y-m-d H:i:s'), $ticketId]);
    ok(['status' => 'closed']);
}

if ($ticket['status'] === 'closed') {
    fail('این تیکت بسته شده است');
}

$body = mb_substr(trim((string)input('body', '')), 0, 2000);
if ($body === '') fail('متن پیام نمی‌تواند خالی باشد');

$now = date('Y-m-d H:i:s');
DB::run(
    'INSERT INTO ticket_messages (ticket_id, sender_id, body, is_admin, created_at) VALUES (?,?,?,0,?)',
    [$ticketId, $user['id'], $body, $now]
);
DB::run("UPDATE tickets SET status='open', updated_at=? WHERE id=?", [$now, $ticketId]);
ok();
