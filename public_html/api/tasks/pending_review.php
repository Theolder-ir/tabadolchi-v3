<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$data = DB::rows(
    "SELECT t.*, a.title ad_title, a.reward_amount, a.reward_type, a.id ad_id,
            u.name doer_name, u.reputation doer_rep, u.level doer_level
     FROM tasks t
     JOIN ads a ON a.id = t.ad_id AND a.owner_id = ?
     JOIN users u ON u.id = t.doer_id
     WHERE t.status = 'wait'
     ORDER BY t.updated_at ASC",
    [$user['id']]
);
ok(['data' => $data]);
