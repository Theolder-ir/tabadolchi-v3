<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$page = max(1, (int)($_GET['page'] ?? 1));
$type = trim($_GET['type'] ?? '');
$q    = trim($_GET['q'] ?? '');

$where  = 'user_id=?';
$params = [$user['id']];

if ($type !== '' && $type !== 'all') {
    $where .= ' AND type=?';
    $params[] = $type;
}
if ($q !== '') {
    $where .= ' AND (description LIKE ? OR ref_id LIKE ?)';
    $params[] = "%$q%";
    $params[] = "%$q%";
}

$result = paginate(
    "SELECT COUNT(*) FROM transactions WHERE $where",
    "SELECT * FROM transactions WHERE $where ORDER BY created_at DESC, id DESC",
    $params,
    $page,
    25
);
ok($result);
