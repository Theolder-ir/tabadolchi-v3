<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/_lib.php';

$admin = requireAdmin('ads.view');

$status = trim($_GET['status'] ?? '');
$cat    = trim($_GET['category'] ?? '');
$q      = trim($_GET['q'] ?? '');
$page   = max(1, (int)($_GET['page'] ?? 1));

$where  = '1=1';
$params = [];

if ($status !== '' && $status !== 'all') {
    $where .= ' AND a.status=?';
    $params[] = $status;
}
if ($cat !== '' && $cat !== 'all') {
    $where .= ' AND a.category=?';
    $params[] = $cat;
}
if ($q !== '') {
    [$pc, $pv] = admPhoneSearch($admin, 'u.phone', $q);
    $where .= " AND (a.title LIKE ? OR $pc OR u.name LIKE ? OR a.id = ?)";
    $params[] = "%$q%";
    $params[] = $pv;
    $params[] = "%$q%";
    $params[] = ctype_digit($q) ? (int)$q : 0;
}

$result = paginate(
    "SELECT COUNT(*) FROM ads a JOIN users u ON u.id=a.owner_id WHERE $where",
    "SELECT a.*, u.name owner_name, u.phone owner_phone, u.reputation owner_rep
     FROM ads a
     JOIN users u ON u.id = a.owner_id
     WHERE $where
     ORDER BY a.created_at DESC",
    $params,
    $page,
    20
);
$result['data'] = Security::maskPhones($admin, $result['data'], ['owner_phone']);
// کد مخفی تایید تسک فقط برای ویرایشگر آگهی
if (!admCan($admin, 'ads.edit')) {
    foreach ($result['data'] as &$r) { unset($r['secret_code']); }
    unset($r);
}
$result['can'] = [
    'review' => admCan($admin, 'ads.review'), 'edit' => admCan($admin, 'ads.edit'),
    'pin' => admCan($admin, 'ads.pin'), 'delete' => admCan($admin, 'ads.delete'),
];
ok($result);
