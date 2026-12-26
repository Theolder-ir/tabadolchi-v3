<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin  = requireAdmin('tasks.view');
$status = trim($_GET['status'] ?? '');
$q      = trim($_GET['q'] ?? '');
$page   = max(1, (int)($_GET['page'] ?? 1));

$where  = '1=1';
$params = [];

if ($status !== '' && $status !== 'all') {
    $where .= ' AND t.status=?';
    $params[] = $status;
}
if ($q !== '') {
    [$pc, $pv] = admPhoneSearch($admin, 'doer.phone', $q);
    $where .= " AND (a.title LIKE ? OR $pc OR doer.name LIKE ?)";
    $params[] = "%$q%";
    $params[] = $pv;
    $params[] = "%$q%";
}

$result = paginate(
    "SELECT COUNT(*) FROM tasks t JOIN ads a ON a.id=t.ad_id JOIN users doer ON doer.id=t.doer_id WHERE $where",
    "SELECT t.*, a.title ad_title, a.reward_amount, a.reward_type, a.owner_id,
            doer.name doer_name, doer.phone doer_phone, doer.reputation doer_rep,
            owner.name owner_name, owner.phone owner_phone
     FROM tasks t
     JOIN ads a ON a.id = t.ad_id
     JOIN users doer ON doer.id = t.doer_id
     JOIN users owner ON owner.id = a.owner_id
     WHERE $where
     ORDER BY t.updated_at DESC",
    $params,
    $page,
    25
);
$result['data'] = Security::maskPhones($admin, $result['data'], ['doer_phone', 'owner_phone']);
ok($result);
