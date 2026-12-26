<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$data = DB::rows(
    "SELECT a.id, a.owner_id, a.category, a.title, a.need, a.done, a.reward_type, a.reward_amount,
            a.verify_method, a.is_pinned, a.is_urgent, a.created_at,
            u.name owner_name, u.reputation owner_rep
     FROM ads a
     JOIN users u ON u.id = a.owner_id
     WHERE a.status='approved' AND a.is_urgent=1 AND (a.need - a.done) > 0
     ORDER BY a.created_at DESC
     LIMIT 8"
);
ok(['data' => $data]);
