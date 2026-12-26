<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$data = DB::rows(
    "SELECT a.*,
       (SELECT COUNT(*) FROM tasks t WHERE t.ad_id=a.id) AS total_tasks,
       (SELECT COUNT(*) FROM tasks t WHERE t.ad_id=a.id AND t.status='wait') AS pending_tasks,
       (SELECT COUNT(*) FROM tasks t WHERE t.ad_id=a.id AND t.status='progress') AS progress_tasks
     FROM ads a
     WHERE a.owner_id=?
     ORDER BY a.created_at DESC",
    [$user['id']]
);
ok(['data' => $data]);
