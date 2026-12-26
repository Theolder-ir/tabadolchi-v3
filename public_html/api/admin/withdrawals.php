<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('withdrawals.view');
$page   = max(1, (int)($_GET['page'] ?? 1));
$status = trim($_GET['status'] ?? '');
$q      = trim($_GET['q'] ?? '');
$where  = '1=1';
$params = [];

if ($status !== '' && $status !== 'all') {
    $where .= ' AND w.status=?';
    $params[] = $status;
}
if ($q !== '') {
    [$pc, $pv] = admPhoneSearch($admin, 'u.phone', $q);
    $where .= " AND ($pc OR u.name LIKE ? OR w.sheba LIKE ? OR w.tracking_ref LIKE ?)";
    $params[] = $pv;
    $params[] = "%$q%";
    $params[] = "%$q%";
    $params[] = "%$q%";
}

$res = paginate(
    "SELECT COUNT(*) FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE $where",
    "SELECT w.*, u.name user_name, u.phone user_phone, u.balance user_balance, u.reputation user_rep
     FROM withdrawals w
     JOIN users u ON u.id = w.user_id
     WHERE $where
     ORDER BY (w.status='wait') DESC, w.created_at DESC, w.id DESC",
    $params,
    $page,
    30
);
$res['data'] = Security::maskPhones($admin, $res['data'], ['user_phone']);
$res['summary'] = [
    'wait_count'  => (int)DB::val("SELECT COUNT(*) FROM withdrawals WHERE status='wait'"),
    'wait_amount' => (int)DB::val("SELECT COALESCE(SUM(amount),0) FROM withdrawals WHERE status='wait'"),
];
$res['can'] = ['resolve' => admCan($admin, 'withdrawals.resolve'), 'export' => admCan($admin, 'finance.export')];
ok($res);
