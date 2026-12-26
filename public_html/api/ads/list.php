<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$uid  = (int)$user['id'];

$cat          = trim($_GET['cat'] ?? 'all');
$rewardType   = trim($_GET['reward_type'] ?? 'all');
$verifyMethod = trim($_GET['verify_method'] ?? 'all');
$doableOnly   = (bool)($_GET['doable'] ?? false);
$bookmarked   = (bool)($_GET['bookmarked'] ?? false);
$sort         = trim($_GET['sort'] ?? 'new');
$q            = trim($_GET['q'] ?? '');
$page         = max(1, (int)($_GET['page'] ?? 1));

$where  = "(a.need - a.done) > 0 AND a.status='approved'";
$params = [];

if ($cat !== '' && $cat !== 'all') {
    $where .= ' AND a.category=?';
    $params[] = $cat;
}
if (in_array($rewardType, ['cash', 'swap'], true)) {
    // آگهی‌های «هر دو» هم در فیلتر نقدی و هم تبادلی نمایش داده می‌شوند
    $where .= " AND (a.reward_type=? OR a.reward_type='both')";
    $params[] = $rewardType;
} elseif ($rewardType === 'both') {
    $where .= " AND a.reward_type='both'";
}
// آگهی‌های منقضی‌شده نمایش داده نشوند
$where .= ' AND (a.expires_at IS NULL OR a.expires_at > NOW())';
if (in_array($verifyMethod, ['auto', 'screenshot', 'manual', 'code'], true)) {
    $where .= ' AND a.verify_method=?';
    $params[] = $verifyMethod;
}
if ($doableOnly) {
    $where .= ' AND a.owner_id != ? AND a.min_reputation <= ? AND NOT EXISTS (SELECT 1 FROM tasks tk WHERE tk.ad_id=a.id AND tk.doer_id=?)';
    $params[] = $uid;
    $params[] = (int)$user['reputation'];
    $params[] = $uid;
}
if ($bookmarked) {
    $where .= ' AND EXISTS (SELECT 1 FROM ad_bookmarks bm WHERE bm.ad_id=a.id AND bm.user_id=?)';
    $params[] = $uid;
}
if ($q !== '') {
    $where .= ' AND (a.title LIKE ? OR a.description LIKE ?)';
    $params[] = "%$q%";
    $params[] = "%$q%";
}

$orderMap = [
    'new'    => 'a.created_at DESC',
    'hot'    => 'a.done DESC, a.created_at DESC',
    'reward' => 'a.reward_amount DESC, a.created_at DESC',
    'urgent' => 'a.is_urgent DESC, a.created_at DESC',
];
$order  = $orderMap[$sort] ?? $orderMap['new'];
$limit  = 20;
$offset = ($page - 1) * $limit;

$total = (int)DB::val("SELECT COUNT(*) FROM ads a WHERE $where", $params);
$data  = DB::rows(
    "SELECT a.id, a.owner_id, a.category, a.title, a.description, a.terms_text, a.link,
            a.need, a.done, a.reward_type, a.reward_amount, a.swap_link, a.swap_type,
            a.verify_method, a.min_reputation, a.max_time_hours, a.is_pinned, a.is_urgent,
            a.status, a.expires_at, a.created_at,
            u.name owner_name, u.reputation owner_rep, u.avatar_url owner_avatar, u.level owner_level,
            (SELECT COUNT(*) FROM ad_bookmarks bm WHERE bm.ad_id=a.id AND bm.user_id=$uid) AS is_bookmarked,
            (SELECT status FROM tasks tk WHERE tk.ad_id=a.id AND tk.doer_id=$uid LIMIT 1) AS my_task_status
     FROM ads a
     JOIN users u ON u.id = a.owner_id
     WHERE $where
     ORDER BY a.is_pinned DESC, $order
     LIMIT $limit OFFSET $offset",
    $params
);

ok([
    'data'  => $data,
    'total' => $total,
    'page'  => $page,
    'pages' => max(1, (int)ceil($total / $limit)),
]);
