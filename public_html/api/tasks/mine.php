<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$data = DB::rows(
    "SELECT t.*, a.title ad_title, a.category ad_category, a.reward_type, a.reward_amount, a.link, a.id ad_id, a.verify_method, a.max_time_hours,
            u.name owner_name
     FROM tasks t
     JOIN ads a ON a.id = t.ad_id
     JOIN users u ON u.id = a.owner_id
     WHERE t.doer_id = ?
     ORDER BY t.updated_at DESC",
    [$user['id']]
);
ok(['data' => $data]);
