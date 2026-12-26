<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$cat  = trim($_GET['category'] ?? 'all');
$page = max(1, (int)($_GET['page'] ?? 1));

$where  = 'user_id=?';
$params = [$user['id']];

if (in_array($cat, ['operational', 'promotional', 'system'], true)) {
    $where .= ' AND category=?';
    $params[] = $cat;
} elseif ($cat === 'unread') {
    $where .= ' AND is_read=0';
}

$res    = paginate(
    "SELECT COUNT(*) FROM notifications WHERE $where",
    "SELECT * FROM notifications WHERE $where ORDER BY created_at DESC, id DESC",
    $params,
    $page,
    30
);
$unread = (int)DB::val('SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0', [$user['id']]);
ok(array_merge($res, ['unread' => $unread]));
