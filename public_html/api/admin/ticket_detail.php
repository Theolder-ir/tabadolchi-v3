<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin    = requireAdmin('tickets.view');
$ticketId = (int)($_GET['ticketId'] ?? 0);
$ticket = DB::row(
    'SELECT t.*, u.name user_name, u.phone user_phone, u.level user_level, aa.name assigned_admin_name
     FROM tickets t JOIN users u ON u.id=t.user_id LEFT JOIN users aa ON aa.id=t.assigned_admin_id
     WHERE t.id=? LIMIT 1',
    [$ticketId]
);
if (!$ticket) fail('تیکت یافت نشد', 404);
$ticket = admMaskRow($admin, $ticket, ['user_phone']);
$msgs = DB::rows(
    'SELECT m.id, m.sender_id, m.body, m.attachment_url, m.is_admin, m.created_at, s.name sender_name
     FROM ticket_messages m LEFT JOIN users s ON s.id=m.sender_id WHERE m.ticket_id=? ORDER BY m.created_at ASC, m.id ASC',
    [$ticketId]
);
ok(['ticket' => $ticket, 'messages' => $msgs]);
