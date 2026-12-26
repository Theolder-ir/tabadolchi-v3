<?php
@ini_set('display_errors', 0);
error_reporting(0);

require_once __DIR__ . '/../../core/helpers.php';

$user = requireAuth();
$id   = (int)($_GET['id'] ?? 0);
$ad   = DB::row(
    "SELECT a.*, u.name owner_name, u.reputation owner_rep, u.avatar_url owner_avatar, u.level owner_level
     FROM ads a
     JOIN users u ON u.id = a.owner_id
     WHERE a.id = ?",
    [$id]
);
if (!$ad) fail('آگهی موردنظر یافت نشد', 404);

// عدم افشای کد مخفی به کاربران غیرمالک
if ((int)$ad['owner_id'] !== (int)$user['id'] && empty($user['is_admin'])) {
    unset($ad['secret_code']);
}

$myTask = DB::row('SELECT * FROM tasks WHERE ad_id=? AND doer_id=? LIMIT 1', [$id, $user['id']]);
$isBookmarked = false;
try {
    $isBookmarked = (bool)DB::val('SELECT id FROM ad_bookmarks WHERE ad_id=? AND user_id=? LIMIT 1', [$id, $user['id']]);
} catch (Throwable $e) {}

$totalSubmissions = (int)DB::val("SELECT COUNT(*) FROM tasks WHERE ad_id=? AND status IN ('done','rejected')", [$id]);
$approvedCount    = (int)$ad['done'];
$approvalRate     = $totalSubmissions > 0 ? round(($approvedCount / $totalSubmissions) * 100) : 100;

ok(array_merge($ad, [
    'my_task'       => $myTask,
    'is_bookmarked' => $isBookmarked,
    'approval_rate' => $approvalRate,
]));
