<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$data = DB::rows(
    "SELECT t.*,
       (SELECT body FROM ticket_messages WHERE ticket_id=t.id ORDER BY created_at DESC LIMIT 1) AS last_msg
     FROM tickets t
     WHERE t.user_id=?
     ORDER BY t.updated_at DESC, t.created_at DESC",
    [$user['id']]
);
ok(['data' => $data]);
