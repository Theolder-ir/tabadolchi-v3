<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('disputes.view');
$status = trim($_GET['status'] ?? '');
$where  = '1=1';
$params = [];
if ($status !== '' && $status !== 'all') {
    $where .= ' AND d.status=?';
    $params[] = $status;
}

$data = DB::rows(
    "SELECT d.*, t.ad_id, t.proof_url, t.proof_code, t.doer_note, t.owner_note, t.doer_id,
            a.title ad_title, a.reward_amount, a.reward_type, a.owner_id,
            doer.name doer_name, doer.phone doer_phone, doer.reputation doer_rep,
            owner.name owner_name, owner.phone owner_phone, owner.reputation owner_rep
     FROM disputes d
     JOIN tasks t     ON t.id = d.task_id
     JOIN ads a       ON a.id = t.ad_id
     JOIN users doer  ON doer.id = t.doer_id
     JOIN users owner ON owner.id = a.owner_id
     WHERE $where
     ORDER BY (d.status='open') DESC, d.created_at DESC
     LIMIT 100",
    $params
);
ok(['data' => Security::maskPhones($admin, $data, ['doer_phone', 'owner_phone']), 'can' => ['resolve' => admCan($admin, 'disputes.resolve')]]);
