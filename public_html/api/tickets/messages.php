<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user     = requireAuth();
$ticketId = (int)($_GET['ticketId'] ?? 0);

$ticket = DB::row('SELECT * FROM tickets WHERE id=? AND user_id=? LIMIT 1', [$ticketId, $user['id']]);
if (!$ticket && Security::hasPermission($user, 'tickets.view')) {
    // دسترسی مدیر فقط با مجوز tickets.view؛ شماره تماس بدون users.view_phone ماسک می‌شود
    $ticket = DB::row('SELECT t.*, u.name user_name, u.phone user_phone FROM tickets t JOIN users u ON u.id=t.user_id WHERE t.id=? LIMIT 1', [$ticketId]);
    if ($ticket && !Security::hasPermission($user, 'users.view_phone')) {
        $ticket['user_phone'] = Security::maskPhone($ticket['user_phone']);
    }
}
if (!$ticket) fail('تیکت یافت نشد', 404);

$msgs = DB::rows('SELECT * FROM ticket_messages WHERE ticket_id=? ORDER BY created_at ASC', [$ticketId]);
ok(['ticket' => $ticket, 'messages' => $msgs]);
